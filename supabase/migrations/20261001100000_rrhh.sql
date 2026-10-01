-- ============================================================================
-- AgusSolve — Migración 005: módulo de Recursos Humanos
--
-- Ejecutar DESPUÉS de la 004 (seguridad_y_antispam), en una consulta nueva.
-- Es idempotente. Si Supabase avisa de "destructive operations" o de RLS,
-- pulsa "Run and enable RLS": son los mismos avisos de siempre.
--
-- Qué crea:
--   empleados ............ ficha del trabajador (nombre, foto, puesto…)
--   fichajes ............. entradas y salidas
--   vacaciones ........... solicitudes y su aprobación
--   plantilla_onboarding . tareas tipo del primer día
--   tareas_onboarding .... el "check de inicio" de cada empleado
--   candidatos ........... procesos de selección con su CV
--   evaluaciones ......... nota del 1 al 5 por trimestre
--   nominas .............. PDF de la nómina y su firma
--   bucket "rrhh" ........ almacenamiento privado de fotos, CV y nóminas
--
-- Permisos: un admin gestiona todo. Cualquier otra cuenta solo ve SU ficha
-- (la que tiene su perfil vinculado): fichar, pedir vacaciones, ver sus
-- evaluaciones y ver y firmar sus nóminas. Los candidatos solo los ve un admin.
-- ============================================================================

-- ============================================================================
-- 0. TIPOS
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_type where typname = 'estado_empleado') then
    create type public.estado_empleado as enum ('activo', 'baja');
  end if;
  if not exists (select 1 from pg_type where typname = 'tipo_fichaje') then
    create type public.tipo_fichaje as enum ('entrada', 'salida');
  end if;
  if not exists (select 1 from pg_type where typname = 'estado_vacaciones') then
    create type public.estado_vacaciones as enum ('pendiente', 'aprobada', 'rechazada');
  end if;
  if not exists (select 1 from pg_type where typname = 'estado_candidato') then
    create type public.estado_candidato as enum
      ('recibido', 'entrevista', 'prueba', 'oferta', 'contratado', 'descartado');
  end if;
end$$;

