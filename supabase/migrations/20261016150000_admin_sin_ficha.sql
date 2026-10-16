-- ============================================================================
-- AgusSolve — Migración 012: los administradores no tienen ficha
--
-- Ejecutar DESPUÉS de la 011. Es idempotente.
--
-- Decisión: una cuenta de administrador es «el jefe»: gestiona todo RRHH y no
-- tiene ficha de empleado (ni fichajes, ni vacaciones, ni tareas, ni
-- evaluaciones, ni nóminas propias). Así nunca se topa con las reglas de
-- «nadie se aprueba/evalúa a sí mismo».
--
--   1. Se desvinculan las fichas que estuvieran enlazadas a un administrador.
--      La ficha NO se borra: queda como la de un empleado sin cuenta.
--   2. Un trigger impide enlazar una ficha a una cuenta de administrador.
--   3. Para hacer administrador a alguien con ficha, antes hay que desvincularla.
--   4. Contratar no enlaza nunca la ficha nueva a una cuenta de administrador.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Desvincular
-- ----------------------------------------------------------------------------
update public.empleados e
set perfil_id = null
from public.perfiles p
where p.id = e.perfil_id and p.rol = 'admin';

-- ----------------------------------------------------------------------------
-- 2. Una ficha no se enlaza a una cuenta de administrador
-- ----------------------------------------------------------------------------
create or replace function public.ficha_sin_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.perfil_id is not null
     and exists (select 1 from public.perfiles p where p.id = new.perfil_id and p.rol = 'admin') then
    raise exception 'Las cuentas de administrador no tienen ficha de empleado: elige la cuenta de un trabajador.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ficha_sin_admin on public.empleados;
create trigger trg_ficha_sin_admin
  before insert or update of perfil_id on public.empleados
  for each row execute function public.ficha_sin_admin();

-- ----------------------------------------------------------------------------
-- 3. Hacer administrador a alguien que tiene ficha: antes, desvincularla
-- ----------------------------------------------------------------------------
create or replace function public.admin_sin_ficha()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.rol = 'admin' and old.rol is distinct from 'admin'
     and exists (select 1 from public.empleados e where e.perfil_id = new.id) then
    raise exception 'Esta cuenta está enlazada a una ficha de empleado. Desvincúlala en la ficha antes de hacerla administradora.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_admin_sin_ficha on public.perfiles;
create trigger trg_admin_sin_ficha
  before update of rol on public.perfiles
  for each row execute function public.admin_sin_ficha();

-- ----------------------------------------------------------------------------
-- 4. Contratar: misma función que en la 009, sin enlazar cuentas de admin
-- ----------------------------------------------------------------------------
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

  -- Si ya tiene cuenta en el CRM con alguno de sus correos, se vincula
  -- (nunca una cuenta de administrador: esas no tienen ficha).
  select p.id into v_perfil
  from public.perfiles p
  where lower(p.email) in (lower(c.email), v_correo)
    and p.rol <> 'admin'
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
-- 5. Comprobación: ninguna ficha enlazada a un administrador
-- ----------------------------------------------------------------------------
select count(*) as fichas_de_administradores   -- 0
from public.empleados e join public.perfiles p on p.id = e.perfil_id
where p.rol = 'admin';
