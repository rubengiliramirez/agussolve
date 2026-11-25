-- ============================================================================
-- 022 · Módulo Web: webs de los clientes hechas con plantillas
-- ----------------------------------------------------------------------------
-- Decisiones aprobadas en la fase 1 (docs/modulo-web/fase-1-plan-y-modelo.md):
--   DW1  Las webs son de las empresas cliente de AgusSolve.
--   DW4  El diseño de cada plantilla es código; plantillas_web es su catálogo.
--   DW5  Web dinámica: el CRM la sirve leyendo la base de datos...
--   DW6  ...pero solo la última versión publicada, nunca el borrador.
--   DW7  Los mensajes del formulario van a mensajes_web, no a Oportunidades.
--   DW8  Publicar, archivar y borrar: solo el administrador.
--   DW9  La suscripción de mantenimiento es opcional (solo se avisa).
--   DW10 Diez tipos de sección, sin HTML libre.
--   DW12 Bucket «web» de lectura pública con nombres aleatorios.
--   DW13 Una versión publicada no se cambia nunca.
--
-- Las reglas viven aquí, no en la pantalla:
--   · Un comercial no puede cambiar el estado de una web (trigger).
--   · Una sola página de inicio por web y rutas únicas (índices).
--   · Máximo 15 páginas por web y 30 secciones por página (triggers).
--   · Publicar es la función publicar_sitio(): guarda la instantánea.
--   · El visitante solo lee version_publicada(): nunca borradores ni mensajes.
--
-- Se ejecuta entera en el SQL Editor. Es repetible: se puede lanzar dos veces.
-- ============================================================================

begin;

-- 1. Catálogo de plantillas (DW4) -------------------------------------------
create table if not exists public.plantillas_web (
  clave           text primary key check (clave ~ '^[a-z][a-z0-9_]{1,30}$'),
  nombre          text not null check (char_length(trim(nombre)) between 2 and 60),
  descripcion     text not null check (char_length(descripcion) <= 300),
  sector          text not null check (char_length(sector) <= 120),
  miniatura       text,
  version         integer not null default 1 check (version >= 1),
  activa          boolean not null default true,
  orden           integer not null default 0,
  fecha_creacion  timestamptz not null default now()
);

insert into public.plantillas_web (clave, nombre, descripcion, sector, miniatura, orden) values
  ('profesional', 'Profesional',
   'Seria y clara, para explicar servicios y presentar al equipo.',
   'Consultorías, despachos y clínicas', '/plantillas/profesional.png', 1),
  ('comercio', 'Comercio',
   'Cercana, con horario y mapa en la portada.',
   'Panaderías, tiendas y restaurantes', '/plantillas/comercio.png', 2),
  ('portfolio', 'Portfolio',
   'Las imágenes mandan: galería de trabajos a pantalla completa.',
   'Estudios creativos y fotógrafos', '/plantillas/portfolio.png', 3)
on conflict (clave) do nothing;

-- 2. Webs ------------------------------------------------------------------------
create table if not exists public.sitios_web (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references public.empresas(id) on delete restrict,
  plantilla           text not null references public.plantillas_web(clave) on delete restrict,
  suscripcion_id      uuid references public.suscripciones(id) on delete set null,
  nombre              text not null check (char_length(trim(nombre)) between 2 and 120),
  -- La dirección es la parte de la URL: /w/<direccion>
  direccion           text not null unique
                      check (char_length(direccion) between 3 and 40
                             and direccion ~ '^[a-z0-9](-?[a-z0-9])*$'
                             and direccion not in ('api', 'admin', 'app', 'crm', 'www', 'w', 'web',
                                                   'mail', 'correo', 'login', 'agussolve')),
  estado              text not null default 'borrador'
                      check (estado in ('borrador', 'publicada', 'archivada')),
  diseno              jsonb not null default '{}'::jsonb check (jsonb_typeof(diseno) = 'object'),
  seo                 jsonb not null default '{}'::jsonb check (jsonb_typeof(seo) = 'object'),
  version_publicada   integer,
  fecha_publicacion   timestamptz,
  fecha_edicion       timestamptz not null default now(),
  creado_por          uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha_creacion      timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now(),
  -- Publicada siempre tiene una versión visible
  check (estado <> 'publicada' or version_publicada is not null)
);
create index if not exists sitios_web_empresa_idx on public.sitios_web (empresa_id);
create index if not exists sitios_web_suscripcion_idx on public.sitios_web (suscripcion_id) where suscripcion_id is not null;

