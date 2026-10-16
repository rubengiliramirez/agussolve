-- ============================================================================
-- AgusSolve — Migración 006: fichajes por jornada (requisito 2)
--
-- Ejecutar DESPUÉS de la 005 (rrhh). Es idempotente.
--
-- Antes: una fila por evento (entrada o salida). Nada impedía dos entradas
-- seguidas ni una salida sin entrada, y un admin podía poner cualquier hora.
--
-- Ahora: una fila por jornada (entrada, salida).
--   · Solo puede haber UNA jornada abierta por empleado (índice único parcial).
--   · La salida es posterior a la entrada (check).
--   · Las dos horas las pone la base de datos con now(), también para un
--     admin. Corregir un fichaje irá por su propia función, con motivo (B2).
--   · Un fichaje no se borra: no hay política ni permiso de borrado.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Quitar el modelo anterior (solo si es el antiguo y está vacío)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'fichajes' and column_name = 'tipo'
  ) then
    if exists (select 1 from public.fichajes) then
      raise exception 'La tabla fichajes antigua tiene datos. Esta migración la rehace: avisa antes de seguir.';
    end if;
    drop table public.fichajes cascade;
  end if;
end$$;

drop type if exists public.tipo_fichaje;

-- ----------------------------------------------------------------------------
-- 2. Tabla nueva: una fila por jornada
-- ----------------------------------------------------------------------------
create table if not exists public.fichajes (
  id             uuid primary key default gen_random_uuid(),
  empleado_id    uuid not null references public.empleados(id) on delete restrict,
  entrada        timestamptz not null default now(),
  salida         timestamptz,
  registrado_por uuid references public.perfiles(id) on delete set null,
  constraint fichajes_salida_posterior check (salida is null or salida > entrada)
);

-- La regla "no puede haber dos entradas sin salida", en una línea:
create unique index if not exists fichajes_una_abierta
  on public.fichajes (empleado_id) where salida is null;

create index if not exists fichajes_empleado_entrada_idx
  on public.fichajes (empleado_id, entrada desc);

-- ----------------------------------------------------------------------------
-- 3. Las horas las pone la base de datos
-- ----------------------------------------------------------------------------
create or replace function public.sellar_fichaje()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.entrada := now();
    new.salida := null;
    new.registrado_por := auth.uid();
    return new;
  end if;

  -- UPDATE: lo único que se puede hacer es cerrar una jornada abierta.
  if new.empleado_id is distinct from old.empleado_id
     or new.entrada is distinct from old.entrada then
    raise exception 'Un fichaje no se puede modificar. Para corregirlo hay que registrar una corrección con su motivo.'
      using errcode = '42501';
  end if;
  if old.salida is not null then
    raise exception 'Esta jornada ya está cerrada.' using errcode = '42501';
  end if;

  new.salida := now();
  return new;
end;
$$;

drop trigger if exists trg_sellar_fichaje on public.fichajes;
create trigger trg_sellar_fichaje before insert or update on public.fichajes
  for each row execute function public.sellar_fichaje();

-- ----------------------------------------------------------------------------
-- 4. Fichar: abre la jornada o cierra la que está abierta
--
-- Una jornada abierta hace más de 16 horas se considera un olvido: no se
-- cierra con la hora de ahora (sería una jornada falsa). Tiene que corregirla
-- RRHH indicando la hora real y el motivo.
-- ----------------------------------------------------------------------------
create or replace function public.fichar()
returns text language plpgsql as $$
declare
  v_empleado uuid := public.mi_empleado_id();
  v_abierta  public.fichajes%rowtype;
begin
  if v_empleado is null then
    raise exception 'Tu cuenta no está vinculada a una ficha de empleado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.empleados where id = v_empleado and estado = 'activo') then
    raise exception 'Tu ficha está de baja: no puedes fichar.' using errcode = '42501';
  end if;

  select * into v_abierta
  from public.fichajes
  where empleado_id = v_empleado and salida is null
  for update;

  if not found then
    insert into public.fichajes (empleado_id) values (v_empleado);
    return 'entrada';
  end if;

  if v_abierta.entrada < now() - interval '16 hours' then
    raise exception 'Tienes una entrada sin salida del %. Pide a RRHH que la corrija antes de volver a fichar.',
      to_char(v_abierta.entrada at time zone 'Europe/Madrid', 'DD/MM/YYYY "a las" HH24:MI')
      using errcode = 'P0001';
  end if;

  update public.fichajes set salida = now() where id = v_abierta.id;
  return 'salida';
end;
$$;

revoke execute on function public.fichar() from public, anon;
grant execute on function public.fichar() to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Permisos (RLS). Sin política de borrado: un fichaje no se borra.
-- ----------------------------------------------------------------------------
alter table public.fichajes enable row level security;

drop policy if exists "rrhh_lectura" on public.fichajes;
create policy "rrhh_lectura" on public.fichajes for select to authenticated
  using (public.es_admin() or empleado_id = public.mi_empleado_id());

drop policy if exists "rrhh_fichar_propio" on public.fichajes;
create policy "rrhh_fichar_propio" on public.fichajes for insert to authenticated
  with check (empleado_id = public.mi_empleado_id() and public.es_miembro_activo());

drop policy if exists "rrhh_cerrar_propio" on public.fichajes;
create policy "rrhh_cerrar_propio" on public.fichajes for update to authenticated
  using (empleado_id = public.mi_empleado_id() and salida is null)
  with check (empleado_id = public.mi_empleado_id());

revoke all on public.fichajes from anon, authenticated;
grant select, insert, update on public.fichajes to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Comprobación
-- ----------------------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'fichajes'
      and column_name in ('entrada', 'salida'))                         as columnas_nuevas,   -- 2
  (select count(*) from pg_indexes where indexname = 'fichajes_una_abierta') as indice_unico,  -- 1
  (select count(*) from pg_policies where tablename = 'fichajes')        as politicas;         -- 3
