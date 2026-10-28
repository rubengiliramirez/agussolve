-- ============================================================================
-- 015 · Ventas: impuestos, productos, presupuestos, aceptaciones y pedidos
-- ----------------------------------------------------------------------------
-- Decisiones aprobadas en la fase 1:
--   DV1  El catálogo es la tabla «servicios» ampliada (en pantalla: Productos).
--   DV4  Un pedido siempre nace de un presupuesto aceptado (1 a 1).
--   DV5  Al aceptarse, su oportunidad pasa a «Cerrado / Ganado».
--   DV9  La firma de la aceptación pública se guarda como SVG en la tabla.
--   DV15 Números P2026-00042 y PV2026-00017 (secuencias: aquí un hueco no
--        tiene consecuencias legales; en facturas sí, ver 016).
-- De las capturas de Odoo: líneas de tipo sección y nota, condiciones de pago
-- (días) y fecha de entrega prevista.
--
-- Las reglas viven aquí, no en la pantalla:
--   · Los totales los calcula la base de datos a partir de las líneas.
--   · Un presupuesto solo se edita en borrador.
--   · Aceptar solo es posible con aceptar_presupuesto() (enlace público) o
--     aceptar_presupuesto_interno() (desde el CRM). Las dos crean el pedido.
--   · «Caducado» no se guarda: es «enviado» con la validez pasada (vista).
-- ============================================================================

create schema if not exists privado;

-- Fecha de hoy en Madrid (Vercel y Supabase trabajan en UTC)
create or replace function privado.hoy()
returns date language sql stable as $$
  select (now() at time zone 'Europe/Madrid')::date;
$$;

-- 1. Tipos de impuesto ----------------------------------------------------------
create table if not exists public.tipos_impuesto (
  id              uuid primary key default gen_random_uuid(),
  nombre          text not null unique check (char_length(trim(nombre)) between 2 and 60),
  porcentaje      numeric(5,2) not null check (porcentaje between 0 and 100),
  exento          boolean not null default false,
  causa_exencion  text,
  por_defecto     boolean not null default false,
  activo          boolean not null default true,
  fecha_creacion  timestamptz not null default now(),
  constraint tipos_impuesto_exento_causa check (not exento or (porcentaje = 0 and causa_exencion is not null))
);
create unique index if not exists tipos_impuesto_un_defecto on public.tipos_impuesto (por_defecto) where por_defecto;

insert into public.tipos_impuesto (nombre, porcentaje, exento, causa_exencion, por_defecto) values
  ('IVA 21 %', 21, false, null, true),
  ('IVA 10 %', 10, false, null, false),
  ('IVA 4 %',   4, false, null, false),
  ('Exento',    0, true, 'Operación exenta de IVA (indica el artículo de la Ley 37/1992 que corresponda).', false)
on conflict (nombre) do nothing;

-- 2. Catálogo: «servicios» ampliada (DV1) -------------------------------------
alter table public.servicios
  add column if not exists codigo           text,
  add column if not exists tipo             text not null default 'servicio',
  add column if not exists unidad           text not null default 'unidad',
  add column if not exists tipo_impuesto_id uuid references public.tipos_impuesto(id),
  add column if not exists periodicidad     text;

