-- ============================================================================
-- AgusSolve — Migración 011: evaluaciones (requisito 5)
--
-- Ejecutar DESPUÉS de la 010. Es idempotente.
--
--   · Nota (1 a 5) y comentario obligatorios: los comprueba la base de datos.
--   · Una evaluación por trabajador y trimestre (ya estaba: unique).
--   · Cambiar una evaluación guarda la versión anterior en
--     evaluaciones_historial (la rellena un trigger, nadie a mano).
--   · Nadie se evalúa a sí mismo, y el evaluador lo pone la base de datos.
--   · Una evaluación no se borra.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Comentario obligatorio (mínimo 10 caracteres, máximo 2000)
-- ----------------------------------------------------------------------------
alter table public.evaluaciones alter column comentario set not null;

alter table public.evaluaciones drop constraint if exists evaluaciones_comentario_check;
alter table public.evaluaciones drop constraint if exists evaluaciones_comentario_obligatorio;
-- not valid: se exige a las evaluaciones nuevas y a las que se modifiquen; no
-- falla si alguna antigua tuviera un comentario más corto.
alter table public.evaluaciones add constraint evaluaciones_comentario_obligatorio
  check (char_length(trim(comentario)) between 10 and 2000) not valid;

alter table public.evaluaciones
  add column if not exists fecha_actualizacion timestamptz;

-- ----------------------------------------------------------------------------
-- 2. Historial de versiones anteriores
-- ----------------------------------------------------------------------------
create table if not exists public.evaluaciones_historial (
  id            uuid primary key default gen_random_uuid(),
  evaluacion_id uuid not null references public.evaluaciones(id) on delete restrict,
  empleado_id   uuid not null references public.empleados(id) on delete restrict,
  anio          integer not null,
  trimestre     integer not null,
  puntuacion    integer not null,
  comentario    text not null,
  evaluador_id  uuid references public.perfiles(id) on delete set null,  -- quién la había puesto
  cambiada_por  uuid references public.perfiles(id) on delete set null,  -- quién la cambió
  cambiada_en   timestamptz not null default now()
);
create index if not exists evaluaciones_historial_idx
  on public.evaluaciones_historial (evaluacion_id, cambiada_en desc);

-- ----------------------------------------------------------------------------
-- 3. El trigger que decide
-- security definer: escribe en el historial, que no tiene permisos de escritura.
-- ----------------------------------------------------------------------------
create or replace function public.proteger_evaluacion()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Nadie se evalúa a sí mismo.
  if auth.uid() is not null and exists (
    select 1 from public.empleados e where e.id = new.empleado_id and e.perfil_id = auth.uid()
  ) then
    raise exception 'No puedes evaluarte a ti mismo: tu evaluación la hace otra persona de RRHH.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    new.evaluador_id := coalesce(auth.uid(), new.evaluador_id);
    new.fecha_actualizacion := null;
    return new;
  end if;

  -- UPDATE: a quién y de qué trimestre no se cambia.
  if new.empleado_id is distinct from old.empleado_id
     or new.anio is distinct from old.anio
     or new.trimestre is distinct from old.trimestre then
    raise exception 'No se puede cambiar a quién ni de qué trimestre es una evaluación.' using errcode = '42501';
  end if;

  if new.puntuacion is distinct from old.puntuacion or new.comentario is distinct from old.comentario then
    insert into public.evaluaciones_historial
      (evaluacion_id, empleado_id, anio, trimestre, puntuacion, comentario, evaluador_id, cambiada_por)
    values
      (old.id, old.empleado_id, old.anio, old.trimestre, old.puntuacion, old.comentario, old.evaluador_id, auth.uid());
    new.evaluador_id := coalesce(auth.uid(), old.evaluador_id);
    new.fecha_actualizacion := now();
  end if;
  new.fecha_creacion := old.fecha_creacion;
  return new;
end;
$$;

drop trigger if exists trg_proteger_evaluacion on public.evaluaciones;
create trigger trg_proteger_evaluacion
  before insert or update on public.evaluaciones
  for each row execute function public.proteger_evaluacion();

-- ----------------------------------------------------------------------------
-- 4. Permisos
-- ----------------------------------------------------------------------------
revoke delete on public.evaluaciones from authenticated;   -- no se borran

alter table public.evaluaciones_historial enable row level security;

drop policy if exists "rrhh_lectura" on public.evaluaciones_historial;
create policy "rrhh_lectura" on public.evaluaciones_historial for select to authenticated
  using (public.es_admin() or empleado_id = public.mi_empleado_id());

revoke all on public.evaluaciones_historial from anon, authenticated;
grant select on public.evaluaciones_historial to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Comprobación
-- ----------------------------------------------------------------------------
select
  (select is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'evaluaciones' and column_name = 'comentario') as comentario_admite_nulos,  -- NO
  (select count(*) from pg_trigger where tgname = 'trg_proteger_evaluacion')                    as trigger_creado;            -- 1
