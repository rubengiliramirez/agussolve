-- ============================================================================
-- AgusSolve — Migración 002: modelo relacional completo del CRM
--
-- Ejecutar DESPUÉS de 002a (ampliar_enum_estado.sql).
-- Es idempotente: puedes lanzarla varias veces sin romper nada.
--
-- Módulos que cubre:
--   1. Perfiles de equipo          -> perfiles
--   2. Contactos y empresas        -> empresas, contactos, interacciones
--   3. Pipeline y oportunidades    -> oportunidades (ampliada), servicios,
--                                     oportunidad_servicios
--   4. Agenda y tareas             -> tareas
--   5. Reportes                    -> vistas de agregación
--   6. Automatización              -> plantillas_mensaje, reglas_automatizacion,
--                                     registro_automatizaciones
-- ============================================================================

create extension if not exists "pgcrypto";

-- ============================================================================
-- 0. TIPOS ENUMERADOS
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_type where typname = 'rol_usuario') then
    create type public.rol_usuario as enum ('admin', 'comercial');
  end if;

  if not exists (select 1 from pg_type where typname = 'tipo_interaccion') then
    create type public.tipo_interaccion as enum
      ('llamada', 'email', 'reunion', 'whatsapp', 'nota', 'formulario_web');
  end if;

  if not exists (select 1 from pg_type where typname = 'tipo_tarea') then
    create type public.tipo_tarea as enum
      ('llamada', 'email', 'reunion', 'seguimiento', 'otro');
  end if;

  if not exists (select 1 from pg_type where typname = 'estado_tarea') then
    create type public.estado_tarea as enum ('pendiente', 'completada', 'cancelada');
  end if;

  if not exists (select 1 from pg_type where typname = 'prioridad') then
    create type public.prioridad as enum ('baja', 'media', 'alta');
  end if;

  if not exists (select 1 from pg_type where typname = 'canal_mensaje') then
    create type public.canal_mensaje as enum ('email', 'whatsapp');
  end if;

  if not exists (select 1 from pg_type where typname = 'evento_automatizacion') then
    create type public.evento_automatizacion as enum
      ('lead_creado', 'estado_cambiado', 'oportunidad_ganada', 'oportunidad_perdida');
  end if;

  if not exists (select 1 from pg_type where typname = 'accion_automatizacion') then
    create type public.accion_automatizacion as enum
      ('enviar_email', 'crear_tarea', 'registrar_interaccion');
  end if;
end$$;

-- Función compartida para el trigger de fecha_actualizacion -----------------
create or replace function public.set_fecha_actualizacion()
returns trigger language plpgsql as $$
begin
  new.fecha_actualizacion = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. PERFILES — el equipo comercial
-- Espejo de auth.users con los datos de negocio. No guardamos contraseñas:
-- de eso se encarga Supabase Auth.
-- ============================================================================
create table if not exists public.perfiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  nombre_completo text not null default 'Sin nombre',
  email           text not null,
  rol             public.rol_usuario not null default 'comercial',
  telefono        text,
  activo          boolean not null default true,
  fecha_creacion  timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

comment on table public.perfiles is 'Miembros del equipo comercial. Se crea solo al registrar un usuario en Auth.';

drop trigger if exists trg_perfiles_updated on public.perfiles;
create trigger trg_perfiles_updated before update on public.perfiles
  for each row execute function public.set_fecha_actualizacion();

-- Alta automática del perfil cuando Supabase crea el usuario ---------------
create or replace function public.crear_perfil_para_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email, nombre_completo)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'nombre_completo', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_crear_perfil on auth.users;
create trigger trg_crear_perfil
  after insert on auth.users
  for each row execute function public.crear_perfil_para_usuario();

-- Rellena los perfiles de los usuarios que ya existían ---------------------
insert into public.perfiles (id, email, nombre_completo)
select u.id, u.email, split_part(u.email, '@', 1)
from auth.users u
on conflict (id) do nothing;

