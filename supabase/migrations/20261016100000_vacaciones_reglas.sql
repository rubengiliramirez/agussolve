-- ============================================================================
-- AgusSolve — Migración 007: reglas de las vacaciones (requisito 2)
--
-- Ejecutar DESPUÉS de la 006. Es idempotente.
--
-- Todas las reglas las comprueba la base de datos, no la pantalla:
--   · Se cuentan los días laborables: sin sábados, domingos ni festivos
--     (tabla festivos: los de Aragón y los locales de Zaragoza).
--   · No se pueden pedir fechas pasadas.
--   · No se pueden pedir más días de los que quedan en el año.
--   · Una solicitud no puede solaparse con otra pendiente o aprobada.
--   · Una solicitud no pasa de un año a otro (el saldo es anual).
--   · Rechazar exige un motivo, que el trabajador ve.
--   · Una solicitud no se borra: se cancela (estado «cancelada»).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Nuevo estado: cancelada
-- (Solo se usa dentro de funciones, que se evalúan al ejecutarse; por eso
--  puede ir en el mismo script que el ALTER TYPE.)
-- ----------------------------------------------------------------------------
alter type public.estado_vacaciones add value if not exists 'cancelada';

-- ----------------------------------------------------------------------------
-- 2. Festivos
-- Fuente: calendario laboral del Gobierno de Aragón y festivos locales del
-- Ayuntamiento de Zaragoza. Generados con date-holidays (ES-AR) y revisados a
-- mano. Los locales de Zaragoza de 2027 aún no están publicados: añádelos
-- cuando salgan en el BOA (ver el final de este archivo).
-- ----------------------------------------------------------------------------
create table if not exists public.festivos (
  fecha  date primary key,
  nombre text not null,
  ambito text not null check (ambito in ('autonomico', 'local'))
);

insert into public.festivos (fecha, nombre, ambito) values
  ('2026-01-01', 'Año Nuevo', 'autonomico'),
  ('2026-01-06', 'Epifanía del Señor', 'autonomico'),
  ('2026-01-29', 'San Valero', 'local'),
  ('2026-03-05', 'Cincomarzada', 'local'),
  ('2026-04-02', 'Jueves Santo', 'autonomico'),
  ('2026-04-03', 'Viernes Santo', 'autonomico'),
  ('2026-04-23', 'San Jorge, Día de Aragón', 'autonomico'),
  ('2026-05-01', 'Fiesta del Trabajo', 'autonomico'),
  ('2026-08-15', 'Asunción de la Virgen', 'autonomico'),
  ('2026-10-12', 'Fiesta Nacional de España', 'autonomico'),
  ('2026-11-02', 'Todos los Santos (traslado del domingo 1)', 'autonomico'),
  ('2026-12-07', 'Día de la Constitución (traslado del domingo 6)', 'autonomico'),
  ('2026-12-08', 'Inmaculada Concepción', 'autonomico'),
  ('2026-12-25', 'Natividad del Señor', 'autonomico'),
  ('2027-01-01', 'Año Nuevo', 'autonomico'),
  ('2027-01-06', 'Epifanía del Señor', 'autonomico'),
  ('2027-03-25', 'Jueves Santo', 'autonomico'),
  ('2027-03-26', 'Viernes Santo', 'autonomico'),
  ('2027-04-23', 'San Jorge, Día de Aragón', 'autonomico'),
  ('2027-05-01', 'Fiesta del Trabajo', 'autonomico'),
  ('2027-08-16', 'Asunción de la Virgen (traslado del domingo 15)', 'autonomico'),
  ('2027-10-12', 'Fiesta Nacional de España', 'autonomico'),
  ('2027-11-01', 'Todos los Santos', 'autonomico'),
  ('2027-12-06', 'Día de la Constitución', 'autonomico'),
  ('2027-12-08', 'Inmaculada Concepción', 'autonomico'),
  ('2027-12-25', 'Natividad del Señor', 'autonomico')
on conflict (fecha) do nothing;

alter table public.festivos enable row level security;

drop policy if exists "festivos_lectura" on public.festivos;
create policy "festivos_lectura" on public.festivos for select to authenticated
  using (public.es_miembro_activo());

drop policy if exists "festivos_admin" on public.festivos;
create policy "festivos_admin" on public.festivos for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

grant select, insert, update, delete on public.festivos to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Días laborables: de lunes a viernes y que no sean festivo
-- ----------------------------------------------------------------------------
create or replace function public.dias_laborables(p_inicio date, p_fin date)
returns integer language sql stable set search_path = public as $$
  select count(*)::integer
  from generate_series(p_inicio, p_fin, interval '1 day') d
  where extract(isodow from d) < 6
    and not exists (select 1 from public.festivos f where f.fecha = d::date);
$$;

-- Días que le quedan a un empleado en un año: los que tiene al año menos los
-- aprobados y los pendientes (sin contar la solicitud p_excluir).
create or replace function public.dias_vacaciones_disponibles(
  p_empleado uuid, p_anio integer, p_excluir uuid default null
)
returns integer language sql stable set search_path = public as $$
  select e.dias_vacaciones - coalesce((
    select sum(v.dias)
    from public.vacaciones v
    where v.empleado_id = p_empleado
      and v.estado::text in ('pendiente', 'aprobada')
      and extract(year from v.fecha_inicio) = p_anio
      and v.id is distinct from p_excluir
  ), 0)::integer
  from public.empleados e
  where e.id = p_empleado;
$$;

-- ----------------------------------------------------------------------------
-- 4. Restricciones de la tabla
-- ----------------------------------------------------------------------------
alter table public.vacaciones drop constraint if exists vacaciones_mismo_anio;
alter table public.vacaciones add constraint vacaciones_mismo_anio
  check (extract(year from fecha_inicio) = extract(year from fecha_fin));

