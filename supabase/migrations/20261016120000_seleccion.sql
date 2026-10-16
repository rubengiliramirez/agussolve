-- ============================================================================
-- AgusSolve — Migración 009: selección (requisito 4)
--
-- Ejecutar DESPUÉS de la 008. Es idempotente.
--
--   · El CV en PDF es obligatorio para crear un candidato (not null + check).
--   · Cada cambio de fase queda guardado: fase anterior, nueva, quién y cuándo
--     (tabla candidatos_cambios_fase, la rellena un trigger).
--   · Contratar: no se puede contratar a un descartado y el CV pasa a la ficha
--     del empleado (empleados.cv_path), dentro de la misma transacción.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CV obligatorio y en PDF, dentro de la carpeta del candidato
-- (not valid: la comprobación se aplica a los candidatos nuevos y a los que se
--  modifiquen; no falla si quedara alguno antiguo con otro formato.)
-- ----------------------------------------------------------------------------
alter table public.candidatos alter column cv_path set not null;

alter table public.candidatos drop constraint if exists candidatos_cv_pdf;
alter table public.candidatos add constraint candidatos_cv_pdf
  check (cv_path like 'cvs/' || id::text || '/%' and lower(cv_path) like '%.pdf') not valid;

-- ----------------------------------------------------------------------------
-- 2. Historial de cambios de fase
-- ----------------------------------------------------------------------------
create table if not exists public.candidatos_cambios_fase (
  id            uuid primary key default gen_random_uuid(),
  candidato_id  uuid not null references public.candidatos(id) on delete restrict,
  fase_anterior public.estado_candidato,          -- null: alta del candidato
  fase_nueva    public.estado_candidato not null,
  hecho_por     uuid references public.perfiles(id) on delete set null,
  hecho_en      timestamptz not null default now()
);
create index if not exists candidatos_cambios_fase_idx
  on public.candidatos_cambios_fase (candidato_id, hecho_en desc);

-- security definer: el historial lo escribe la base de datos, nadie a mano.
create or replace function public.registrar_cambio_fase()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.candidatos_cambios_fase (candidato_id, fase_anterior, fase_nueva, hecho_por)
    values (new.id, null, new.estado, auth.uid());
  elsif new.estado is distinct from old.estado then
    insert into public.candidatos_cambios_fase (candidato_id, fase_anterior, fase_nueva, hecho_por)
    values (new.id, old.estado, new.estado, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_registrar_cambio_fase on public.candidatos;
create trigger trg_registrar_cambio_fase
  after insert or update of estado on public.candidatos
  for each row execute function public.registrar_cambio_fase();

-- Los candidatos que ya existían empiezan su historial con su fase actual.
insert into public.candidatos_cambios_fase (candidato_id, fase_anterior, fase_nueva, hecho_en)
select c.id, null, c.estado, c.fecha_creacion
from public.candidatos c
where not exists (select 1 from public.candidatos_cambios_fase h where h.candidato_id = c.id);

alter table public.candidatos_cambios_fase enable row level security;

drop policy if exists "rrhh_admin_lectura" on public.candidatos_cambios_fase;
create policy "rrhh_admin_lectura" on public.candidatos_cambios_fase for select to authenticated
  using (public.es_admin());

revoke all on public.candidatos_cambios_fase from anon, authenticated;
grant select on public.candidatos_cambios_fase to authenticated;

-- ----------------------------------------------------------------------------
-- 3. El CV pasa a la ficha al contratar
-- ----------------------------------------------------------------------------
alter table public.empleados add column if not exists cv_path text;

create or replace function public.contratar_candidato(
  p_candidato uuid,
  p_puesto text default null,
  p_fecha_alta date default current_date,
  p_dominio text default 'agussolve.com'
)
returns uuid language plpgsql as $$
declare
  c          public.candidatos%rowtype;
  v_base     text;
  v_correo   text;
  v_n        integer := 1;
  v_empleado uuid;
  v_perfil   uuid;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede contratar.' using errcode = '42501';
  end if;

  -- for update: si se pulsa dos veces, la segunda espera y ya ve la ficha creada.
  select * into c from public.candidatos where id = p_candidato for update;
  if not found then
    raise exception 'El candidato no existe.';
  end if;
  if c.estado = 'contratado' and c.empleado_id is not null then
    return c.empleado_id;   -- repetir no crea una segunda ficha
  end if;
  if c.estado = 'descartado' then
    raise exception 'No se puede contratar a un candidato descartado. Vuelve a ponerlo en una fase del proceso.';
  end if;

  -- nombre.apellido en minúsculas, sin tildes, ñ → n; con número si ya existe
  v_base := public.slug_correo(c.nombre);
  if public.slug_correo(split_part(trim(coalesce(c.apellidos, '')), ' ', 1)) <> '' then
    v_base := v_base || '.' || public.slug_correo(split_part(trim(c.apellidos), ' ', 1));
  end if;
  if v_base = '' then
    v_base := 'empleado';
  end if;

  v_correo := v_base || '@' || p_dominio;
  while exists (select 1 from public.empleados where email_corporativo = v_correo) loop
    v_n := v_n + 1;
    v_correo := v_base || v_n || '@' || p_dominio;
  end loop;

  -- Si ya tiene cuenta en el CRM con alguno de sus correos, se vincula.
  select p.id into v_perfil
  from public.perfiles p
  where lower(p.email) in (lower(c.email), v_correo)
    and not exists (select 1 from public.empleados e where e.perfil_id = p.id)
  limit 1;

  insert into public.empleados
    (nombre, apellidos, puesto, email_corporativo, email_personal, telefono,
     fecha_alta, candidato_id, perfil_id, cv_path)
  values
    (trim(c.nombre), nullif(trim(coalesce(c.apellidos, '')), ''),
     coalesce(nullif(trim(p_puesto), ''), c.puesto), v_correo, c.email, c.telefono,
     coalesce(p_fecha_alta, current_date), c.id, v_perfil, c.cv_path)
  returning id into v_empleado;
  -- (las tareas del primer día las crea el trigger trg_crear_onboarding)

  update public.candidatos
  set estado = 'contratado', empleado_id = v_empleado
  where id = c.id;
  -- (el cambio de fase lo apunta el trigger trg_registrar_cambio_fase)

  return v_empleado;
end;
$$;
revoke execute on function public.contratar_candidato(uuid, text, date, text) from public, anon;
grant execute on function public.contratar_candidato(uuid, text, date, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Comprobación
-- ----------------------------------------------------------------------------
select
  (select is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'candidatos' and column_name = 'cv_path') as cv_admite_nulos,  -- NO
  (select count(*) from public.candidatos_cambios_fase)                                       as cambios_fase,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'empleados' and column_name = 'cv_path')   as cv_en_ficha;       -- 1