drop trigger if exists trg_sitios_web_fecha on public.sitios_web;
create trigger trg_sitios_web_fecha before update on public.sitios_web
  for each row execute function public.set_fecha_actualizacion();

-- El estado y la versión visible solo los cambia el administrador (DW8).
-- publicar_sitio() y archivar_sitio() ya lo comprueban; esto cierra la puerta
-- a un UPDATE directo desde la API.
create or replace function public.proteger_estado_sitio()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'borrador' or new.version_publicada is not null or new.fecha_publicacion is not null then
      raise exception 'Una web nueva empieza siempre como borrador.' using errcode = 'P0001';
    end if;
  elsif (new.estado, new.version_publicada, new.fecha_publicacion)
        is distinct from (old.estado, old.version_publicada, old.fecha_publicacion)
        and not public.es_admin() then
    raise exception 'Solo un administrador puede publicar o archivar una web.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_proteger_estado_sitio on public.sitios_web;
create trigger trg_proteger_estado_sitio before insert or update on public.sitios_web
  for each row execute function public.proteger_estado_sitio();

-- 3. Páginas -------------------------------------------------------------------
create table if not exists public.paginas_web (
  id               uuid primary key default gen_random_uuid(),
  sitio_id         uuid not null references public.sitios_web(id) on delete cascade,
  titulo           text not null check (char_length(trim(titulo)) between 1 and 80),
  -- '' es la página de inicio; las demás, un slug (servicios, sobre-mi…)
  ruta             text not null check (ruta = '' or (char_length(ruta) <= 40 and ruta ~ '^[a-z0-9](-?[a-z0-9])*$')),
  es_inicio        boolean not null default false,
  en_menu          boolean not null default true,
  orden            integer not null default 0,
  tipo             text not null default 'normal' check (tipo in ('normal', 'aviso_legal', 'privacidad')),
  seo_titulo       text check (seo_titulo is null or char_length(seo_titulo) <= 70),
  seo_descripcion  text check (seo_descripcion is null or char_length(seo_descripcion) <= 160),
  fecha_creacion   timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now(),
  check (es_inicio = (ruta = '')),
  check (not es_inicio or tipo = 'normal'),
  unique (sitio_id, ruta)
);
-- Una sola página de inicio por web
create unique index if not exists paginas_web_un_inicio on public.paginas_web (sitio_id) where es_inicio;
create index if not exists paginas_web_sitio_idx on public.paginas_web (sitio_id, orden);

drop trigger if exists trg_paginas_web_fecha on public.paginas_web;
create trigger trg_paginas_web_fecha before update on public.paginas_web
  for each row execute function public.set_fecha_actualizacion();

-- 4. Secciones (DW10) -------------------------------------------------------------
create table if not exists public.secciones_web (
  id               uuid primary key default gen_random_uuid(),
  pagina_id        uuid not null references public.paginas_web(id) on delete cascade,
  tipo             text not null check (tipo in ('portada', 'texto', 'servicios', 'galeria', 'equipo',
                                                 'opiniones', 'precios', 'preguntas', 'contacto', 'mapa')),
  orden            integer not null default 0,
  visible          boolean not null default true,
  -- El contenido lo valida zod en la API según el tipo (lib/web/secciones.ts).
  -- La base de datos solo comprueba que sea un objeto y su tamaño.
  contenido        jsonb not null default '{}'::jsonb
                   check (jsonb_typeof(contenido) = 'object' and pg_column_size(contenido) <= 32768),
  fecha_creacion   timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);