-- ============================================================================
-- 1. EMPLEADOS
-- ============================================================================
create table if not exists public.empleados (
  id                  uuid primary key default gen_random_uuid(),
  perfil_id           uuid unique references public.perfiles(id) on delete set null,
  nombre              text not null check (char_length(trim(nombre)) between 1 and 80),
  apellidos           text check (apellidos is null or char_length(apellidos) <= 120),
  puesto              text not null check (char_length(trim(puesto)) between 2 and 120),
  departamento        text,
  email_corporativo   text unique check (email_corporativo is null or email_corporativo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  email_personal      text,
  telefono            text,
  foto_path           text,
  fecha_alta          date not null default current_date,
  estado              public.estado_empleado not null default 'activo',
  dias_vacaciones     integer not null default 22 check (dias_vacaciones between 0 and 60),
  candidato_id        uuid,
  notas               text,
  fecha_creacion      timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

drop trigger if exists trg_empleados_updated on public.empleados;
create trigger trg_empleados_updated before update on public.empleados
  for each row execute function public.set_fecha_actualizacion();

-- La ficha de quien ha iniciado sesión (null si su cuenta no está vinculada).
create or replace function public.mi_empleado_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.empleados where perfil_id = auth.uid() limit 1;
$$;
revoke execute on function public.mi_empleado_id() from public, anon;
grant execute on function public.mi_empleado_id() to authenticated;

-- ============================================================================
-- 2. FICHAJES
-- ============================================================================
create table if not exists public.fichajes (
  id             uuid primary key default gen_random_uuid(),
  empleado_id    uuid not null references public.empleados(id) on delete cascade,
  tipo           public.tipo_fichaje not null,
  momento        timestamptz not null default now(),
  registrado_por uuid references public.perfiles(id) on delete set null,
  nota           text
);
create index if not exists fichajes_empleado_momento_idx on public.fichajes (empleado_id, momento desc);

-- Un trabajador no puede fichar con otra hora que la de ahora mismo.
-- Solo un admin puede registrar o corregir un fichaje con otra hora.
create or replace function public.sellar_fichaje()
returns trigger language plpgsql as $$
begin
  new.registrado_por := coalesce(auth.uid(), new.registrado_por);
  if auth.uid() is not null and not public.es_admin() then
    new.momento := now();
  end if;
  return new;
end;
$$;
drop trigger if exists trg_sellar_fichaje on public.fichajes;
create trigger trg_sellar_fichaje before insert on public.fichajes
  for each row execute function public.sellar_fichaje();

-- ============================================================================
-- 3. VACACIONES
-- ============================================================================
create table if not exists public.vacaciones (
  id             uuid primary key default gen_random_uuid(),
  empleado_id    uuid not null references public.empleados(id) on delete cascade,
  fecha_inicio   date not null,
  fecha_fin      date not null,
  dias           integer not null default 0,
  motivo         text,
  estado         public.estado_vacaciones not null default 'pendiente',
  revisado_por   uuid references public.perfiles(id) on delete set null,
  revisado_en    timestamptz,
  comentario_revision text,
  fecha_creacion timestamptz not null default now(),
  constraint vacaciones_rango_check check (fecha_fin >= fecha_inicio),
  constraint vacaciones_maximo_check check (fecha_fin - fecha_inicio <= 60)
);
create index if not exists vacaciones_empleado_idx on public.vacaciones (empleado_id, fecha_inicio desc);

-- Días laborables (lunes a viernes) del rango. No descuenta festivos.
create or replace function public.dias_laborables(p_inicio date, p_fin date)
returns integer language sql immutable as $$
  select count(*)::integer
  from generate_series(p_inicio, p_fin, interval '1 day') d
  where extract(isodow from d) < 6;
$$;

create or replace function public.preparar_vacaciones()
returns trigger language plpgsql as $$
begin
  new.dias := public.dias_laborables(new.fecha_inicio, new.fecha_fin);

  if tg_op = 'INSERT' then
    -- Quien no es admin solo puede pedir: siempre nace pendiente.
    if auth.uid() is not null and not public.es_admin() then
      new.estado := 'pendiente';
      new.revisado_por := null;
      new.revisado_en := null;
    end if;
  elsif new.estado is distinct from old.estado then
    -- Nadie aprueba (ni rechaza) sus propias vacaciones.
    if auth.uid() is not null and exists (
      select 1 from public.empleados e where e.id = new.empleado_id and e.perfil_id = auth.uid()
    ) then
      raise exception 'Tus vacaciones las tiene que revisar otro administrador.' using errcode = '42501';
    end if;
    new.revisado_por := auth.uid();
    new.revisado_en := now();
  end if;
  return new;
end;
$$;
drop trigger if exists trg_preparar_vacaciones on public.vacaciones;
create trigger trg_preparar_vacaciones before insert or update on public.vacaciones
  for each row execute function public.preparar_vacaciones();

-- ============================================================================
-- 4. CHECK DE INICIO (onboarding)
-- ============================================================================
create table if not exists public.plantilla_onboarding (
  id      uuid primary key default gen_random_uuid(),
  titulo  text not null unique,
  orden   integer not null default 0,
  activa  boolean not null default true
);

insert into public.plantilla_onboarding (titulo, orden) values
  ('Firmar el contrato', 1),
  ('Alta en la Seguridad Social', 2),
  ('Crear el correo corporativo', 3),
  ('Entregar el portátil', 4),
  ('Dar acceso al CRM y a las herramientas', 5),
  ('Presentación al equipo', 6)
on conflict (titulo) do nothing;

create table if not exists public.tareas_onboarding (
  id             uuid primary key default gen_random_uuid(),
  empleado_id    uuid not null references public.empleados(id) on delete cascade,
  titulo         text not null,
  orden          integer not null default 0,
  completada     boolean not null default false,
  completada_en  timestamptz,
  completada_por uuid references public.perfiles(id) on delete set null
);
create index if not exists tareas_onboarding_empleado_idx on public.tareas_onboarding (empleado_id, orden);

create or replace function public.sellar_tarea_onboarding()
returns trigger language plpgsql as $$
begin
  if new.completada and not coalesce(old.completada, false) then
    new.completada_en := now();
    new.completada_por := auth.uid();
  elsif not new.completada then
    new.completada_en := null;
    new.completada_por := null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_sellar_onboarding on public.tareas_onboarding;
create trigger trg_sellar_onboarding before update on public.tareas_onboarding
  for each row execute function public.sellar_tarea_onboarding();

-- Todo empleado nuevo recibe las tareas de la plantilla.
create or replace function public.crear_onboarding()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.tareas_onboarding (empleado_id, titulo, orden)
  select new.id, p.titulo, p.orden
  from public.plantilla_onboarding p
  where p.activa;
  return new;
end;
$$;
drop trigger if exists trg_crear_onboarding on public.empleados;
create trigger trg_crear_onboarding after insert on public.empleados
  for each row execute function public.crear_onboarding();

-- ============================================================================
-- 5. CANDIDATOS (procesos de selección)
-- ============================================================================
create table if not exists public.candidatos (
  id                  uuid primary key default gen_random_uuid(),
  nombre              text not null check (char_length(trim(nombre)) between 1 and 80),
  apellidos           text,
  email               text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono            text,
  puesto              text not null,
  cv_path             text,
  estado              public.estado_candidato not null default 'recibido',
  notas               text,
  empleado_id         uuid references public.empleados(id) on delete set null,
  fecha_creacion      timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);
create index if not exists candidatos_estado_idx on public.candidatos (estado, fecha_creacion desc);

drop trigger if exists trg_candidatos_updated on public.candidatos;
create trigger trg_candidatos_updated before update on public.candidatos
  for each row execute function public.set_fecha_actualizacion();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'empleados_candidato_fk') then
    alter table public.empleados
      add constraint empleados_candidato_fk foreign key (candidato_id)
      references public.candidatos(id) on delete set null;
  end if;
end$$;

-- "nombre.apellido" sin tildes, ñ ni espacios: "José Núñez" → "jose.nunez"
create or replace function public.slug_correo(p_texto text)
returns text language sql immutable as $$
  select regexp_replace(
    translate(lower(trim(coalesce(p_texto, ''))),
              'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
    '[^a-z0-9]+', '', 'g');
$$;

-- Contrata a un candidato: crea su ficha con el correo corporativo y el check
-- de inicio, y lo marca como contratado. Todo en una transacción.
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

  select * into c from public.candidatos where id = p_candidato for update;
  if not found then
    raise exception 'El candidato no existe.';
  end if;
  if c.estado = 'contratado' and c.empleado_id is not null then
    return c.empleado_id;
  end if;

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
     fecha_alta, candidato_id, perfil_id)
  values
    (trim(c.nombre), nullif(trim(coalesce(c.apellidos, '')), ''),
     coalesce(nullif(trim(p_puesto), ''), c.puesto), v_correo, c.email, c.telefono,
     coalesce(p_fecha_alta, current_date), c.id, v_perfil)
  returning id into v_empleado;
  -- (las tareas del check de inicio las crea el trigger trg_crear_onboarding)

  update public.candidatos
  set estado = 'contratado', empleado_id = v_empleado
  where id = c.id;

  return v_empleado;
end;
$$;
revoke execute on function public.contratar_candidato(uuid, text, date, text) from public, anon;
grant execute on function public.contratar_candidato(uuid, text, date, text) to authenticated;

-- ============================================================================
-- 6. EVALUACIONES
-- ============================================================================
create table if not exists public.evaluaciones (
  id             uuid primary key default gen_random_uuid(),
  empleado_id    uuid not null references public.empleados(id) on delete cascade,
  anio           integer not null check (anio between 2000 and 2100),
  trimestre      integer not null check (trimestre between 1 and 4),
  puntuacion     integer not null check (puntuacion between 1 and 5),
  comentario     text check (comentario is null or char_length(comentario) <= 2000),
  evaluador_id   uuid references public.perfiles(id) on delete set null,
  fecha_creacion timestamptz not null default now(),
  unique (empleado_id, anio, trimestre)
);

-- ============================================================================
-- 7. NÓMINAS
-- ============================================================================
create table if not exists public.nominas (
  id                 uuid primary key default gen_random_uuid(),
  empleado_id        uuid not null references public.empleados(id) on delete cascade,
  anio               integer not null check (anio between 2000 and 2100),
  mes                integer not null check (mes between 1 and 12),
  importe_neto       numeric(10,2) check (importe_neto is null or importe_neto >= 0),
  pdf_path           text not null,
  subida_por         uuid references public.perfiles(id) on delete set null,
  fecha_subida       timestamptz not null default now(),
  firma_path         text,
  pdf_firmado_path   text,
  firmada_en         timestamptz,
  firmada_por        uuid references public.perfiles(id) on delete set null,
  unique (empleado_id, anio, mes)
);

-- El trabajador solo puede tocar su nómina para firmarla, una vez, y la
-- hora y el autor de la firma los pone la base de datos, no el navegador.
create or replace function public.proteger_nomina()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null or public.es_admin() then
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
$$;
drop trigger if exists trg_proteger_nomina on public.nominas;
create trigger trg_proteger_nomina before update on public.nominas
  for each row execute function public.proteger_nomina();

-- ============================================================================
-- 8. ROW LEVEL SECURITY
-- ============================================================================
alter table public.empleados            enable row level security;
alter table public.fichajes             enable row level security;
alter table public.vacaciones           enable row level security;
alter table public.plantilla_onboarding enable row level security;
alter table public.tareas_onboarding    enable row level security;
alter table public.candidatos           enable row level security;
alter table public.evaluaciones         enable row level security;
alter table public.nominas              enable row level security;

-- Lectura: el admin todo; cada uno, lo suyo.
do $$
declare t text;
begin
  foreach t in array array['fichajes', 'vacaciones', 'tareas_onboarding', 'evaluaciones', 'nominas'] loop
    execute format('drop policy if exists "rrhh_lectura" on public.%I', t);
    execute format(
      'create policy "rrhh_lectura" on public.%I for select to authenticated
         using (public.es_admin() or empleado_id = public.mi_empleado_id())', t);
    execute format('drop policy if exists "rrhh_admin" on public.%I', t);
    execute format(
      'create policy "rrhh_admin" on public.%I for all to authenticated
         using (public.es_admin()) with check (public.es_admin())', t);
  end loop;
end$$;

drop policy if exists "rrhh_lectura" on public.empleados;
create policy "rrhh_lectura" on public.empleados for select to authenticated
  using (public.es_admin() or perfil_id = auth.uid());
drop policy if exists "rrhh_admin" on public.empleados;
create policy "rrhh_admin" on public.empleados for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists "rrhh_admin" on public.candidatos;
create policy "rrhh_admin" on public.candidatos for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists "rrhh_lectura" on public.plantilla_onboarding;
create policy "rrhh_lectura" on public.plantilla_onboarding for select to authenticated
  using (public.es_miembro_activo());
drop policy if exists "rrhh_admin" on public.plantilla_onboarding;
create policy "rrhh_admin" on public.plantilla_onboarding for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- Lo que puede hacer cada trabajador con su propia ficha:
drop policy if exists "rrhh_fichar_propio" on public.fichajes;
create policy "rrhh_fichar_propio" on public.fichajes for insert to authenticated
  with check (empleado_id = public.mi_empleado_id() and public.es_miembro_activo());

drop policy if exists "rrhh_pedir_vacaciones" on public.vacaciones;
create policy "rrhh_pedir_vacaciones" on public.vacaciones for insert to authenticated
  with check (empleado_id = public.mi_empleado_id() and public.es_miembro_activo());

drop policy if exists "rrhh_cancelar_vacaciones" on public.vacaciones;
create policy "rrhh_cancelar_vacaciones" on public.vacaciones for delete to authenticated
  using (empleado_id = public.mi_empleado_id() and estado = 'pendiente');

drop policy if exists "rrhh_firmar_nomina" on public.nominas;
create policy "rrhh_firmar_nomina" on public.nominas for update to authenticated
  using (empleado_id = public.mi_empleado_id() and firmada_en is null)
  with check (empleado_id = public.mi_empleado_id());

grant select, insert, update, delete on
  public.empleados, public.fichajes, public.vacaciones, public.plantilla_onboarding,
  public.tareas_onboarding, public.candidatos, public.evaluaciones, public.nominas
  to authenticated;

-- ============================================================================
-- 9. ALMACENAMIENTO PRIVADO (bucket "rrhh")
--
--   fotos/<empleado_id>/…      foto de la ficha
--   cvs/<candidato_id>/…       CV del candidato (solo admin)
--   nominas/<empleado_id>/…    PDF de la nómina
--   firmas/<empleado_id>/…     firma dibujada y PDF firmado
--
-- Privado: nada se puede abrir con un enlace público. El CRM genera enlaces
-- temporales (1 hora) para quien tiene permiso.
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rrhh', 'rrhh', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "rrhh_storage_admin" on storage.objects;
create policy "rrhh_storage_admin" on storage.objects for all to authenticated
  using (bucket_id = 'rrhh' and public.es_admin())
  with check (bucket_id = 'rrhh' and public.es_admin());

drop policy if exists "rrhh_storage_leer_propio" on storage.objects;
create policy "rrhh_storage_leer_propio" on storage.objects for select to authenticated
  using (
    bucket_id = 'rrhh'
    and (storage.foldername(name))[1] in ('fotos', 'nominas', 'firmas')
    and (storage.foldername(name))[2] = public.mi_empleado_id()::text
  );

drop policy if exists "rrhh_storage_subir_firma" on storage.objects;
create policy "rrhh_storage_subir_firma" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'rrhh'
    and (storage.foldername(name))[1] = 'firmas'
    and (storage.foldername(name))[2] = public.mi_empleado_id()::text
  );

-- ============================================================================
-- 10. COMPROBACIÓN
-- ============================================================================
select
  (select count(*) from information_schema.tables
    where table_schema = 'public'
      and table_name in ('empleados','fichajes','vacaciones','plantilla_onboarding',
                         'tareas_onboarding','candidatos','evaluaciones','nominas')) as tablas_rrhh,  -- 8
  (select count(*) from public.plantilla_onboarding) as tareas_check_inicio,                         -- 6
  (select count(*) from storage.buckets where id = 'rrhh') as bucket_rrhh;                           -- 1
