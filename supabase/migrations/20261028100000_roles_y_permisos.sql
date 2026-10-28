-- ============================================================================
-- 014 · Roles nuevos y permisos por rol
-- ----------------------------------------------------------------------------
-- Roles: admin · comercial · administracion (nuevo) · rrhh (nuevo) · empleado
--
-- Qué hace:
--   1. Añade los roles «administracion» y «rrhh».
--   2. Crea tres funciones cortas para las políticas:
--        mi_rol()            → rol de quien llama (null si su cuenta no está activa)
--        tiene_rol(...)      → ¿mi rol está en la lista?
--        es_gestor_rrhh()    → admin o rrhh
--   3. Rehace las políticas del CRM con la matriz aprobada en la fase 1.
--   4. RRHH lo gestionan admin y rrhh (antes solo admin).
--
-- Se puede ejecutar varias veces. Se ejecuta en una sola consulta: los roles
-- nuevos solo se usan como texto dentro de funciones, así que no hace falta
-- separarlo como la migración 002.
-- ============================================================================

alter type public.rol_usuario add value if not exists 'administracion';
alter type public.rol_usuario add value if not exists 'rrhh';

-- 1. Funciones de rol ---------------------------------------------------------
create or replace function public.mi_rol()
returns text language sql stable security definer set search_path = public as $$
  select rol::text from public.perfiles where id = auth.uid() and activo;
$$;

create or replace function public.tiene_rol(variadic p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() = any (p_roles), false);
$$;

create or replace function public.es_gestor_rrhh()
returns boolean language sql stable security definer set search_path = public as $$
  select public.tiene_rol('admin', 'rrhh');
$$;

revoke execute on function public.mi_rol() from public, anon;
revoke execute on function public.tiene_rol(text[]) from public, anon;
revoke execute on function public.es_gestor_rrhh() from public, anon;
grant execute on function public.mi_rol() to authenticated;
grant execute on function public.tiene_rol(text[]) to authenticated;
grant execute on function public.es_gestor_rrhh() to authenticated;

-- 2. Ayudante para escribir las políticas de una tabla en una línea ----------
-- Borra las políticas «de equipo» anteriores (equipo_*, admin_*, crm_*, rol_*)
-- y crea cuatro: lectura, alta, cambio y borrado, cada una con su lista de
-- roles. Una lista vacía significa «nadie». No toca otras políticas (p. ej.
-- la de la landing, que inserta leads de forma anónima).
create schema if not exists privado;

create or replace function privado.politicas_por_rol(
  p_tabla text, p_leen text[], p_crean text[], p_cambian text[], p_borran text[]
) returns void language plpgsql as $$
declare
  pol record;
  -- (select …) hace que Postgres evalúe la función una vez por consulta, no por fila
  plantilla constant text := '(select public.tiene_rol(variadic %L::text[]))';
begin
  for pol in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = p_tabla
       and (policyname like 'equipo\_%' or policyname like 'admin\_%'
            or policyname like 'crm\_%' or policyname like 'rol\_%')
  loop
    execute format('drop policy %I on public.%I', pol.policyname, p_tabla);
  end loop;

  execute format('alter table public.%I enable row level security', p_tabla);

  if cardinality(p_leen) > 0 then
    execute format('create policy rol_lectura on public.%I for select to authenticated using (%s)',
                   p_tabla, format(plantilla, p_leen));
  end if;
  if cardinality(p_crean) > 0 then
    execute format('create policy rol_alta on public.%I for insert to authenticated with check (%s)',
                   p_tabla, format(plantilla, p_crean));
  end if;
  if cardinality(p_cambian) > 0 then
    execute format('create policy rol_cambio on public.%I for update to authenticated using (%s) with check (%s)',
                   p_tabla, format(plantilla, p_cambian), format(plantilla, p_cambian));
  end if;
  if cardinality(p_borran) > 0 then
    execute format('create policy rol_borrado on public.%I for delete to authenticated using (%s)',
                   p_tabla, format(plantilla, p_borran));
  end if;
end $$;

revoke all on function privado.politicas_por_rol(text, text[], text[], text[], text[]) from public, anon, authenticated;