create index if not exists secciones_web_pagina_idx on public.secciones_web (pagina_id, orden);

drop trigger if exists trg_secciones_web_fecha on public.secciones_web;
create trigger trg_secciones_web_fecha before update on public.secciones_web
  for each row execute function public.set_fecha_actualizacion();

-- Límites: 15 páginas por web y 30 secciones por página
create or replace function public.limitar_contenido_web()
returns trigger language plpgsql as $$
begin
  if tg_table_name = 'paginas_web' then
    if (select count(*) from public.paginas_web where sitio_id = new.sitio_id) >= 15 then
      raise exception 'Una web puede tener como máximo 15 páginas.' using errcode = 'P0001';
    end if;
  else
    if (select count(*) from public.secciones_web where pagina_id = new.pagina_id) >= 30 then
      raise exception 'Una página puede tener como máximo 30 secciones.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_limitar_paginas_web on public.paginas_web;
create trigger trg_limitar_paginas_web before insert on public.paginas_web
  for each row execute function public.limitar_contenido_web();
drop trigger if exists trg_limitar_secciones_web on public.secciones_web;
create trigger trg_limitar_secciones_web before insert on public.secciones_web
  for each row execute function public.limitar_contenido_web();

-- «Hay cambios sin publicar»: tocar una página o una sección marca la web
create or replace function public.marcar_edicion_web()
returns trigger language plpgsql as $$
declare v_sitio uuid;
begin
  if tg_table_name = 'paginas_web' then
    v_sitio := coalesce(new.sitio_id, old.sitio_id);
  else
    select p.sitio_id into v_sitio from public.paginas_web p
     where p.id = coalesce(new.pagina_id, old.pagina_id);
  end if;
  update public.sitios_web set fecha_edicion = now() where id = v_sitio;
  return null;
end $$;
drop trigger if exists trg_edicion_paginas_web on public.paginas_web;
create trigger trg_edicion_paginas_web after insert or update or delete on public.paginas_web
  for each row execute function public.marcar_edicion_web();
drop trigger if exists trg_edicion_secciones_web on public.secciones_web;
create trigger trg_edicion_secciones_web after insert or update or delete on public.secciones_web
  for each row execute function public.marcar_edicion_web();