-- ============================================================================
-- 2. EMPRESAS
-- ============================================================================
create table if not exists public.empresas (
  id              uuid primary key default gen_random_uuid(),
  nombre          text not null,
  cif             text,
  sector          text,
  sitio_web       text,
  telefono        text,
  direccion       text,
  ciudad          text,
  pais            text default 'España',
  num_empleados   integer check (num_empleados is null or num_empleados >= 0),
  notas           text,
  fecha_creacion  timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

-- Índice único sobre el nombre normalizado: evita "Finova Tech" duplicada
-- como "finova tech". Es lo que permite al trigger de la landing reutilizar
-- la empresa en vez de crear una nueva en cada formulario.
create unique index if not exists empresas_nombre_norm_idx
  on public.empresas (lower(trim(nombre)));

drop trigger if exists trg_empresas_updated on public.empresas;
create trigger trg_empresas_updated before update on public.empresas
  for each row execute function public.set_fecha_actualizacion();

-- ============================================================================
-- 3. CONTACTOS
-- ============================================================================
create table if not exists public.contactos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid references public.empresas(id) on delete set null,
  nombre          text not null,
  apellidos       text,
  cargo           text,
  email           text not null,
  telefono        text,
  movil           text,
  linkedin        text,
  es_principal    boolean not null default false,
  origen          text default 'landing',
  notas           text,
  fecha_creacion  timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

create unique index if not exists contactos_email_norm_idx
  on public.contactos (lower(trim(email)));
create index if not exists contactos_empresa_idx on public.contactos (empresa_id);

drop trigger if exists trg_contactos_updated on public.contactos;
create trigger trg_contactos_updated before update on public.contactos
  for each row execute function public.set_fecha_actualizacion();

-- ============================================================================
-- 4. SERVICIOS — catálogo de lo que vende AgusSolve
-- ============================================================================
create table if not exists public.servicios (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null unique,
  descripcion    text,
  precio_base    numeric(12,2) not null default 0 check (precio_base >= 0),
  activo         boolean not null default true,
  fecha_creacion timestamptz not null default now()
);

insert into public.servicios (nombre, descripcion, precio_base) values
  ('Migración Cloud',        'Traslado de infraestructura on-premise a AWS, GCP o Azure.', 18000),
  ('Consultoría DevOps',     'Diseño de pipelines CI/CD y cultura de despliegue continuo.', 12000),
  ('Automatización de procesos', 'Integración de flujos de trabajo y RPA a medida.',        9500),
  ('Auditoría de seguridad', 'Revisión de vulnerabilidades, backups y compliance ISO 27001.', 6000),
  ('Soporte gestionado 24/7','Monitorización y soporte de infraestructura crítica.',        24000)
on conflict (nombre) do nothing;

-- ============================================================================
-- 5. OPORTUNIDADES — ampliación de la tabla existente
-- Las columnas nombre/empresa/email/telefono/mensaje se CONSERVAN: son la
-- captura en crudo del formulario público. La landing sigue funcionando sin
-- tocar una línea de su código.
-- ============================================================================
alter table public.oportunidades
  add column if not exists titulo                 text,
  add column if not exists empresa_id             uuid references public.empresas(id) on delete set null,
  add column if not exists contacto_id            uuid references public.contactos(id) on delete set null,
  add column if not exists asignado_a             uuid references public.perfiles(id) on delete set null,
  add column if not exists valor_estimado         numeric(12,2) not null default 0,
  add column if not exists probabilidad           integer not null default 10,
  add column if not exists fecha_cierre_prevista  date,
  add column if not exists fecha_cierre_real      date,
  add column if not exists motivo_perdida         text,
  add column if not exists prioridad              public.prioridad not null default 'media';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'oportunidades_probabilidad_check'
  ) then
    alter table public.oportunidades
      add constraint oportunidades_probabilidad_check
      check (probabilidad between 0 and 100);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'oportunidades_valor_check'
  ) then
    alter table public.oportunidades
      add constraint oportunidades_valor_check check (valor_estimado >= 0);
  end if;
end$$;

-- Valor ponderado: lo que de verdad se usa para prever ingresos.
-- Columna generada, así que Postgres la mantiene sola y nunca se desincroniza.
alter table public.oportunidades
  add column if not exists valor_ponderado numeric(14,4)
  generated always as (valor_estimado * probabilidad / 100.0) stored;

create index if not exists oportunidades_asignado_idx on public.oportunidades (asignado_a);
create index if not exists oportunidades_empresa_idx  on public.oportunidades (empresa_id);
create index if not exists oportunidades_contacto_idx on public.oportunidades (contacto_id);