-- 3. Módulo de Oportunidades con la matriz nueva -----------------------------
--    tabla                      leen                                  crean                                 cambian                               borran
select privado.politicas_por_rol('oportunidades',         '{admin,comercial,administracion}', '{admin,comercial}',                '{admin,comercial}',                '{}');
select privado.politicas_por_rol('empresas',              '{admin,comercial,administracion}', '{admin,comercial}',                '{admin,comercial,administracion}', '{}');
select privado.politicas_por_rol('contactos',             '{admin,comercial,administracion}', '{admin,comercial}',                '{admin,comercial}',                '{}');
select privado.politicas_por_rol('oportunidad_servicios', '{admin,comercial,administracion}', '{admin,comercial}',                '{admin,comercial}',                '{admin,comercial}');
select privado.politicas_por_rol('interacciones',         '{admin,comercial,administracion}', '{admin,comercial,administracion}', '{admin,comercial,administracion}', '{admin,comercial,administracion}');
select privado.politicas_por_rol('tareas',                '{admin,comercial,administracion}', '{admin,comercial,administracion}', '{admin,comercial,administracion}', '{admin,comercial,administracion}');
select privado.politicas_por_rol('registro_automatizaciones', '{admin,comercial}',            '{admin,comercial}',                '{admin,comercial}',                '{}');
-- Catálogo («Productos»): lo mantienen admin y administración
select privado.politicas_por_rol('servicios',             '{admin,comercial,administracion}', '{admin,administracion}',           '{admin,administracion}',           '{admin,administracion}');
select privado.politicas_por_rol('plantillas_mensaje',    '{admin,comercial}',                '{admin}',                          '{admin}',                          '{admin}');
select privado.politicas_por_rol('reglas_automatizacion', '{admin,comercial}',                '{admin}',                          '{admin}',                          '{admin}');