-- 5. Imágenes (DW12) ------------------------------------------------------------------
create table if not exists public.recursos_web (
  id                 uuid primary key default gen_random_uuid(),
  sitio_id           uuid not null references public.sitios_web(id) on delete cascade,
  ruta               text not null unique,             -- <sitio_id>/<uuid>.webp en el bucket «web»
  nombre_original    text not null check (char_length(nombre_original) <= 200),
  tipo_mime          text not null check (tipo_mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes              integer not null check (bytes between 1 and 2097152),
  ancho              integer check (ancho is null or ancho between 1 and 4000),
  alto               integer check (alto is null or alto between 1 and 4000),
  texto_alternativo  text check (texto_alternativo is null or char_length(texto_alternativo) <= 200),
  fecha_creacion     timestamptz not null default now(),
  check (ruta like sitio_id::text || '/%')
);
create index if not exists recursos_web_sitio_idx on public.recursos_web (sitio_id);

-- 6. Versiones publicadas (DW13) ---------------------------------------------------------
create table if not exists public.versiones_web (
  id                 uuid primary key default gen_random_uuid(),
  sitio_id           uuid not null references public.sitios_web(id) on delete cascade,
  numero             integer not null check (numero >= 1),
  instantanea        jsonb not null check (jsonb_typeof(instantanea) = 'object'),
  plantilla_version  integer not null,
  nota               text check (nota is null or char_length(nota) <= 300),
  publicado_por      uuid references public.perfiles(id) on delete set null,
  fecha              timestamptz not null default now(),
  unique (sitio_id, numero)
);

-- 7. Mensajes del formulario de contacto (DW7) ------------------------------------------
create table if not exists public.mensajes_web (
  id                 uuid primary key default gen_random_uuid(),
  sitio_id           uuid not null references public.sitios_web(id) on delete cascade,
  nombre             text not null check (char_length(trim(nombre)) between 2 and 120),
  email              text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono           text check (telefono is null or char_length(telefono) <= 30),
  mensaje            text not null check (char_length(trim(mensaje)) between 2 and 2000),
  acepta_privacidad  boolean not null check (acepta_privacidad),
  leido              boolean not null default false,
  ip_hash            text,                               -- para el límite de envíos; nunca la IP en claro
  fecha              timestamptz not null default now()
);
create index if not exists mensajes_web_sitio_idx on public.mensajes_web (sitio_id, fecha desc);
create index if not exists mensajes_web_no_leidos_idx on public.mensajes_web (sitio_id) where not leido;

-- 8. Publicar y archivar -------------------------------------------------------------
-- Instantánea: todo lo que necesita la web pública, congelado en un JSON.
-- Las secciones ocultas no se guardan. Los datos legales de la empresa se
-- copian aquí (DW14): completarlos después pide volver a publicar.
create or replace function privado.instantanea_sitio(p_sitio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sitio', jsonb_build_object(
      'id', s.id, 'nombre', s.nombre, 'direccion', s.direccion, 'plantilla', s.plantilla,
      'diseno', s.diseno, 'seo', s.seo),
    'empresa', jsonb_build_object(
      'nombre', e.nombre, 'cif', e.cif, 'direccion', e.direccion, 'codigo_postal', e.codigo_postal,
      'ciudad', e.ciudad, 'provincia', e.provincia, 'telefono', e.telefono,
      'email', e.email_facturacion),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'titulo', p.titulo, 'ruta', p.ruta, 'es_inicio', p.es_inicio,
               'en_menu', p.en_menu, 'tipo', p.tipo,
               'seo_titulo', p.seo_titulo, 'seo_descripcion', p.seo_descripcion,
               'secciones', coalesce((
                 select jsonb_agg(jsonb_build_object('id', sc.id, 'tipo', sc.tipo, 'contenido', sc.contenido)
                                  order by sc.orden, sc.fecha_creacion)
                   from public.secciones_web sc
                  where sc.pagina_id = p.id and sc.visible), '[]'::jsonb))
             order by p.orden, p.fecha_creacion)
        from public.paginas_web p where p.sitio_id = s.id), '[]'::jsonb))
  from public.sitios_web s
  join public.empresas e on e.id = s.empresa_id
  where s.id = p_sitio;
$$;
revoke all on function privado.instantanea_sitio(uuid) from public, anon, authenticated;

