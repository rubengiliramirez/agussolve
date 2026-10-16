-- ============================================================================
-- AgusSolve — Migración 013: cuentas de los empleados
--
-- Ejecutar DESPUÉS de la 012. Es idempotente.
--
--   · Nuevo rol «empleado»: entra al CRM solo para su espacio de RRHH
--     (fichar, vacaciones, tareas, evaluaciones y nóminas). No ve ventas.
--   · El correo corporativo nombre.apellido@agussolve.com lo genera la base de
--     datos al crear la ficha, y no se cambia después: es su usuario de acceso.
--   · La cuenta (usuario y contraseña) la crea el servidor del CRM con la
--     clave service_role, que solo existe en Vercel. Esta migración no la usa.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Rol «empleado»
-- (Se usa como texto dentro de funciones, así que puede ir en el mismo script.)
-- ----------------------------------------------------------------------------
alter type public.rol_usuario add value if not exists 'empleado';

-- Cualquier cuenta activa (incluidos los empleados): para su espacio de RRHH.
create or replace function public.es_cuenta_activa()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo);
$$;
revoke execute on function public.es_cuenta_activa() from public, anon;
grant execute on function public.es_cuenta_activa() to authenticated;

-- Miembro del equipo (admin o comercial): el que ve ventas, clientes, etc.
-- Un «empleado» ya no cuenta como miembro: el resto del CRM le devuelve 0 filas.
create or replace function public.es_miembro_activo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfiles where id = auth.uid() and activo and rol::text <> 'empleado'
  );
$$;

-- Las políticas de RRHH que usaba el trabajador pasan a es_cuenta_activa().
drop policy if exists "rrhh_lectura" on public.plantilla_onboarding;
create policy "rrhh_lectura" on public.plantilla_onboarding for select to authenticated
  using (public.es_cuenta_activa());

drop policy if exists "rrhh_fichar_propio" on public.fichajes;
create policy "rrhh_fichar_propio" on public.fichajes for insert to authenticated
  with check (empleado_id = public.mi_empleado_id() and public.es_cuenta_activa());

drop policy if exists "rrhh_pedir_vacaciones" on public.vacaciones;
create policy "rrhh_pedir_vacaciones" on public.vacaciones for insert to authenticated
  with check (empleado_id = public.mi_empleado_id() and public.es_cuenta_activa());

drop policy if exists "festivos_lectura" on public.festivos;
create policy "festivos_lectura" on public.festivos for select to authenticated
  using (public.es_cuenta_activa());

-- ----------------------------------------------------------------------------
-- 2. Correo corporativo automático
-- nombre.apellido@agussolve.com en minúsculas, sin tildes y con la ñ como n;
-- con un número si ya lo usa otra ficha u otra cuenta (ana.lopez2@…).
-- ----------------------------------------------------------------------------
create or replace function public.correo_corporativo_libre(
  p_nombre text, p_apellidos text, p_dominio text default 'agussolve.com'
)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_base   text;
  v_correo text;
  v_n      integer := 1;
begin
  v_base := public.slug_correo(p_nombre);
  if public.slug_correo(split_part(trim(coalesce(p_apellidos, '')), ' ', 1)) <> '' then
    v_base := v_base || '.' || public.slug_correo(split_part(trim(p_apellidos), ' ', 1));
  end if;
  if v_base = '' then
    v_base := 'empleado';
  end if;

  v_correo := v_base || '@' || p_dominio;
  while exists (select 1 from public.empleados where lower(email_corporativo) = v_correo)
     or exists (select 1 from public.perfiles where lower(email) = v_correo) loop
    v_n := v_n + 1;
    v_correo := v_base || v_n || '@' || p_dominio;
  end loop;
  return v_correo;
end;
$$;
revoke execute on function public.correo_corporativo_libre(text, text, text) from public, anon;
grant execute on function public.correo_corporativo_libre(text, text, text) to authenticated;

create or replace function public.preparar_correo_corporativo()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.email_corporativo is null or trim(new.email_corporativo) = '' then
      new.email_corporativo := public.correo_corporativo_libre(new.nombre, new.apellidos);
    end if;
    new.email_corporativo := lower(trim(new.email_corporativo));
    return new;
  end if;

  -- UPDATE: una vez puesto, no se cambia (es el usuario para entrar al CRM).
  if old.email_corporativo is not null and new.email_corporativo is distinct from old.email_corporativo then
    raise exception 'El correo corporativo no se puede cambiar: es el usuario con el que la persona entra al CRM.'
      using errcode = '42501';
  end if;
  if old.email_corporativo is null and new.email_corporativo is null then
    new.email_corporativo := public.correo_corporativo_libre(new.nombre, new.apellidos);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_preparar_correo_corporativo on public.empleados;
create trigger trg_preparar_correo_corporativo
  before insert or update of email_corporativo on public.empleados
  for each row execute function public.preparar_correo_corporativo();

-- Las fichas antiguas sin correo reciben el suyo.
-- (Una a una, para que dos «Ana López» no reciban el mismo correo.)
do $$
declare r record;
begin
  for r in select id, nombre, apellidos from public.empleados where email_corporativo is null order by fecha_creacion loop
    update public.empleados
    set email_corporativo = public.correo_corporativo_libre(r.nombre, r.apellidos)
    where id = r.id;
  end loop;
end$$;

-- ----------------------------------------------------------------------------
-- 3. Comprobación
-- ----------------------------------------------------------------------------
select
  (select count(*) from public.empleados where email_corporativo is null) as fichas_sin_correo,  -- 0
  (select count(*) from pg_enum e join pg_type t on t.oid = e.enumtypid
    where t.typname = 'rol_usuario' and e.enumlabel = 'empleado')         as rol_empleado;       -- 1