-- ============================================================================
-- 6. LÍNEAS DE OPORTUNIDAD — qué servicios entran en cada negocio
-- ============================================================================
create table if not exists public.oportunidad_servicios (
  oportunidad_id  uuid not null references public.oportunidades(id) on delete cascade,
  servicio_id     uuid not null references public.servicios(id) on delete restrict,
  cantidad        integer not null default 1 check (cantidad > 0),
  precio_unitario numeric(12,2) not null default 0 check (precio_unitario >= 0),
  primary key (oportunidad_id, servicio_id)
);

-- Al tocar las líneas, recalcula el valor de la oportunidad.
create or replace function public.recalcular_valor_oportunidad()
returns trigger language plpgsql as $$
declare
  v_oportunidad uuid := coalesce(new.oportunidad_id, old.oportunidad_id);
begin
  update public.oportunidades o
  set valor_estimado = coalesce((
        select sum(os.cantidad * os.precio_unitario)
        from public.oportunidad_servicios os
        where os.oportunidad_id = v_oportunidad
      ), 0)
  where o.id = v_oportunidad;
  return null;
end;
$$;

drop trigger if exists trg_recalcular_valor on public.oportunidad_servicios;
create trigger trg_recalcular_valor
  after insert or update or delete on public.oportunidad_servicios
  for each row execute function public.recalcular_valor_oportunidad();

-- ============================================================================
-- 7. INTERACCIONES — el historial de todo lo hablado
-- ============================================================================
create table if not exists public.interacciones (
  id              uuid primary key default gen_random_uuid(),
  contacto_id     uuid references public.contactos(id) on delete cascade,
  empresa_id      uuid references public.empresas(id) on delete cascade,
  oportunidad_id  uuid references public.oportunidades(id) on delete cascade,
  tipo            public.tipo_interaccion not null default 'nota',
  asunto          text not null,
  descripcion     text,
  duracion_minutos integer check (duracion_minutos is null or duracion_minutos >= 0),
  fecha           timestamptz not null default now(),
  creado_por      uuid references public.perfiles(id) on delete set null,
  fecha_creacion  timestamptz not null default now()
);

create index if not exists interacciones_contacto_idx on public.interacciones (contacto_id, fecha desc);
create index if not exists interacciones_oportunidad_idx on public.interacciones (oportunidad_id, fecha desc);
create index if not exists interacciones_fecha_idx on public.interacciones (fecha desc);