alter table public.vacaciones drop constraint if exists vacaciones_motivo_rechazo;
alter table public.vacaciones add constraint vacaciones_motivo_rechazo
  check (estado <> 'rechazada' or char_length(trim(coalesce(comentario_revision, ''))) >= 3);

-- ----------------------------------------------------------------------------
-- 5. El trigger que decide
-- (auth.uid() es null en el SQL Editor: ahí no se comprueban los permisos,
--  pero sí las fechas y el saldo.)
-- ----------------------------------------------------------------------------
create or replace function public.preparar_vacaciones()
returns trigger language plpgsql as $$
declare
  v_hoy        date := (now() at time zone 'Europe/Madrid')::date;
  v_quedan     integer;
  v_con_sesion boolean := auth.uid() is not null;
begin
  -- -------------------------------------------------------------- pedir
  if tg_op = 'INSERT' then
    -- Toda solicitud nace pendiente: aprobarla es otro paso.
    new.estado := 'pendiente';
    new.revisado_por := null;
    new.revisado_en := null;
    new.comentario_revision := null;

    if new.fecha_inicio < v_hoy then
      raise exception 'No se pueden pedir vacaciones en fechas pasadas.';
    end if;

    new.dias := public.dias_laborables(new.fecha_inicio, new.fecha_fin);
    if new.dias = 0 then
      raise exception 'En esas fechas no hay ningún día laborable: son fin de semana o festivo.';
    end if;

    if exists (
      select 1 from public.vacaciones v
      where v.empleado_id = new.empleado_id
        and v.estado::text in ('pendiente', 'aprobada')
        and v.fecha_inicio <= new.fecha_fin
        and v.fecha_fin >= new.fecha_inicio
    ) then
      raise exception 'Esas fechas se solapan con otra solicitud pendiente o aprobada.';
    end if;

    v_quedan := public.dias_vacaciones_disponibles(
      new.empleado_id, extract(year from new.fecha_inicio)::integer);
    if new.dias > v_quedan then
      raise exception 'Son % días laborables y solo quedan % este año.', new.dias, greatest(v_quedan, 0);
    end if;

    return new;
  end if;

  -- -------------------------------------------------------------- revisar
  -- Lo que se pidió no cambia: si hay que cambiar fechas, se cancela y se
  -- pide otra.
  if new.empleado_id is distinct from old.empleado_id
     or new.fecha_inicio is distinct from old.fecha_inicio
     or new.fecha_fin is distinct from old.fecha_fin
     or new.motivo is distinct from old.motivo then
    raise exception 'Una solicitud no se puede modificar. Cancélala y pide otra.' using errcode = '42501';
  end if;
  new.dias := old.dias;

  if new.estado = old.estado then
    return old;  -- nada que hacer
  end if;
  if old.estado <> 'pendiente' then
    raise exception 'Esta solicitud ya no está pendiente.' using errcode = '42501';
  end if;

  if new.estado::text = 'cancelada' then
    if v_con_sesion and not (public.es_admin() or old.empleado_id = public.mi_empleado_id()) then
      raise exception 'Solo puede cancelarla quien la pidió o RRHH.' using errcode = '42501';
    end if;
    new.comentario_revision := null;
  else
    -- aprobar o rechazar
    if v_con_sesion and not public.es_admin() then
      raise exception 'Solo RRHH puede aprobar o rechazar vacaciones.' using errcode = '42501';
    end if;
    if v_con_sesion and old.empleado_id = public.mi_empleado_id() then
      raise exception 'Tus vacaciones las tiene que revisar otro administrador.' using errcode = '42501';
    end if;
    if new.estado = 'aprobada' then
      new.comentario_revision := null;
      v_quedan := public.dias_vacaciones_disponibles(
        new.empleado_id, extract(year from new.fecha_inicio)::integer, new.id);
      if new.dias > v_quedan then
        raise exception 'No se puede aprobar: son % días y solo le quedan % este año.', new.dias, greatest(v_quedan, 0);
      end if;
    end if;
  end if;

  new.revisado_por := auth.uid();
  new.revisado_en := now();
  return new;
end;
$$;

drop trigger if exists trg_preparar_vacaciones on public.vacaciones;
create trigger trg_preparar_vacaciones before insert or update on public.vacaciones
  for each row execute function public.preparar_vacaciones();

-- ----------------------------------------------------------------------------
-- 6. Permisos: cancelar en vez de borrar
-- ----------------------------------------------------------------------------
drop policy if exists "rrhh_cancelar_vacaciones" on public.vacaciones;
create policy "rrhh_cancelar_vacaciones" on public.vacaciones for update to authenticated
  using (empleado_id = public.mi_empleado_id() and estado = 'pendiente')
  with check (empleado_id = public.mi_empleado_id());

revoke delete on public.vacaciones from authenticated;

-- ----------------------------------------------------------------------------
-- 7. Comprobación
-- ----------------------------------------------------------------------------
select
  (select count(*) from public.festivos)                                       as festivos,          -- 26
  public.dias_laborables('2026-12-01', '2026-12-11')                            as laborables_dic,    -- 7
  (select count(*) from pg_policies where tablename = 'vacaciones'
     and policyname = 'rrhh_cancelar_vacaciones' and cmd = 'UPDATE')            as cancelar_update;   -- 1

-- ----------------------------------------------------------------------------
-- Cuando el BOA publique los festivos locales de Zaragoza de 2027, añádelos así:
--   insert into public.festivos (fecha, nombre, ambito) values
--     ('2027-01-29', 'San Valero', 'local'),
--     ('2027-03-05', 'Cincomarzada', 'local')
--   on conflict (fecha) do nothing;
-- ----------------------------------------------------------------------------
