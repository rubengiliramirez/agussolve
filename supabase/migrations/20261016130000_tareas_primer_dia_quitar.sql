-- ============================================================================
-- AgusSolve — Migración 010: quitar tareas del primer día (requisito 3)
--
-- Ejecutar DESPUÉS de la 009. Es idempotente.
--
--   · Cada tarea de una ficha sabe si es obligatoria (fija): lo es si su
--     título es el de una tarea fija de la plantilla («Crear el correo
--     corporativo» y «Entregar el portátil»).
--   · Las obligatorias no se pueden quitar de una ficha. Las demás sí.
--   · Si se quita una tarea, su historial de marcas NO se pierde: el registro
--     guarda el título y deja tarea_id vacío.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tareas obligatorias en cada ficha
-- ----------------------------------------------------------------------------
alter table public.tareas_onboarding
  add column if not exists fija boolean not null default false;

-- Las que ya existen
update public.tareas_onboarding t
set fija = true
where not t.fija
  and exists (select 1 from public.plantilla_onboarding p where p.fija and p.titulo = t.titulo);

-- Las nuevas: lo decide la base de datos, no quien inserta.
create or replace function public.proteger_tarea_onboarding()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.fija := exists (
      select 1 from public.plantilla_onboarding p where p.fija and p.titulo = new.titulo
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.fija then
      raise exception '«%» es obligatoria y no se puede quitar de la ficha.', old.titulo using errcode = '42501';
    end if;
    return old;
  end if;

  -- UPDATE: ni el título ni si es obligatoria se cambian
  if new.titulo is distinct from old.titulo then
    raise exception 'El nombre de una tarea no se puede cambiar. Quítala y añade otra.' using errcode = '42501';
  end if;
  new.fija := old.fija;
  return new;
end;
$$;

drop trigger if exists trg_proteger_tarea_onboarding on public.tareas_onboarding;
create trigger trg_proteger_tarea_onboarding
  before insert or update or delete on public.tareas_onboarding
  for each row execute function public.proteger_tarea_onboarding();

-- ----------------------------------------------------------------------------
-- 2. El historial sobrevive a la tarea
-- ----------------------------------------------------------------------------
alter table public.tareas_onboarding_registro alter column tarea_id drop not null;
alter table public.tareas_onboarding_registro
  drop constraint if exists tareas_onboarding_registro_tarea_id_fkey;
alter table public.tareas_onboarding_registro
  add constraint tareas_onboarding_registro_tarea_id_fkey
  foreign key (tarea_id) references public.tareas_onboarding(id) on delete set null;

-- ----------------------------------------------------------------------------
-- 3. Comprobación
-- ----------------------------------------------------------------------------
select
  (select count(*) from public.tareas_onboarding where fija)                       as tareas_obligatorias_en_fichas,
  (select confdeltype from pg_constraint
    where conname = 'tareas_onboarding_registro_tarea_id_fkey')                     as al_borrar;  -- n (set null)