-- 4. RRHH: admin y rrhh gestionan; cada persona ve lo suyo ---------------------
do $$
declare t text;
begin
  -- Tablas con «lo mío» (empleado_id) + gestión
  foreach t in array array['fichajes', 'vacaciones', 'tareas_onboarding', 'evaluaciones', 'nominas'] loop
    execute format('drop policy if exists "rrhh_lectura" on public.%I', t);
    execute format('create policy "rrhh_lectura" on public.%I for select to authenticated
                      using (public.es_gestor_rrhh() or empleado_id = public.mi_empleado_id())', t);
    execute format('drop policy if exists "rrhh_admin" on public.%I', t);
    execute format('create policy "rrhh_admin" on public.%I for all to authenticated
                      using (public.es_gestor_rrhh()) with check (public.es_gestor_rrhh())', t);
  end loop;

  -- Solo lectura de historiales
  foreach t in array array['tareas_onboarding_registro', 'evaluaciones_historial'] loop
    execute format('drop policy if exists "rrhh_lectura" on public.%I', t);
    execute format('create policy "rrhh_lectura" on public.%I for select to authenticated
                      using (public.es_gestor_rrhh() or empleado_id = public.mi_empleado_id())', t);
  end loop;

  -- Solo gestión
  foreach t in array array['candidatos', 'plantilla_onboarding'] loop
    execute format('drop policy if exists "rrhh_admin" on public.%I', t);
    execute format('create policy "rrhh_admin" on public.%I for all to authenticated
                      using (public.es_gestor_rrhh()) with check (public.es_gestor_rrhh())', t);
  end loop;
end $$;

drop policy if exists "rrhh_lectura" on public.empleados;
create policy "rrhh_lectura" on public.empleados for select to authenticated
  using (public.es_gestor_rrhh() or perfil_id = auth.uid());
drop policy if exists "rrhh_admin" on public.empleados;
create policy "rrhh_admin" on public.empleados for all to authenticated
  using (public.es_gestor_rrhh()) with check (public.es_gestor_rrhh());

drop policy if exists "rrhh_admin_lectura" on public.candidatos_cambios_fase;
create policy "rrhh_admin_lectura" on public.candidatos_cambios_fase for select to authenticated
  using (public.es_gestor_rrhh());

drop policy if exists "festivos_admin" on public.festivos;
create policy "festivos_admin" on public.festivos for all to authenticated
  using (public.es_gestor_rrhh()) with check (public.es_gestor_rrhh());

drop policy if exists "rrhh_storage_admin" on storage.objects;
create policy "rrhh_storage_admin" on storage.objects for all to authenticated
  using (bucket_id = 'rrhh' and public.es_gestor_rrhh())
  with check (bucket_id = 'rrhh' and public.es_gestor_rrhh());

-- Funciones de RRHH que comprobaban «es admin»: ahora «admin o rrhh».
-- (Mismo código que en 009/007/005; solo cambia esa comprobación.)
CREATE OR REPLACE FUNCTION public.contratar_candidato(p_candidato uuid, p_puesto text DEFAULT NULL::text, p_fecha_alta date DEFAULT CURRENT_DATE, p_dominio text DEFAULT 'agussolve.com'::text)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
declare
  c          public.candidatos%rowtype;
  v_base     text;
  v_correo   text;
  v_n        integer := 1;
  v_empleado uuid;
  v_perfil   uuid;
begin
  if not public.es_gestor_rrhh() then
    raise exception 'Solo administración o RRHH pueden contratar.' using errcode = '42501';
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
$function$

;

CREATE OR REPLACE FUNCTION public.preparar_vacaciones()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
    if v_con_sesion and not (public.es_gestor_rrhh() or old.empleado_id = public.mi_empleado_id()) then
      raise exception 'Solo puede cancelarla quien la pidió o RRHH.' using errcode = '42501';
    end if;
    new.comentario_revision := null;
  else
    -- aprobar o rechazar
    if v_con_sesion and not public.es_gestor_rrhh() then
      raise exception 'Solo RRHH puede aprobar o rechazar vacaciones.' using errcode = '42501';
    end if;
    if v_con_sesion and old.empleado_id = public.mi_empleado_id() then
      raise exception 'Tus vacaciones las tiene que revisar otra persona de RRHH.' using errcode = '42501';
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
$function$

;

CREATE OR REPLACE FUNCTION public.proteger_nomina()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if auth.uid() is null or public.es_gestor_rrhh() then
    return new;
  end if;

  if old.firmada_en is not null then
    raise exception 'Esta nómina ya está firmada.' using errcode = '42501';
  end if;

  if new.empleado_id is distinct from old.empleado_id
     or new.anio is distinct from old.anio
     or new.mes is distinct from old.mes
     or new.importe_neto is distinct from old.importe_neto
     or new.pdf_path is distinct from old.pdf_path then
    raise exception 'Solo puedes firmar la nómina, no modificarla.' using errcode = '42501';
  end if;

  if new.firma_path is null or new.pdf_firmado_path is null then
    raise exception 'Falta la firma.';
  end if;

  new.firmada_en := now();
  new.firmada_por := auth.uid();
  return new;
end;
$function$

;

-- Cuentas de empleados: RRHH puede dar acceso a una cuenta NUEVA, y solo con el
-- rol «empleado». Cambiar roles o dar otros accesos sigue siendo del admin.
create or replace function public.proteger_perfil()
returns trigger language plpgsql as $function$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.id is distinct from old.id or new.email is distinct from old.email then
    raise exception 'El id y el email de un perfil no se pueden cambiar desde el CRM.'
      using errcode = '42501';
  end if;

  if (new.rol is distinct from old.rol or new.activo is distinct from old.activo) then
    if public.es_admin() then
      null;
    elsif public.es_gestor_rrhh() and not old.activo and new.activo and new.rol::text = 'empleado' then
      null;
    else
      raise exception 'Solo un administrador puede cambiar roles o dar acceso.'
        using errcode = '42501';
    end if;
    if old.id = auth.uid() then
      raise exception 'No puedes quitarte a ti mismo el acceso ni el rol de administrador.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;

drop policy if exists "perfiles_rrhh_activar" on public.perfiles;
create policy "perfiles_rrhh_activar" on public.perfiles for update to authenticated
  using (public.es_gestor_rrhh() and not activo)
  with check (public.es_gestor_rrhh());

-- Comprobación ---------------------------------------------------------------
select tablename, string_agg(policyname || ':' || cmd, ', ' order by policyname) as politicas
  from pg_policies
 where schemaname = 'public'
   and tablename in ('oportunidades', 'empresas', 'servicios', 'tareas', 'empleados', 'nominas')
 group by tablename
 order by tablename;