do $$ begin
  alter table public.servicios add constraint servicios_tipo_check
    check (tipo in ('servicio', 'producto', 'suscripcion'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.servicios add constraint servicios_periodicidad_check
    check ((tipo = 'suscripcion') = (periodicidad is not null)
           and (periodicidad is null or periodicidad in ('mensual', 'trimestral', 'anual')));
exception when duplicate_object then null; end $$;
create unique index if not exists servicios_codigo_idx on public.servicios (upper(codigo)) where codigo is not null;

update public.servicios
   set tipo_impuesto_id = (select id from public.tipos_impuesto where por_defecto)
 where tipo_impuesto_id is null;
alter table public.servicios alter column tipo_impuesto_id set not null;

-- Un producto nuevo sin impuesto indicado lleva el tipo por defecto (IVA 21 %)
create or replace function public.preparar_servicio()
returns trigger language plpgsql as $$
begin
  if new.tipo_impuesto_id is null then
    select id into new.tipo_impuesto_id from public.tipos_impuesto where por_defecto;
  end if;
  return new;
end $$;
drop trigger if exists trg_preparar_servicio on public.servicios;
create trigger trg_preparar_servicio before insert or update on public.servicios
  for each row execute function public.preparar_servicio();

-- Códigos para los servicios que ya existían (SRV-001, SRV-002…)
with sin_codigo as (
  select id, row_number() over (order by fecha_creacion, nombre) as n
    from public.servicios where codigo is null
)
update public.servicios s
   set codigo = 'SRV-' || lpad((n + coalesce((select count(*) from public.servicios where codigo is not null), 0))::text, 3, '0')
  from sin_codigo where s.id = sin_codigo.id;

-- Suscripción de ejemplo en el catálogo
insert into public.servicios (nombre, descripcion, precio_base, codigo, tipo, unidad, periodicidad, tipo_impuesto_id)
select 'Mantenimiento mensual', 'Cuota de mantenimiento y soporte de la plataforma.', 450, 'SUS-001',
       'suscripcion', 'mes', 'mensual', (select id from public.tipos_impuesto where por_defecto)
on conflict (nombre) do nothing;

-- 3. Empresas: datos de facturación -------------------------------------------
alter table public.empresas
  add column if not exists codigo_postal       text,
  add column if not exists provincia           text,
  add column if not exists email_facturacion   text,
  add column if not exists dias_pago           integer not null default 30,
  add column if not exists forma_pago_habitual text not null default 'transferencia';

do $$ begin
  alter table public.empresas add constraint empresas_dias_pago_check check (dias_pago between 0 and 365);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.empresas add constraint empresas_forma_pago_check
    check (forma_pago_habitual in ('transferencia', 'efectivo', 'tarjeta', 'domiciliacion'));
exception when duplicate_object then null; end $$;

-- 4. Presupuestos ----------------------------------------------------------------
create sequence if not exists public.presupuestos_numero_seq;

create table if not exists public.presupuestos (
  id                      uuid primary key default gen_random_uuid(),
  numero                  text unique,
  empresa_id              uuid not null references public.empresas(id) on delete restrict,
  contacto_id             uuid references public.contactos(id) on delete set null,
  oportunidad_id          uuid references public.oportunidades(id) on delete set null,
  comercial_id            uuid references public.perfiles(id) on delete set null default auth.uid(),
  estado                  text not null default 'borrador'
                          check (estado in ('borrador', 'enviado', 'aceptado', 'rechazado', 'cancelado')),
  fecha_emision           date not null default privado.hoy(),
  valido_hasta            date not null default (privado.hoy() + 30),
  dias_pago               integer not null check (dias_pago between 0 and 365),  -- si no se indica, los del cliente
  fecha_entrega_prevista  date,
  condiciones             text check (condiciones is null or char_length(condiciones) <= 4000),
  notas_internas          text check (notas_internas is null or char_length(notas_internas) <= 4000),
  base_imponible          numeric(12,2) not null default 0,
  cuota_impuestos         numeric(12,2) not null default 0,
  total                   numeric(12,2) not null default 0,
  token_publico           uuid not null unique default gen_random_uuid(),
  motivo_rechazo          text check (motivo_rechazo is null or char_length(motivo_rechazo) <= 1000),
  enviado_en              timestamptz,
  fecha_creacion          timestamptz not null default now(),
  fecha_actualizacion     timestamptz not null default now(),
  constraint presupuestos_validez check (valido_hasta >= fecha_emision)
);
create index if not exists presupuestos_empresa_idx on public.presupuestos (empresa_id);
create index if not exists presupuestos_oportunidad_idx on public.presupuestos (oportunidad_id);
create index if not exists presupuestos_estado_idx on public.presupuestos (estado, fecha_emision desc);

create table if not exists public.presupuesto_lineas (
  id                   uuid primary key default gen_random_uuid(),
  presupuesto_id       uuid not null references public.presupuestos(id) on delete cascade,
  orden                integer not null default 0,
  tipo_linea           text not null default 'producto' check (tipo_linea in ('producto', 'seccion', 'nota')),
  producto_id          uuid references public.servicios(id) on delete set null,
  descripcion          text not null check (char_length(trim(descripcion)) between 1 and 2000),
  cantidad             numeric(12,3) not null default 1,
  precio_unitario      numeric(12,2) not null default 0,
  descuento_pct        numeric(5,2) not null default 0 check (descuento_pct between 0 and 100),
  tipo_impuesto_id     uuid references public.tipos_impuesto(id),
  porcentaje_impuesto  numeric(5,2) not null default 0,
  base                 numeric(12,2) generated always as
                         (round(cantidad * precio_unitario * (1 - descuento_pct / 100), 2)) stored,
  cuota                numeric(12,2) generated always as
                         (round(round(cantidad * precio_unitario * (1 - descuento_pct / 100), 2) * porcentaje_impuesto / 100, 2)) stored,
  fecha_creacion       timestamptz not null default now(),
  -- Las secciones y notas solo llevan texto
  constraint presupuesto_lineas_tipo check (
    (tipo_linea = 'producto' and tipo_impuesto_id is not null and cantidad > 0 and precio_unitario >= 0)
    or (tipo_linea <> 'producto' and cantidad = 0 and precio_unitario = 0)
  )
);
create index if not exists presupuesto_lineas_presupuesto_idx on public.presupuesto_lineas (presupuesto_id, orden);

-- 5. Aceptaciones y pedidos -------------------------------------------------------
create table if not exists public.aceptaciones (
  id                uuid primary key default gen_random_uuid(),
  presupuesto_id    uuid not null unique references public.presupuestos(id) on delete restrict,
  canal             text not null check (canal in ('enlace', 'interna')),
  firmante_nombre   text not null check (char_length(trim(firmante_nombre)) between 2 and 120),
  firmante_nif      text check (firmante_nif is null or char_length(firmante_nif) <= 20),
  firma_svg         text check (firma_svg is null or (char_length(firma_svg) <= 100000 and firma_svg like '<svg%')),
  huella_documento  text not null,
  ip                text,
  user_agent        text check (user_agent is null or char_length(user_agent) <= 500),
  registrada_por    uuid references public.perfiles(id) on delete set null,
  aceptado_en       timestamptz not null default now(),
  constraint aceptaciones_firma_enlace check (canal = 'interna' or firma_svg is not null)
);

create sequence if not exists public.pedidos_numero_seq;

create table if not exists public.pedidos_venta (
  id                      uuid primary key default gen_random_uuid(),
  numero                  text not null unique,
  presupuesto_id          uuid not null unique references public.presupuestos(id) on delete restrict,
  empresa_id              uuid not null references public.empresas(id) on delete restrict,
  comercial_id            uuid references public.perfiles(id) on delete set null,
  estado                  text not null default 'confirmado'
                          check (estado in ('confirmado', 'en_curso', 'completado', 'cancelado')),
  fecha                   date not null default privado.hoy(),
  fecha_entrega_prevista  date,
  base_imponible          numeric(12,2) not null,
  cuota_impuestos         numeric(12,2) not null,
  total                   numeric(12,2) not null,
  importe_facturado       numeric(12,2) not null default 0,
  notas                   text check (notas is null or char_length(notas) <= 4000),
  fecha_creacion          timestamptz not null default now(),
  fecha_actualizacion     timestamptz not null default now()
);
create index if not exists pedidos_empresa_idx on public.pedidos_venta (empresa_id);

-- 6. Actividades: tareas e interacciones ligadas a ventas (DV2) ------------------
alter table public.tareas
  add column if not exists presupuesto_id   uuid references public.presupuestos(id) on delete set null,
  add column if not exists duracion_minutos integer check (duracion_minutos is null or duracion_minutos between 5 and 1440);
alter table public.interacciones
  add column if not exists presupuesto_id   uuid references public.presupuestos(id) on delete set null;
create index if not exists tareas_presupuesto_idx on public.tareas (presupuesto_id);
create index if not exists interacciones_presupuesto_idx on public.interacciones (presupuesto_id);

-- 7. Reglas ------------------------------------------------------------------------

-- 7.1 Numeración y datos que se copian al crear
create or replace function public.preparar_presupuesto()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.numero := 'P' || to_char(new.fecha_emision, 'YYYY') || '-'
                  || lpad(nextval('public.presupuestos_numero_seq')::text, 5, '0');
    new.estado := 'borrador';
    new.base_imponible := 0; new.cuota_impuestos := 0; new.total := 0;
    new.enviado_en := null;
    new.token_publico := gen_random_uuid();
    -- Condiciones de pago del cliente, si no se indicaron
    if new.dias_pago is null then
      select dias_pago into new.dias_pago from public.empresas where id = new.empresa_id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_preparar_presupuesto on public.presupuestos;
create trigger trg_preparar_presupuesto before insert on public.presupuestos
  for each row execute function public.preparar_presupuesto();

drop trigger if exists trg_presupuestos_updated on public.presupuestos;
create trigger trg_presupuestos_updated before update on public.presupuestos
  for each row execute function public.set_fecha_actualizacion();
drop trigger if exists trg_pedidos_updated on public.pedidos_venta;
create trigger trg_pedidos_updated before update on public.pedidos_venta
  for each row execute function public.set_fecha_actualizacion();

-- 7.2 Qué cambios admite un presupuesto
create or replace function public.proteger_presupuesto()
returns trigger language plpgsql as $$
declare
  v_desde_bd boolean := current_setting('agussolve.presupuesto_interno', true) = 'si';
  n public.presupuestos;
begin
  if tg_op = 'DELETE' then
    if old.estado <> 'borrador' then
      raise exception 'Solo se puede borrar un presupuesto en borrador. Cancélalo.' using errcode = '42501';
    end if;
    return old;
  end if;

  -- Lo que cambian las funciones de la BD (totales, aceptación) pasa siempre
  if v_desde_bd then return new; end if;

  if new.numero is distinct from old.numero or new.token_publico is distinct from old.token_publico then
    raise exception 'El número y el enlace del presupuesto los pone la base de datos.' using errcode = '42501';
  end if;
  if new.base_imponible is distinct from old.base_imponible
     or new.cuota_impuestos is distinct from old.cuota_impuestos
     or new.total is distinct from old.total then
    raise exception 'Los totales se calculan a partir de las líneas.' using errcode = '42501';
  end if;
  if new.estado = 'aceptado' and old.estado <> 'aceptado' then
    raise exception 'Para aceptar un presupuesto usa «Marcar como aceptado» o el enlace del cliente.' using errcode = '42501';
  end if;

  if old.estado in ('aceptado', 'rechazado', 'cancelado') then
    raise exception 'Un presupuesto % ya no se puede modificar.', old.estado using errcode = '42501';
  end if;

  if old.estado = 'enviado' then
    -- Enviado: solo cambia de estado (o se corrige la nota interna)
    n := new;
    n.estado := old.estado; n.motivo_rechazo := old.motivo_rechazo;
    n.notas_internas := old.notas_internas; n.fecha_actualizacion := old.fecha_actualizacion;
    if n is distinct from old then
      raise exception 'Un presupuesto enviado no se edita. Vuelve a ponerlo en borrador.' using errcode = '42501';
    end if;
    if new.estado = 'borrador' then
      -- El enlace que tenía el cliente deja de valer
      new.token_publico := gen_random_uuid();
      new.enviado_en := null;
    elsif new.estado = 'rechazado' and new.motivo_rechazo is null then
      raise exception 'Indica el motivo del rechazo.';
    end if;
    return new;
  end if;

  -- Borrador → enviado
  if new.estado = 'enviado' and old.estado = 'borrador' then
    if not exists (select 1 from public.presupuesto_lineas where presupuesto_id = new.id and tipo_linea = 'producto') then
      raise exception 'Añade al menos una línea con producto antes de enviarlo.';
    end if;
    if new.valido_hasta < privado.hoy() then
      raise exception 'La fecha de validez ya ha pasado.';
    end if;
    new.enviado_en := now();
  elsif new.estado = 'rechazado' then
    raise exception 'Solo se puede rechazar un presupuesto enviado.';
  end if;
  return new;
end $$;

drop trigger if exists trg_proteger_presupuesto on public.presupuestos;
create trigger trg_proteger_presupuesto before update or delete on public.presupuestos
  for each row execute function public.proteger_presupuesto();

-- 7.3 Líneas: solo en borrador; copian el % de impuesto
create or replace function public.preparar_linea_presupuesto()
returns trigger language plpgsql as $$
declare v_estado text;
begin
  select estado into v_estado from public.presupuestos
   where id = coalesce(new.presupuesto_id, old.presupuesto_id);
  -- (si no hay cabecera es que se está borrando el presupuesto entero)
  if found and v_estado <> 'borrador' and current_setting('agussolve.presupuesto_interno', true) is distinct from 'si' then
    raise exception 'Las líneas solo se pueden cambiar con el presupuesto en borrador.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  if new.tipo_linea = 'producto' then
    if new.tipo_impuesto_id is null and new.producto_id is not null then
      select tipo_impuesto_id into new.tipo_impuesto_id from public.servicios where id = new.producto_id;
    end if;
    select porcentaje into new.porcentaje_impuesto from public.tipos_impuesto where id = new.tipo_impuesto_id;
  else
    new.tipo_impuesto_id := null; new.porcentaje_impuesto := 0;
    new.cantidad := 0; new.precio_unitario := 0; new.descuento_pct := 0;
  end if;
  return new;
end $$;

drop trigger if exists trg_preparar_linea_presupuesto on public.presupuesto_lineas;
create trigger trg_preparar_linea_presupuesto before insert or update or delete on public.presupuesto_lineas
  for each row execute function public.preparar_linea_presupuesto();

-- 7.4 Totales de la cabecera
create or replace function public.recalcular_presupuesto()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid := coalesce(new.presupuesto_id, old.presupuesto_id);
begin
  perform set_config('agussolve.presupuesto_interno', 'si', true);
  update public.presupuestos p
     set base_imponible  = coalesce(t.base, 0),
         cuota_impuestos = coalesce(t.cuota, 0),
         total           = coalesce(t.base, 0) + coalesce(t.cuota, 0)
    from (select sum(base) as base, sum(cuota) as cuota
            from public.presupuesto_lineas where presupuesto_id = v_id) t
   where p.id = v_id;
  perform set_config('agussolve.presupuesto_interno', '', true);
  return null;
end $$;

drop trigger if exists trg_recalcular_presupuesto on public.presupuesto_lineas;
create trigger trg_recalcular_presupuesto after insert or update or delete on public.presupuesto_lineas
  for each row execute function public.recalcular_presupuesto();

-- 7.5 Pedidos: lo único que cambia a mano es el estado, la entrega y las notas
create or replace function public.proteger_pedido()
returns trigger language plpgsql as $$
declare n public.pedidos_venta;
begin
  if tg_op = 'DELETE' then
    raise exception 'Un pedido no se borra: cámbialo a «cancelado».' using errcode = '42501';
  end if;
  if current_setting('agussolve.pedido_interno', true) = 'si' then return new; end if;

  n := new;
  n.estado := old.estado; n.fecha_entrega_prevista := old.fecha_entrega_prevista;
  n.notas := old.notas; n.fecha_actualizacion := old.fecha_actualizacion;
  if n is distinct from old then
    raise exception 'En un pedido solo se cambian el estado, la fecha de entrega y las notas.' using errcode = '42501';
  end if;
  if new.estado = 'cancelado' and old.estado <> 'cancelado' and old.importe_facturado <> 0 then
    raise exception 'El pedido ya tiene facturas: emite un abono antes de cancelarlo.';
  end if;
  if old.estado = 'cancelado' and new.estado <> 'cancelado' then
    raise exception 'Un pedido cancelado no se puede reabrir.';
  end if;
  return new;
end $$;

drop trigger if exists trg_proteger_pedido on public.pedidos_venta;
create trigger trg_proteger_pedido before update or delete on public.pedidos_venta
  for each row execute function public.proteger_pedido();

-- 7.6 Aceptar: una sola función interna que usan el enlace público y el CRM
create or replace function privado.registrar_aceptacion(
  p_presupuesto uuid, p_canal text, p_nombre text, p_nif text, p_firma text,
  p_ip text, p_user_agent text
) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  p          public.presupuestos;
  v_huella   text;
  v_pedido   uuid;
begin
  select * into p from public.presupuestos where id = p_presupuesto for update;
  if not found then raise exception 'El presupuesto no existe.'; end if;
  if p.estado = 'aceptado' then raise exception 'Este presupuesto ya está aceptado.'; end if;
  if p.estado <> 'enviado' then raise exception 'Este presupuesto no está pendiente de aceptación.'; end if;
  if p.valido_hasta < privado.hoy() then
    raise exception 'Este presupuesto caducó el %. Pide uno nuevo.', to_char(p.valido_hasta, 'DD/MM/YYYY');
  end if;

  -- Huella de lo que se acepta: cabecera y líneas tal y como están ahora
  select encode(digest(jsonb_build_object(
           'numero', p.numero, 'empresa', p.empresa_id, 'total', p.total,
           'valido_hasta', p.valido_hasta, 'condiciones', p.condiciones,
           'lineas', coalesce((select jsonb_agg(jsonb_build_object(
               'd', l.descripcion, 'c', l.cantidad, 'p', l.precio_unitario,
               'dto', l.descuento_pct, 'iva', l.porcentaje_impuesto) order by l.orden, l.fecha_creacion)
             from public.presupuesto_lineas l where l.presupuesto_id = p.id), '[]'::jsonb)
         )::text, 'sha256'), 'hex')
    into v_huella;

  insert into public.aceptaciones
    (presupuesto_id, canal, firmante_nombre, firmante_nif, firma_svg, huella_documento, ip, user_agent, registrada_por)
  values
    (p.id, p_canal, trim(p_nombre), nullif(trim(p_nif), ''), p_firma, v_huella,
     left(p_ip, 64), left(p_user_agent, 500), auth.uid());

  perform set_config('agussolve.presupuesto_interno', 'si', true);
  update public.presupuestos set estado = 'aceptado' where id = p.id;
  perform set_config('agussolve.presupuesto_interno', '', true);

  insert into public.pedidos_venta
    (numero, presupuesto_id, empresa_id, comercial_id, fecha_entrega_prevista,
     base_imponible, cuota_impuestos, total)
  values
    ('PV' || to_char(privado.hoy(), 'YYYY') || '-' || lpad(nextval('public.pedidos_numero_seq')::text, 5, '0'),
     p.id, p.empresa_id, p.comercial_id, p.fecha_entrega_prevista,
     p.base_imponible, p.cuota_impuestos, p.total)
  returning id into v_pedido;

  -- DV5: la oportunidad queda ganada
  if p.oportunidad_id is not null then
    update public.oportunidades
       set estado = 'cerrado_ganado',
           fecha_cierre_real = coalesce(fecha_cierre_real, privado.hoy())
     where id = p.oportunidad_id and estado <> 'cerrado_ganado';
  end if;

  return v_pedido;
end $$;
revoke all on function privado.registrar_aceptacion(uuid, text, text, text, text, text, text) from public, anon, authenticated;

-- Desde el CRM (el cliente aceptó por correo o en persona)
create or replace function public.aceptar_presupuesto_interno(p_presupuesto uuid, p_firmante text)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.tiene_rol('admin', 'comercial') then
    raise exception 'Solo un comercial o un administrador puede aceptar presupuestos.' using errcode = '42501';
  end if;
  return privado.registrar_aceptacion(p_presupuesto, 'interna', p_firmante, null, null, null, null);
end $$;
revoke all on function public.aceptar_presupuesto_interno(uuid, text) from public, anon;
grant execute on function public.aceptar_presupuesto_interno(uuid, text) to authenticated;

-- 7.7 Enlace público: /presupuesto/[token] (sin sesión, sin clave de servicio)
create or replace function public.presupuesto_publico(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'numero', p.numero,
    'estado', case when p.estado = 'enviado' and p.valido_hasta < privado.hoy() then 'caducado' else p.estado end,
    'fecha_emision', p.fecha_emision,
    'valido_hasta', p.valido_hasta,
    'dias_pago', p.dias_pago,
    'fecha_entrega_prevista', p.fecha_entrega_prevista,
    'condiciones', p.condiciones,
    'base_imponible', p.base_imponible,
    'cuota_impuestos', p.cuota_impuestos,
    'total', p.total,
    'cliente', jsonb_build_object('nombre', e.nombre, 'cif', e.cif),
    'contacto', case when c.id is null then null else jsonb_build_object('nombre', trim(c.nombre || ' ' || coalesce(c.apellidos, ''))) end,
    'aceptado', (select jsonb_build_object('nombre', a.firmante_nombre, 'fecha', a.aceptado_en)
                   from public.aceptaciones a where a.presupuesto_id = p.id),
    'lineas', coalesce((select jsonb_agg(jsonb_build_object(
                 'tipo', l.tipo_linea, 'descripcion', l.descripcion, 'cantidad', l.cantidad,
                 'precio_unitario', l.precio_unitario, 'descuento_pct', l.descuento_pct,
                 'porcentaje_impuesto', l.porcentaje_impuesto, 'base', l.base)
                 order by l.orden, l.fecha_creacion)
               from public.presupuesto_lineas l where l.presupuesto_id = p.id), '[]'::jsonb)
  )
  from public.presupuestos p
  join public.empresas e on e.id = p.empresa_id
  left join public.contactos c on c.id = p.contacto_id
  -- Un borrador no se enseña: el enlace solo vale desde que se envía
  where p.token_publico = p_token and p.estado <> 'borrador';
$$;

create or replace function public.aceptar_presupuesto(
  p_token uuid, p_nombre text, p_nif text, p_firma_svg text, p_ip text default null, p_user_agent text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id     uuid;
  v_pedido uuid;
begin
  select id into v_id from public.presupuestos where token_publico = p_token and estado <> 'borrador';
  if v_id is null then raise exception 'El enlace no es válido.'; end if;
  if p_firma_svg is null or p_firma_svg not like '<svg%' then
    raise exception 'Falta la firma.';
  end if;
  v_pedido := privado.registrar_aceptacion(v_id, 'enlace', p_nombre, p_nif, p_firma_svg, p_ip, p_user_agent);
  return jsonb_build_object('ok', true, 'pedido', (select numero from public.pedidos_venta where id = v_pedido));
end $$;

create or replace function public.rechazar_presupuesto(p_token uuid, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.presupuestos;
begin
  select * into p from public.presupuestos where token_publico = p_token and estado <> 'borrador' for update;
  if not found then raise exception 'El enlace no es válido.'; end if;
  if p.estado <> 'enviado' then raise exception 'Este presupuesto ya no está pendiente.'; end if;
  if coalesce(char_length(trim(p_motivo)), 0) < 3 then raise exception 'Cuéntanos brevemente el motivo.'; end if;
  perform set_config('agussolve.presupuesto_interno', 'si', true);
  update public.presupuestos set estado = 'rechazado', motivo_rechazo = left(trim(p_motivo), 1000) where id = p.id;
  perform set_config('agussolve.presupuesto_interno', '', true);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.presupuesto_publico(uuid) from public;
revoke all on function public.aceptar_presupuesto(uuid, text, text, text, text, text) from public;
revoke all on function public.rechazar_presupuesto(uuid, text) from public;
grant execute on function public.presupuesto_publico(uuid) to anon, authenticated;
grant execute on function public.aceptar_presupuesto(uuid, text, text, text, text, text) to anon, authenticated;
grant execute on function public.rechazar_presupuesto(uuid, text) to anon, authenticated;

-- 8. Vistas con los estados calculados (respetan RLS: security_invoker) ----------
create or replace view public.vista_presupuestos with (security_invoker = on) as
select p.*,
       case when p.estado = 'enviado' and p.valido_hasta < privado.hoy() then 'caducado' else p.estado end as estado_visible,
       e.nombre as empresa_nombre,
       pf.nombre_completo as comercial_nombre
  from public.presupuestos p
  join public.empresas e on e.id = p.empresa_id
  left join public.perfiles pf on pf.id = p.comercial_id;

create or replace view public.vista_pedidos with (security_invoker = on) as
select pv.*,
       case
         when pv.estado = 'cancelado'                  then 'nada'
         when pv.importe_facturado = 0                 then 'a_facturar'
         when pv.importe_facturado < pv.total          then 'parcial'
         else 'facturado'
       end as estado_facturacion,
       pv.total - pv.importe_facturado as pendiente_facturar,
       e.nombre as empresa_nombre,
       p.numero as presupuesto_numero
  from public.pedidos_venta pv
  join public.empresas e on e.id = pv.empresa_id
  join public.presupuestos p on p.id = pv.presupuesto_id;

-- 9. Permisos (matriz de la fase 1) ----------------------------------------------
--    tabla                   leen                                  crean                  cambian                borran
select privado.politicas_por_rol('tipos_impuesto',     '{admin,comercial,administracion}', '{admin,administracion}', '{admin,administracion}', '{}');
select privado.politicas_por_rol('presupuestos',       '{admin,comercial,administracion}', '{admin,comercial}',      '{admin,comercial}',      '{admin,comercial}');
select privado.politicas_por_rol('presupuesto_lineas', '{admin,comercial,administracion}', '{admin,comercial}',      '{admin,comercial}',      '{admin,comercial}');
select privado.politicas_por_rol('aceptaciones',       '{admin,comercial,administracion}', '{}',                     '{}',                     '{}');
select privado.politicas_por_rol('pedidos_venta',      '{admin,comercial,administracion}', '{}',                     '{admin,comercial}',      '{}');

-- Las secuencias las usa la función de la BD; el resto no necesita tocarlas
revoke all on sequence public.presupuestos_numero_seq, public.pedidos_numero_seq from anon;

-- Comprobación ---------------------------------------------------------------
select 'tipos_impuesto' as tabla, count(*) from public.tipos_impuesto
union all select 'productos con código', count(*) from public.servicios where codigo is not null
union all select 'presupuestos', count(*) from public.presupuestos
union all select 'pedidos_venta', count(*) from public.pedidos_venta;