create or replace function public.publicar_sitio(p_sitio uuid, p_nota text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_numero integer;
  v_version_plantilla integer;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede publicar una web.' using errcode = '42501';
  end if;

  -- Bloquea la web para que dos publicaciones a la vez no saquen el mismo número
  perform 1 from public.sitios_web where id = p_sitio for update;
  if not found then
    raise exception 'La web no existe.' using errcode = 'P0002';
  end if;

  if not exists (select 1 from public.paginas_web where sitio_id = p_sitio and es_inicio) then
    raise exception 'La web necesita una página de inicio para publicarse.' using errcode = 'P0001';
  end if;

  select pw.version into v_version_plantilla
    from public.sitios_web s join public.plantillas_web pw on pw.clave = s.plantilla
   where s.id = p_sitio;

  select coalesce(max(numero), 0) + 1 into v_numero from public.versiones_web where sitio_id = p_sitio;

  insert into public.versiones_web (sitio_id, numero, instantanea, plantilla_version, nota, publicado_por)
  values (p_sitio, v_numero, privado.instantanea_sitio(p_sitio), v_version_plantilla,
          nullif(trim(p_nota), ''), auth.uid());

  update public.sitios_web
     set estado = 'publicada', version_publicada = v_numero, fecha_publicacion = now()
   where id = p_sitio;

  return v_numero;
end $$;

create or replace function public.archivar_sitio(p_sitio uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede archivar una web.' using errcode = '42501';
  end if;
  update public.sitios_web set estado = 'archivada' where id = p_sitio;
  if not found then
    raise exception 'La web no existe.' using errcode = 'P0002';
  end if;
end $$;

revoke all on function public.publicar_sitio(uuid, text) from public, anon;
revoke all on function public.archivar_sitio(uuid) from public, anon;
grant execute on function public.publicar_sitio(uuid, text) to authenticated;
grant execute on function public.archivar_sitio(uuid) to authenticated;

-- 9. Lo que lee el visitante (DW6) --------------------------------------------------
-- Solo webs publicadas, y solo su versión visible. Nada de borradores ni mensajes.
create or replace function public.version_publicada(p_direccion text)
returns jsonb language sql stable security definer set search_path = public as $$
  select v.instantanea || jsonb_build_object('version', v.numero, 'plantilla_version', v.plantilla_version)
    from public.sitios_web s
    join public.versiones_web v on v.sitio_id = s.id and v.numero = s.version_publicada
   where s.direccion = lower(p_direccion) and s.estado = 'publicada';
$$;
revoke all on function public.version_publicada(text) from public;
grant execute on function public.version_publicada(text) to anon, authenticated;

-- 10. Recibir un mensaje del formulario (DW7) ----------------------------------------
-- La llama /api/web/contacto. Límites: 5 envíos por hora desde la misma IP
-- (cifrada) y 50 al día por web, por si alguien llama a la función directamente.
create or replace function public.recibir_mensaje_web(
  p_direccion text, p_nombre text, p_email text, p_telefono text,
  p_mensaje text, p_acepta boolean, p_ip_hash text
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_sitio uuid;
begin
  select s.id into v_sitio
    from public.sitios_web s
    join public.versiones_web v on v.sitio_id = s.id and v.numero = s.version_publicada
   where s.direccion = lower(p_direccion) and s.estado = 'publicada'
     -- Solo si la versión publicada tiene una sección de contacto con formulario
     and exists (
       select 1 from jsonb_array_elements(v.instantanea -> 'paginas') pg,
                     jsonb_array_elements(pg -> 'secciones') sc
        where sc ->> 'tipo' = 'contacto' and sc -> 'contenido' ->> 'formulario' = 'true'
     );
  if v_sitio is null then
    raise exception 'Esta web no admite mensajes.' using errcode = 'P0002';
  end if;
  if not coalesce(p_acepta, false) then
    raise exception 'Hay que aceptar la política de privacidad para enviar el mensaje.' using errcode = 'P0001';
  end if;

  if p_ip_hash is not null and (
       select count(*) from public.mensajes_web
        where sitio_id = v_sitio and ip_hash = p_ip_hash and fecha > now() - interval '1 hour') >= 5 then
    raise exception 'limite_por_ip' using errcode = 'P0001';
  end if;
  if (select count(*) from public.mensajes_web
       where sitio_id = v_sitio and fecha > now() - interval '1 day') >= 50 then
    raise exception 'limite_global' using errcode = 'P0001';
  end if;

  insert into public.mensajes_web (sitio_id, nombre, email, telefono, mensaje, acepta_privacidad, ip_hash)
  values (v_sitio, trim(p_nombre), lower(trim(p_email)), nullif(trim(p_telefono), ''),
          trim(p_mensaje), coalesce(p_acepta, false), p_ip_hash);
end $$;
revoke all on function public.recibir_mensaje_web(text, text, text, text, text, boolean, text) from public;
grant execute on function public.recibir_mensaje_web(text, text, text, text, text, boolean, text) to anon, authenticated;

-- 11. Producto de mantenimiento web (DW9) ----------------------------------------------
-- Sin precio: lo pones tú en Ventas › Productos.
insert into public.servicios (nombre, descripcion, precio_base, codigo, tipo, unidad, periodicidad)
values ('Web: mantenimiento y alojamiento',
        'Alojamiento, copias y cambios menores de la web del cliente.',
        0, 'SUS-WEB', 'suscripcion', 'mes', 'mensual')
on conflict (nombre) do nothing;

-- 12. Imágenes en el bucket «web» (DW12) -------------------------------------------------
-- Lectura pública por URL (son imágenes que van a internet). Los nombres son
-- aleatorios. Subir, cambiar y borrar: admin y comercial.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('web', 'web', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "web_storage_listar" on storage.objects;
create policy "web_storage_listar" on storage.objects for select to authenticated
  using (bucket_id = 'web' and (select public.tiene_rol('admin', 'comercial', 'administracion')));
drop policy if exists "web_storage_subir" on storage.objects;
create policy "web_storage_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'web' and (select public.tiene_rol('admin', 'comercial')));
drop policy if exists "web_storage_cambiar" on storage.objects;
create policy "web_storage_cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'web' and (select public.tiene_rol('admin', 'comercial')))
  with check (bucket_id = 'web' and (select public.tiene_rol('admin', 'comercial')));
drop policy if exists "web_storage_borrar" on storage.objects;
create policy "web_storage_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'web' and (select public.tiene_rol('admin', 'comercial')));

-- 13. Permisos (matriz DW8) -------------------------------------------------------------
--    tabla             leen                                  crean               cambian             borran
select privado.politicas_por_rol('plantillas_web', '{admin,comercial,administracion}', '{admin}',           '{admin}',           '{}');
select privado.politicas_por_rol('sitios_web',     '{admin,comercial,administracion}', '{admin,comercial}', '{admin,comercial}', '{admin}');
select privado.politicas_por_rol('paginas_web',    '{admin,comercial,administracion}', '{admin,comercial}', '{admin,comercial}', '{admin,comercial}');
select privado.politicas_por_rol('secciones_web',  '{admin,comercial,administracion}', '{admin,comercial}', '{admin,comercial}', '{admin,comercial}');
select privado.politicas_por_rol('recursos_web',   '{admin,comercial,administracion}', '{admin,comercial}', '{admin,comercial}', '{admin,comercial}');
-- Las versiones solo las crea publicar_sitio(); nadie las cambia ni las borra
select privado.politicas_por_rol('versiones_web',  '{admin,comercial,administracion}', '{}',                '{}',                '{}');
-- Los mensajes solo entran por recibir_mensaje_web(); se marcan como leídos
select privado.politicas_por_rol('mensajes_web',   '{admin,comercial}',                '{}',                '{admin,comercial}', '{admin}');

-- Las funciones de trigger no se llaman desde la API
revoke all on function public.proteger_estado_sitio() from public, anon, authenticated;
revoke all on function public.limitar_contenido_web() from public, anon, authenticated;
revoke all on function public.marcar_edicion_web() from public, anon, authenticated;
alter function public.proteger_estado_sitio() set search_path = public;
alter function public.limitar_contenido_web() set search_path = public;
alter function public.marcar_edicion_web() set search_path = public;

commit;

-- Comprobación -----------------------------------------------------------------------
select 'plantillas_web' as que, count(*)::text as valor from public.plantillas_web
union all select 'tablas con RLS', count(*)::text from pg_tables
 where schemaname = 'public' and rowsecurity
   and tablename in ('plantillas_web', 'sitios_web', 'paginas_web', 'secciones_web',
                     'recursos_web', 'versiones_web', 'mensajes_web')          -- 7
union all select 'producto SUS-WEB', count(*)::text from public.servicios where codigo = 'SUS-WEB'  -- 1
union all select 'bucket web público', (select public::text from storage.buckets where id = 'web'); -- true
