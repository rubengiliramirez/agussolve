-- ============================================================================
-- AgusSolve — Migración 008: tareas del primer día (requisito 3)
--
-- Ejecutar DESPUÉS de la 007. Es idempotente.
--
--   · La plantilla siempre tiene «Entregar el portátil» y «Crear el correo
--     corporativo». Son tareas fijas: no se pueden quitar, desactivar ni
--     renombrar. RRHH puede añadir más desde el CRM.
--   · Cada vez que alguien marca o desmarca una tarea queda apuntado quién y
--     cuándo en tareas_onboarding_registro (desmarcar no borra la historia).
--   · Copiar la plantilla a cada ficha nueva ya lo hace el trigger
--     trg_crear_onboarding de la migración 005 (a mano y al contratar).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tareas fijas de la plantilla
-- ----------------------------------------------------------------------------
alter table public.plantilla_onboarding
  add column if not exists fija boolean not null default false;

insert into public.plantilla_onboarding (titulo, orden) values
  ('Crear el correo corporativo', 3),
  ('Entregar el portátil', 4)
on conflict (titulo) do nothing;

-- Se marcan ANTES de crear el trigger que las protege.
drop trigger if exists trg_proteger_plantilla on public.plantilla_onboarding;
update public.plantilla_onboarding
set fija = true, activa = true
where titulo in ('Crear el correo corporativo', 'Entregar el portátil');

create or replace function public.proteger_plantilla()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.fija := false;  -- las fijas solo las define esta migración
    return new;
  end if;

  if old.fija then
    if tg_op = 'DELETE' then
      raise exception '«%» es obligatoria y no se puede quitar de la plantilla.', old.titulo using errcode = '42501';
    end if;
    if new.titulo is distinct from old.titulo or not new.activa then
      raise exception '«%» es obligatoria: no se puede renombrar ni desactivar.', old.titulo using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  new.fija := old.fija;
  return new;
end;
$$;

create trigger trg_proteger_plantilla
  before insert or update or delete on public.plantilla_onboarding
  for each row execute function public.proteger_plantilla();

-- ----------------------------------------------------------------------------
-- 2. Registro de quién marca y desmarca cada tarea
-- ----------------------------------------------------------------------------
create table if not exists public.tareas_onboarding_registro (
  id          uuid primary key default gen_random_uuid(),
  tarea_id    uuid not null references public.tareas_onboarding(id) on delete restrict,
  empleado_id uuid not null references public.empleados(id) on delete restrict,
  titulo      text not null,
  accion      text not null check (accion in ('marcada', 'desmarcada')),
  hecho_por   uuid references public.perfiles(id) on delete set null,
  hecho_en    timestamptz not null default now()
);
create index if not exists tareas_onboarding_registro_empleado_idx
  on public.tareas_onboarding_registro (empleado_id, hecho_en desc);

-- security definer: el registro lo escribe la base de datos, nadie a mano.
create or replace function public.registrar_tarea_onboarding()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.tareas_onboarding_registro (tarea_id, empleado_id, titulo, accion, hecho_por)
  values (new.id, new.empleado_id, new.titulo,
          case when new.completada then 'marcada' else 'desmarcada' end,
          auth.uid());
  return new;
end;
$$;

drop trigger if exists trg_registrar_onboarding on public.tareas_onboarding;
create trigger trg_registrar_onboarding
  after update of completada on public.tareas_onboarding
  for each row when (old.completada is distinct from new.completada)
  execute function public.registrar_tarea_onboarding();

alter table public.tareas_onboarding_registro enable row level security;

drop policy if exists "rrhh_lectura" on public.tareas_onboarding_registro;
create policy "rrhh_lectura" on public.tareas_onboarding_registro for select to authenticated
  using (public.es_admin() or empleado_id = public.mi_empleado_id());

-- Solo lectura: ni insertar a mano, ni cambiar, ni borrar.
revoke all on public.tareas_onboarding_registro from anon, authenticated;
grant select on public.tareas_onboarding_registro to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Comprobación
-- ----------------------------------------------------------------------------
select
  (select string_agg(titulo, ' · ' order by orden) from public.plantilla_onboarding where fija) as fijas,  -- las dos
  (select count(*) from public.plantilla_onboarding where activa)                                  as activas;