-- ============================================================================
-- 8. TAREAS — la agenda del equipo
-- ============================================================================
create table if not exists public.tareas (
  id                uuid primary key default gen_random_uuid(),
  titulo            text not null,
  descripcion       text,
  tipo              public.tipo_tarea not null default 'seguimiento',
  prioridad         public.prioridad not null default 'media',
  estado            public.estado_tarea not null default 'pendiente',
  fecha_vencimiento timestamptz not null default (now() + interval '1 day'),
  completada_en     timestamptz,
  asignado_a        uuid references public.perfiles(id) on delete set null,
  contacto_id       uuid references public.contactos(id) on delete cascade,
  empresa_id        uuid references public.empresas(id) on delete cascade,
  oportunidad_id    uuid references public.oportunidades(id) on delete cascade,
  creado_por        uuid references public.perfiles(id) on delete set null,
  fecha_creacion    timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

create index if not exists tareas_asignado_estado_idx on public.tareas (asignado_a, estado, fecha_vencimiento);
create index if not exists tareas_vencimiento_idx on public.tareas (fecha_vencimiento) where estado = 'pendiente';

drop trigger if exists trg_tareas_updated on public.tareas;
create trigger trg_tareas_updated before update on public.tareas
  for each row execute function public.set_fecha_actualizacion();

-- Sella la fecha de completado automáticamente.
create or replace function public.sellar_tarea_completada()
returns trigger language plpgsql as $$
begin
  if new.estado = 'completada' and old.estado <> 'completada' then
    new.completada_en = now();
  elsif new.estado <> 'completada' then
    new.completada_en = null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sellar_tarea on public.tareas;
create trigger trg_sellar_tarea before update on public.tareas
  for each row execute function public.sellar_tarea_completada();

-- ============================================================================
-- 9. AUTOMATIZACIÓN
-- ============================================================================
create table if not exists public.plantillas_mensaje (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null unique,
  canal          public.canal_mensaje not null default 'email',
  asunto         text,
  cuerpo         text not null,
  activa         boolean not null default true,
  fecha_creacion timestamptz not null default now()
);

comment on column public.plantillas_mensaje.cuerpo is
  'Admite variables {{nombre}}, {{empresa}}, {{email}}, {{comercial}}, {{valor}}.';

insert into public.plantillas_mensaje (nombre, canal, asunto, cuerpo) values
  ('Bienvenida lead web', 'email',
   'Hemos recibido tu solicitud, {{nombre}}',
   E'Hola {{nombre}},\n\nGracias por contactar con AgusSolve. Hemos recibido tu solicitud de auditoría para {{empresa}} y un arquitecto de soluciones se pondrá en contacto contigo en menos de 24 horas.\n\nUn saludo,\nEquipo AgusSolve'),
  ('Seguimiento propuesta', 'email',
   'Seguimiento de tu propuesta · AgusSolve',
   E'Hola {{nombre}},\n\n¿Has podido revisar la propuesta que te enviamos para {{empresa}}? Quedo a tu disposición para resolver cualquier duda.\n\n{{comercial}}\nAgusSolve'),
  ('Recordatorio WhatsApp', 'whatsapp', null,
   'Hola {{nombre}}, soy {{comercial}} de AgusSolve. Te escribo para retomar la propuesta de {{empresa}}. ¿Tienes un momento esta semana?')
on conflict (nombre) do nothing;

create table if not exists public.reglas_automatizacion (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null,
  descripcion    text,
  evento         public.evento_automatizacion not null,
  estado_destino public.estado_oportunidad,
  accion         public.accion_automatizacion not null,
  plantilla_id   uuid references public.plantillas_mensaje(id) on delete set null,
  parametros     jsonb not null default '{}'::jsonb,
  activa         boolean not null default true,
  fecha_creacion timestamptz not null default now()
);

comment on column public.reglas_automatizacion.estado_destino is
  'Solo para el evento estado_cambiado: la fase que dispara la regla.';

create table if not exists public.registro_automatizaciones (
  id             uuid primary key default gen_random_uuid(),
  regla_id       uuid references public.reglas_automatizacion(id) on delete set null,
  oportunidad_id uuid references public.oportunidades(id) on delete cascade,
  resultado      text not null check (resultado in ('exito', 'error', 'omitido')),
  detalle        text,
  fecha          timestamptz not null default now()
);

create index if not exists registro_auto_fecha_idx on public.registro_automatizaciones (fecha desc);

insert into public.reglas_automatizacion (nombre, descripcion, evento, accion, plantilla_id, parametros)
select
  'Email de bienvenida al nuevo lead',
  'Cuando entra un lead por el formulario web, le envía el correo de bienvenida.',
  'lead_creado', 'enviar_email', p.id, '{}'::jsonb
from public.plantillas_mensaje p
where p.nombre = 'Bienvenida lead web'
  and not exists (
    select 1 from public.reglas_automatizacion r
    where r.nombre = 'Email de bienvenida al nuevo lead'
  );

insert into public.reglas_automatizacion (nombre, descripcion, evento, estado_destino, accion, parametros)
select
  'Tarea de llamada al contactar',
  'Al mover una oportunidad a En Contacto, crea una tarea de llamada para mañana.',
  'estado_cambiado', 'en_contacto', 'crear_tarea',
  '{"titulo": "Llamada de primer contacto", "tipo": "llamada", "dias": 1, "prioridad": "alta"}'::jsonb
where not exists (
  select 1 from public.reglas_automatizacion r
  where r.nombre = 'Tarea de llamada al contactar'
);

-- ============================================================================
-- 10. TRIGGER DE NORMALIZACIÓN DEL LEAD
-- Cuando la landing inserta una fila plana, esto crea/enlaza la empresa y el
-- contacto y deja registrada la interacción. Así el formulario público no
-- necesita conocer el modelo relacional.
-- ============================================================================
create or replace function public.normalizar_lead()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_empresa_id  uuid;
  v_contacto_id uuid;
begin
  if new.empresa_id is not null and new.contacto_id is not null then
    return new;   -- alta manual desde el CRM: ya viene enlazada
  end if;

  -- Empresa: reutiliza la existente o la crea
  select id into v_empresa_id
  from public.empresas
  where lower(trim(nombre)) = lower(trim(new.empresa))
  limit 1;

  if v_empresa_id is null then
    insert into public.empresas (nombre)
    values (trim(new.empresa))
    on conflict do nothing
    returning id into v_empresa_id;

    if v_empresa_id is null then
      select id into v_empresa_id from public.empresas
      where lower(trim(nombre)) = lower(trim(new.empresa)) limit 1;
    end if;
  end if;

  -- Contacto: idem, por email
  select id into v_contacto_id
  from public.contactos
  where lower(trim(email)) = lower(trim(new.email))
  limit 1;

  if v_contacto_id is null then
    insert into public.contactos (empresa_id, nombre, email, telefono, origen, es_principal)
    values (v_empresa_id, trim(new.nombre), lower(trim(new.email)), new.telefono, 'landing', true)
    on conflict do nothing
    returning id into v_contacto_id;

    if v_contacto_id is null then
      select id into v_contacto_id from public.contactos
      where lower(trim(email)) = lower(trim(new.email)) limit 1;
    end if;
  else
    update public.contactos
    set empresa_id = coalesce(empresa_id, v_empresa_id),
        telefono   = coalesce(telefono, new.telefono)
    where id = v_contacto_id;
  end if;

  new.empresa_id  := v_empresa_id;
  new.contacto_id := v_contacto_id;
  new.titulo      := coalesce(new.titulo, 'Auditoría cloud · ' || trim(new.empresa));

  return new;
end;
$$;

drop trigger if exists trg_normalizar_lead on public.oportunidades;
create trigger trg_normalizar_lead
  before insert on public.oportunidades
  for each row execute function public.normalizar_lead();

-- Registra la interacción de origen una vez la fila ya existe.
create or replace function public.registrar_interaccion_lead()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.interacciones
    (contacto_id, empresa_id, oportunidad_id, tipo, asunto, descripcion, fecha)
  values (
    new.contacto_id, new.empresa_id, new.id, 'formulario_web',
    'Solicitud de auditoría desde la web',
    coalesce(new.mensaje, 'Sin mensaje adicional.'),
    new.fecha_creacion
  );
  return new;
end;
$$;

drop trigger if exists trg_interaccion_lead on public.oportunidades;
create trigger trg_interaccion_lead
  after insert on public.oportunidades
  for each row execute function public.registrar_interaccion_lead();

-- Normaliza las filas que ya existían antes de esta migración ---------------
insert into public.empresas (nombre)
select distinct trim(o.empresa)
from public.oportunidades o
where o.empresa_id is null and trim(coalesce(o.empresa, '')) <> ''
on conflict do nothing;

update public.oportunidades o
set empresa_id = e.id
from public.empresas e
where o.empresa_id is null and lower(trim(o.empresa)) = lower(trim(e.nombre));

insert into public.contactos (empresa_id, nombre, email, telefono, origen, es_principal)
select distinct on (lower(trim(o.email)))
       o.empresa_id, trim(o.nombre), lower(trim(o.email)), o.telefono, 'landing', true
from public.oportunidades o
where o.contacto_id is null and trim(coalesce(o.email, '')) <> ''
order by lower(trim(o.email)), o.fecha_creacion
on conflict do nothing;

update public.oportunidades o
set contacto_id = c.id
from public.contactos c
where o.contacto_id is null and lower(trim(o.email)) = lower(trim(c.email));

update public.oportunidades
set titulo = 'Auditoría cloud · ' || trim(empresa)
where titulo is null;

-- ============================================================================
-- 11. VISTAS PARA INFORMES
-- ============================================================================
create or replace view public.vista_resumen_pipeline as
select
  o.estado,
  count(*)                        as num_oportunidades,
  coalesce(sum(o.valor_estimado), 0)  as valor_total,
  coalesce(sum(o.valor_ponderado), 0) as valor_ponderado,
  coalesce(avg(o.probabilidad), 0)    as probabilidad_media
from public.oportunidades o
group by o.estado;

create or replace view public.vista_rendimiento_comercial as
select
  p.id                              as perfil_id,
  p.nombre_completo,
  p.email,
  count(o.id)                       as oportunidades_totales,
  count(o.id) filter (where o.estado = 'cerrado_ganado')  as ganadas,
  count(o.id) filter (where o.estado = 'cerrado_perdido') as perdidas,
  coalesce(sum(o.valor_estimado) filter (where o.estado = 'cerrado_ganado'), 0) as ingresos_cerrados,
  coalesce(sum(o.valor_ponderado) filter (
    where o.estado not in ('cerrado_ganado', 'cerrado_perdido')
  ), 0)                             as prevision_pipeline,
  (select count(*) from public.tareas t
    where t.asignado_a = p.id and t.estado = 'pendiente') as tareas_pendientes
from public.perfiles p
left join public.oportunidades o on o.asignado_a = p.id
group by p.id, p.nombre_completo, p.email;

create or replace view public.vista_evolucion_mensual as
select
  date_trunc('month', o.fecha_creacion)::date as mes,
  count(*)                                    as leads_entrantes,
  count(*) filter (where o.estado = 'cerrado_ganado') as ganadas,
  coalesce(sum(o.valor_estimado) filter (where o.estado = 'cerrado_ganado'), 0) as ingresos
from public.oportunidades o
group by 1
order by 1;

-- ============================================================================
-- 12. ROW LEVEL SECURITY
-- Regla general: `anon` solo puede insertar leads desde la landing.
-- Todo lo demás exige sesión autenticada.
-- ============================================================================
alter table public.perfiles                 enable row level security;
alter table public.empresas                 enable row level security;
alter table public.contactos                enable row level security;
alter table public.servicios                enable row level security;
alter table public.oportunidad_servicios    enable row level security;
alter table public.interacciones            enable row level security;
alter table public.tareas                   enable row level security;
alter table public.plantillas_mensaje       enable row level security;
alter table public.reglas_automatizacion    enable row level security;
alter table public.registro_automatizaciones enable row level security;

-- Acceso completo para el equipo autenticado en las tablas de trabajo.
do $$
declare t text;
begin
  foreach t in array array[
    'empresas', 'contactos', 'servicios', 'oportunidad_servicios',
    'interacciones', 'tareas', 'plantillas_mensaje',
    'reglas_automatizacion', 'registro_automatizaciones'
  ] loop
    execute format('drop policy if exists "equipo_lectura" on public.%I', t);
    execute format(
      'create policy "equipo_lectura" on public.%I for select to authenticated using (true)', t);

    execute format('drop policy if exists "equipo_escritura" on public.%I', t);
    execute format(
      'create policy "equipo_escritura" on public.%I for insert to authenticated with check (true)', t);

    execute format('drop policy if exists "equipo_actualiza" on public.%I', t);
    execute format(
      'create policy "equipo_actualiza" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end$$;

-- Borrado: solo donde tiene sentido operativo.
drop policy if exists "equipo_borra" on public.tareas;
create policy "equipo_borra" on public.tareas for delete to authenticated using (true);

drop policy if exists "equipo_borra" on public.oportunidad_servicios;
create policy "equipo_borra" on public.oportunidad_servicios for delete to authenticated using (true);

drop policy if exists "equipo_borra" on public.interacciones;
create policy "equipo_borra" on public.interacciones for delete to authenticated using (true);

-- Perfiles: todos se ven, cada uno edita el suyo.
drop policy if exists "perfiles_lectura" on public.perfiles;
create policy "perfiles_lectura" on public.perfiles
  for select to authenticated using (true);

drop policy if exists "perfiles_propio" on public.perfiles;
create policy "perfiles_propio" on public.perfiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ============================================================================
-- 13. PERMISOS
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant insert on public.oportunidades to anon;
grant select, insert, update on public.oportunidades to authenticated;
grant select, insert, update, delete on
  public.empresas, public.contactos, public.servicios,
  public.oportunidad_servicios, public.interacciones, public.tareas,
  public.plantillas_mensaje, public.reglas_automatizacion,
  public.registro_automatizaciones
  to authenticated;
grant select, update on public.perfiles to authenticated;
grant select on
  public.vista_resumen_pipeline,
  public.vista_rendimiento_comercial,
  public.vista_evolucion_mensual
  to authenticated;

-- El trigger de la landing escribe en empresas/contactos/interacciones como
-- security definer, así que `anon` no necesita permisos sobre esas tablas.

-- ============================================================================
-- 14. COMPROBACIÓN FINAL
-- ============================================================================
select 'Tablas creadas' as comprobacion, count(*) as total
from information_schema.tables
where table_schema = 'public'
  and table_name in ('perfiles','empresas','contactos','servicios','oportunidades',
                     'oportunidad_servicios','interacciones','tareas',
                     'plantillas_mensaje','reglas_automatizacion','registro_automatizaciones');
