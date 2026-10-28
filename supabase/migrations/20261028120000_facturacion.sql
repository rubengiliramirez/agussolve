-- ============================================================================
-- 016 · Facturación y finanzas
-- ----------------------------------------------------------------------------
-- Tablas: datos_emisor, series_factura, facturas, factura_lineas,
--         suscripciones, consumos, cobros, movimientos_banco,
--         recordatorios_cobro, proveedores, facturas_recibidas.
--
-- Reglas que decide la base de datos:
--   · emitir_factura(): número correlativo sin huecos por serie y año (fila
--     de la serie bloqueada) y huella SHA-256 encadenada con la anterior.
--   · Una factura emitida no se modifica ni se borra. Solo cambia
--     importe_cobrado, y lo cambia el trigger de cobros.
--   · comprobar_cadena() recalcula todas las huellas y señala la primera rota.
--   · crear_rectificativa(): borrador en la serie R (abono = la original en
--     negativo, DV6).
--   · Los estados «vencida», «cobrada», «anulada»… se calculan en
--     vista_facturas: no se guardan y no se desfasan.
--
-- Simulado (fuera de alcance): la huella imita el encadenamiento de
-- Veri*factu, pero NO se envía nada a la AEAT. Las pantallas lo indican.
-- ============================================================================

-- 1. Datos del emisor (una sola fila) -------------------------------------------
create table if not exists public.datos_emisor (
  id             integer primary key default 1 check (id = 1),
  razon_social   text not null,
  nif            text not null,
  direccion      text,
  codigo_postal  text,
  ciudad         text,
  provincia      text,
  pais           text not null default 'España',
  email          text,
  telefono       text,
  iban           text,
  pie_factura    text check (pie_factura is null or char_length(pie_factura) <= 1000),
  fecha_actualizacion timestamptz not null default now()
);
-- Valores de ejemplo: rellena los reales en Facturación → Ajustes
insert into public.datos_emisor (id, razon_social, nif, direccion, codigo_postal, ciudad, provincia, email, pie_factura)
values (1, 'AgusSolve S.L. (datos de ejemplo)', 'B00000000', 'Calle de ejemplo, 1', '50001', 'Zaragoza', 'Zaragoza',
        'facturacion@agussolve.com', 'Datos de ejemplo: cámbialos en Facturación → Ajustes antes de emitir facturas reales.')
on conflict (id) do nothing;

drop trigger if exists trg_datos_emisor_updated on public.datos_emisor;
create trigger trg_datos_emisor_updated before update on public.datos_emisor
  for each row execute function public.set_fecha_actualizacion();

-- 2. Series y estado de la cadena -------------------------------------------------
create table if not exists public.series_factura (
  id             uuid primary key default gen_random_uuid(),
  codigo         text not null check (codigo in ('F', 'R')),
  tipo           text not null check (tipo in ('ordinaria', 'rectificativa')),
  anio           integer not null check (anio between 2020 and 2100),
  ultimo_numero  integer not null default 0 check (ultimo_numero >= 0),
  activa         boolean not null default true,
  fecha_creacion timestamptz not null default now(),
  unique (codigo, anio),
  check ((codigo = 'F') = (tipo = 'ordinaria'))
);
insert into public.series_factura (codigo, tipo, anio) values
  ('F', 'ordinaria', 2026), ('R', 'rectificativa', 2026),
  ('F', 'ordinaria', 2027), ('R', 'rectificativa', 2027)
on conflict (codigo, anio) do nothing;

-- Última huella emitida. Una fila que todas las emisiones bloquean: así dos
-- emisiones simultáneas se ponen en fila y la cadena no se bifurca.
create table if not exists privado.cadena_facturas (
  id             integer primary key default 1 check (id = 1),
  ultima_huella  text,
  num_registros  integer not null default 0
);
insert into privado.cadena_facturas (id) values (1) on conflict (id) do nothing;
revoke all on privado.cadena_facturas from public, anon, authenticated;

-- 3. Facturas ----------------------------------------------------------------------
create table if not exists public.facturas (
  id                   uuid primary key default gen_random_uuid(),
  tipo                 text not null default 'ordinaria' check (tipo in ('ordinaria', 'rectificativa', 'abono')),
  estado               text not null default 'borrador' check (estado in ('borrador', 'emitida')),
  serie_id             uuid references public.series_factura(id),
  numero               integer,
  codigo               text unique,
  empresa_id           uuid not null references public.empresas(id) on delete restrict,
  pedido_id            uuid references public.pedidos_venta(id) on delete restrict,
  suscripcion_id       uuid,  -- FK más abajo (la tabla se crea después)
  factura_origen_id    uuid references public.facturas(id) on delete restrict,
  motivo_rectificacion text check (motivo_rectificacion is null or char_length(motivo_rectificacion) <= 1000),
  fecha_expedicion     date,
  fecha_operacion      date,
  fecha_vencimiento    date,
  forma_pago           text not null default 'transferencia'
                       check (forma_pago in ('transferencia', 'efectivo', 'tarjeta', 'domiciliacion')),
  notas                text check (notas is null or char_length(notas) <= 2000),
  receptor             jsonb,
  emisor               jsonb,
  base_imponible       numeric(12,2) not null default 0,
  cuota_impuestos      numeric(12,2) not null default 0,
  total                numeric(12,2) not null default 0,
  importe_cobrado      numeric(12,2) not null default 0,
  huella               text,
  huella_anterior      text,
  registrada_en        timestamptz,
  num_registro         integer unique,   -- posición en la cadena (1, 2, 3…)
  emitida_por          uuid references public.perfiles(id) on delete set null,
  creado_por           uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha_creacion       timestamptz not null default now(),
  fecha_actualizacion  timestamptz not null default now(),
  unique (serie_id, numero),
  constraint facturas_origen check ((tipo = 'ordinaria') = (factura_origen_id is null)),
  constraint facturas_motivo check (tipo = 'ordinaria' or motivo_rectificacion is not null),
  constraint facturas_emitida_completa check (
    estado = 'borrador'
    or (serie_id is not null and numero is not null and codigo is not null and fecha_expedicion is not null
        and receptor is not null and emisor is not null and huella is not null and registrada_en is not null
        and num_registro is not null)
  )
);
create index if not exists facturas_empresa_idx on public.facturas (empresa_id);
create index if not exists facturas_pedido_idx on public.facturas (pedido_id);
create index if not exists facturas_origen_idx on public.facturas (factura_origen_id);

create table if not exists public.factura_lineas (
  id                   uuid primary key default gen_random_uuid(),
  factura_id           uuid not null references public.facturas(id) on delete cascade,
  orden                integer not null default 0,
  tipo_linea           text not null default 'producto' check (tipo_linea in ('producto', 'seccion', 'nota')),
  producto_id          uuid references public.servicios(id) on delete set null,
  descripcion          text not null check (char_length(trim(descripcion)) between 1 and 2000),
  cantidad             numeric(12,3) not null default 1,
  precio_unitario      numeric(12,2) not null default 0,
  descuento_pct        numeric(5,2) not null default 0 check (descuento_pct between 0 and 100),
  tipo_impuesto_id     uuid references public.tipos_impuesto(id),
  porcentaje_impuesto  numeric(5,2) not null default 0,
  causa_exencion       text,
  base                 numeric(12,2) generated always as
                         (round(cantidad * precio_unitario * (1 - descuento_pct / 100), 2)) stored,
  cuota                numeric(12,2) generated always as
                         (round(round(cantidad * precio_unitario * (1 - descuento_pct / 100), 2) * porcentaje_impuesto / 100, 2)) stored,
  fecha_creacion       timestamptz not null default now(),
  -- En un abono la cantidad es negativa; nunca cero en una línea de producto
  constraint factura_lineas_tipo check (
    (tipo_linea = 'producto' and tipo_impuesto_id is not null and cantidad <> 0 and precio_unitario >= 0)
    or (tipo_linea <> 'producto' and cantidad = 0 and precio_unitario = 0)
  )
);
create index if not exists factura_lineas_factura_idx on public.factura_lineas (factura_id, orden);

-- Actividades ligadas a facturas (DV2)
alter table public.tareas        add column if not exists factura_id uuid references public.facturas(id) on delete set null;
alter table public.interacciones add column if not exists factura_id uuid references public.facturas(id) on delete set null;
create index if not exists tareas_factura_idx on public.tareas (factura_id);
create index if not exists interacciones_factura_idx on public.interacciones (factura_id);

-- 4. Suscripciones y consumos ------------------------------------------------------
create table if not exists public.suscripciones (
  id                   uuid primary key default gen_random_uuid(),
  empresa_id           uuid not null references public.empresas(id) on delete restrict,
  contacto_id          uuid references public.contactos(id) on delete set null,
  producto_id          uuid not null references public.servicios(id) on delete restrict,
  pedido_id            uuid references public.pedidos_venta(id) on delete set null,
  descripcion          text not null check (char_length(trim(descripcion)) between 2 and 300),
  cantidad             numeric(12,3) not null default 1 check (cantidad > 0),
  precio               numeric(12,2) not null check (precio >= 0),
  tipo_impuesto_id     uuid not null references public.tipos_impuesto(id),
  periodicidad         text not null check (periodicidad in ('mensual', 'trimestral', 'anual')),
  fecha_inicio         date not null default privado.hoy(),
  proxima_facturacion  date not null,
  fecha_fin            date,
  estado               text not null default 'activa' check (estado in ('activa', 'pausada', 'cancelada')),
  fecha_creacion       timestamptz not null default now(),
  fecha_actualizacion  timestamptz not null default now(),
  check (fecha_fin is null or fecha_fin >= fecha_inicio),
  check (proxima_facturacion >= fecha_inicio)
);
create index if not exists suscripciones_empresa_idx on public.suscripciones (empresa_id);
create index if not exists suscripciones_proxima_idx on public.suscripciones (proxima_facturacion) where estado = 'activa';

do $$ begin
  alter table public.facturas add constraint facturas_suscripcion_fk
    foreign key (suscripcion_id) references public.suscripciones(id) on delete set null;
exception when duplicate_object then null; end $$;

drop trigger if exists trg_suscripciones_updated on public.suscripciones;
create trigger trg_suscripciones_updated before update on public.suscripciones
  for each row execute function public.set_fecha_actualizacion();

create table if not exists public.consumos (
  id               uuid primary key default gen_random_uuid(),
  suscripcion_id   uuid not null references public.suscripciones(id) on delete cascade,
  fecha            date not null default privado.hoy(),
  concepto         text not null check (char_length(trim(concepto)) between 2 and 300),
  cantidad         numeric(12,3) not null check (cantidad > 0),
  precio_unitario  numeric(12,2) not null check (precio_unitario >= 0),
  factura_id       uuid references public.facturas(id) on delete set null,
  registrado_por   uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha_creacion   timestamptz not null default now()
);
create index if not exists consumos_pendientes_idx on public.consumos (suscripcion_id, fecha) where factura_id is null;

-- 5. Banco, cobros y recordatorios -------------------------------------------------
create table if not exists public.movimientos_banco (
  id              uuid primary key default gen_random_uuid(),
  fecha           date not null,
  concepto        text not null check (char_length(concepto) <= 500),
  importe         numeric(12,2) not null check (importe <> 0),
  referencia      text check (referencia is null or char_length(referencia) <= 200),
  lote            text,
  huella_fila     text not null unique,
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'conciliado', 'ignorado')),
  importado_por   uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha_creacion  timestamptz not null default now()
);
create index if not exists movimientos_estado_idx on public.movimientos_banco (estado, fecha desc);

create table if not exists public.cobros (
  id                   uuid primary key default gen_random_uuid(),
  factura_id           uuid not null references public.facturas(id) on delete restrict,
  fecha                date not null default privado.hoy(),
  importe              numeric(12,2) not null check (importe <> 0),
  metodo               text not null default 'transferencia'
                       check (metodo in ('transferencia', 'efectivo', 'tarjeta', 'domiciliacion')),
  referencia           text check (referencia is null or char_length(referencia) <= 200),
  movimiento_banco_id  uuid references public.movimientos_banco(id) on delete restrict,
  notas                text check (notas is null or char_length(notas) <= 1000),
  registrado_por       uuid references public.perfiles(id) on delete set null default auth.uid(),
  fecha_creacion       timestamptz not null default now()
);
create index if not exists cobros_factura_idx on public.cobros (factura_id);
create index if not exists cobros_movimiento_idx on public.cobros (movimiento_banco_id);

create table if not exists public.recordatorios_cobro (
  id                  uuid primary key default gen_random_uuid(),
  factura_id          uuid not null references public.facturas(id) on delete cascade,
  nivel               integer not null check (nivel between 1 and 3),
  programado_para     date not null,
  asunto              text not null,
  cuerpo              text not null,
  estado              text not null default 'preparado'
                      check (estado in ('preparado', 'marcado_enviado', 'cancelado')),
  origen              text not null default 'regla' check (origen in ('regla', 'agente', 'manual')),
  preparado_por       uuid references public.perfiles(id) on delete set null default auth.uid(),
  marcado_enviado_en  timestamptz,
  fecha_creacion      timestamptz not null default now(),
  unique (factura_id, nivel)
);

-- 6. Proveedores y gastos ------------------------------------------------------------
create table if not exists public.proveedores (
  id                   uuid primary key default gen_random_uuid(),
  nombre               text not null check (char_length(trim(nombre)) between 2 and 160),
  nif                  text unique,
  email                text,
  telefono             text,
  direccion            text,
  categoria_gasto      text,
  activo               boolean not null default true,
  notas                text,
  fecha_creacion       timestamptz not null default now(),
  fecha_actualizacion  timestamptz not null default now()
);
drop trigger if exists trg_proveedores_updated on public.proveedores;
create trigger trg_proveedores_updated before update on public.proveedores
  for each row execute function public.set_fecha_actualizacion();

create table if not exists public.facturas_recibidas (
  id                   uuid primary key default gen_random_uuid(),
  proveedor_id         uuid not null references public.proveedores(id) on delete restrict,
  numero_proveedor     text not null check (char_length(trim(numero_proveedor)) between 1 and 60),
  fecha_expedicion     date not null,
  fecha_vencimiento    date,
  concepto             text,
  base_imponible       numeric(12,2) not null,
  cuota_iva            numeric(12,2) not null default 0,
  retencion            numeric(12,2) not null default 0 check (retencion >= 0),
  total                numeric(12,2) not null,
  categoria_gasto      text,
  estado               text not null default 'pendiente_pago'
                       check (estado in ('pendiente_revision', 'pendiente_pago', 'pagada')),
  fecha_pago           date,
  movimiento_banco_id  uuid references public.movimientos_banco(id) on delete set null,
  archivo_path         text,
  origen               text not null default 'manual' check (origen in ('manual', 'ocr')),
  datos_ocr            jsonb,
  revisada_por         uuid references public.perfiles(id) on delete set null,
  fecha_creacion       timestamptz not null default now(),
  fecha_actualizacion  timestamptz not null default now(),
  unique (proveedor_id, numero_proveedor),
  check (total = base_imponible + cuota_iva - retencion),
  check ((estado = 'pagada') = (fecha_pago is not null))
);
drop trigger if exists trg_facturas_recibidas_updated on public.facturas_recibidas;
create trigger trg_facturas_recibidas_updated before update on public.facturas_recibidas
  for each row execute function public.set_fecha_actualizacion();

-- Bucket privado para los PDF e imágenes de facturas de proveedor
insert into storage.buckets (id, name, public)
values ('facturas-recibidas', 'facturas-recibidas', false)
on conflict (id) do nothing;

drop policy if exists "gastos_storage" on storage.objects;
create policy "gastos_storage" on storage.objects for all to authenticated
  using (bucket_id = 'facturas-recibidas' and public.tiene_rol('admin', 'administracion'))
  with check (bucket_id = 'facturas-recibidas' and public.tiene_rol('admin', 'administracion'));

-- 7. Reglas de las facturas -------------------------------------------------------

-- 7.1 Una factura emitida es inmutable
create or replace function public.proteger_factura()
returns trigger language plpgsql as $$
declare n public.facturas;
begin
  if tg_op = 'DELETE' then
    if old.estado = 'emitida' then
      raise exception 'Una factura emitida no se borra. Emite una rectificativa o un abono.' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    new.estado := 'borrador';
    new.serie_id := null; new.numero := null; new.codigo := null;
    new.huella := null; new.huella_anterior := null; new.registrada_en := null; new.num_registro := null;
    new.emisor := null; new.receptor := null; new.emitida_por := null;
    new.base_imponible := 0; new.cuota_impuestos := 0; new.total := 0; new.importe_cobrado := 0;
    return new;
  end if;

  -- Cambios que hacen las funciones de la BD (emitir, totales, cobros)
  if current_setting('agussolve.factura_interna', true) = 'si' then return new; end if;

  if old.estado = 'emitida' then
    raise exception 'La factura % ya está emitida y no se puede modificar.', old.codigo using errcode = '42501';
  end if;

  -- Borrador: todo editable menos lo que pone la BD
  n := new;
  n.empresa_id := old.empresa_id; n.pedido_id := old.pedido_id; n.suscripcion_id := old.suscripcion_id;
  n.motivo_rectificacion := old.motivo_rectificacion; n.fecha_expedicion := old.fecha_expedicion;
  n.fecha_operacion := old.fecha_operacion; n.fecha_vencimiento := old.fecha_vencimiento;
  n.forma_pago := old.forma_pago; n.notas := old.notas; n.fecha_actualizacion := old.fecha_actualizacion;
  if n is distinct from old then
    raise exception 'El número, la huella, los totales y el estado los pone la base de datos. Usa «Emitir».'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_proteger_factura on public.facturas;
create trigger trg_proteger_factura before insert or update or delete on public.facturas
  for each row execute function public.proteger_factura();

drop trigger if exists trg_facturas_updated on public.facturas;
create trigger trg_facturas_updated before update on public.facturas
  for each row execute function public.set_fecha_actualizacion();

-- 7.2 Líneas: solo en borrador; copian el % y la causa de exención
create or replace function public.preparar_linea_factura()
returns trigger language plpgsql as $$
declare v_estado text;
begin
  select estado into v_estado from public.facturas where id = coalesce(new.factura_id, old.factura_id);
  if found and v_estado <> 'borrador' then
    raise exception 'Las líneas de una factura emitida no se pueden cambiar.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  if new.tipo_linea = 'producto' then
    if new.tipo_impuesto_id is null and new.producto_id is not null then
      select tipo_impuesto_id into new.tipo_impuesto_id from public.servicios where id = new.producto_id;
    end if;
    select porcentaje, causa_exencion into new.porcentaje_impuesto, new.causa_exencion
      from public.tipos_impuesto where id = new.tipo_impuesto_id;
  else
    new.tipo_impuesto_id := null; new.porcentaje_impuesto := 0; new.causa_exencion := null;
    new.cantidad := 0; new.precio_unitario := 0; new.descuento_pct := 0;
  end if;
  return new;
end $$;

drop trigger if exists trg_preparar_linea_factura on public.factura_lineas;
create trigger trg_preparar_linea_factura before insert or update or delete on public.factura_lineas
  for each row execute function public.preparar_linea_factura();

create or replace function public.recalcular_factura()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid := coalesce(new.factura_id, old.factura_id);
begin
  perform set_config('agussolve.factura_interna', 'si', true);
  update public.facturas f
     set base_imponible  = coalesce(t.base, 0),
         cuota_impuestos = coalesce(t.cuota, 0),
         total           = coalesce(t.base, 0) + coalesce(t.cuota, 0)
    from (select sum(base) as base, sum(cuota) as cuota from public.factura_lineas where factura_id = v_id) t
   where f.id = v_id and f.estado = 'borrador';
  perform set_config('agussolve.factura_interna', '', true);
  return null;
end $$;

drop trigger if exists trg_recalcular_factura on public.factura_lineas;
create trigger trg_recalcular_factura after insert or update or delete on public.factura_lineas
  for each row execute function public.recalcular_factura();

-- 7.3 La huella: mismos datos y mismo formato al emitir y al comprobar
create or replace function privado.calcular_huella(
  p_nif text, p_codigo text, p_fecha date, p_tipo text,
  p_base numeric, p_cuota numeric, p_total numeric,
  p_anterior text, p_registrada timestamptz
) returns text language sql immutable set search_path = public, extensions as $$
  select encode(digest(concat_ws('|',
           p_nif, p_codigo, to_char(p_fecha, 'DD-MM-YYYY'), p_tipo,
           to_char(p_base, 'FM999999999990.00'), to_char(p_cuota, 'FM999999999990.00'),
           to_char(p_total, 'FM999999999990.00'),
           coalesce(p_anterior, ''),
           to_char(p_registrada at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
         ), 'sha256'), 'hex');
$$;

-- 7.4 Emitir
create or replace function privado.emitir_factura(p_factura uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  f           public.facturas;
  o           public.facturas;
  e           public.empresas;
  d           public.datos_emisor;
  v_cadena    privado.cadena_facturas;
  v_codigo_serie text;
  v_serie     public.series_factura;
  v_fecha     date;
  v_codigo    text;
  v_ahora     timestamptz;
  v_huella    text;
  v_pedido    public.pedidos_venta;
  v_ya_facturado numeric;
begin
  -- Primero la cadena: todas las emisiones esperan aquí su turno (y siempre
  -- en el mismo orden de bloqueo, así no hay interbloqueos).
  select * into v_cadena from privado.cadena_facturas where id = 1 for update;
  -- La hora se toma DESPUÉS de conseguir el turno: así va siempre en orden
  v_ahora := clock_timestamp();

  select * into f from public.facturas where id = p_factura for update;
  if not found then raise exception 'La factura no existe.'; end if;
  if f.estado = 'emitida' then raise exception 'La factura % ya está emitida.', f.codigo; end if;

  if not exists (select 1 from public.factura_lineas where factura_id = f.id and tipo_linea = 'producto') then
    raise exception 'La factura no tiene líneas.';
  end if;
  if f.total = 0 then raise exception 'El total de la factura no puede ser 0.'; end if;
  if f.tipo = 'ordinaria' and f.total < 0 then
    raise exception 'Una factura ordinaria no puede ser negativa: usa un abono.';
  end if;
  if f.tipo = 'abono' and f.total > 0 then
    raise exception 'Un abono tiene que ser negativo.';
  end if;

  if f.tipo <> 'ordinaria' then
    select * into o from public.facturas where id = f.factura_origen_id;
    if o.estado <> 'emitida' then raise exception 'La factura original no está emitida.'; end if;
    if f.tipo = 'abono' and exists (
         select 1 from public.facturas where factura_origen_id = o.id and tipo = 'abono' and estado = 'emitida') then
      raise exception 'La factura % ya tiene un abono.', o.codigo;
    end if;
  end if;

  select * into e from public.empresas where id = f.empresa_id;
  if coalesce(trim(e.cif), '') = '' then
    raise exception 'El cliente % no tiene NIF/CIF: es obligatorio en una factura.', e.nombre;
  end if;
  if coalesce(trim(e.direccion), '') = '' then
    raise exception 'El cliente % no tiene dirección: es obligatoria en una factura.', e.nombre;
  end if;

  select * into d from public.datos_emisor where id = 1;
  if d is null or coalesce(trim(d.nif), '') = '' then
    raise exception 'Faltan los datos fiscales del emisor (Facturación → Ajustes).';
  end if;

  -- No facturar más de lo que vale el pedido
  if f.pedido_id is not null then
    select * into v_pedido from public.pedidos_venta where id = f.pedido_id for update;
    if v_pedido.estado = 'cancelado' and f.tipo = 'ordinaria' then
      raise exception 'El pedido % está cancelado.', v_pedido.numero;
    end if;
    if f.tipo = 'ordinaria' and v_pedido.importe_facturado + f.total > v_pedido.total + 0.01 then
      raise exception 'Con esta factura el pedido % quedaría facturado por encima de su total.', v_pedido.numero;
    end if;
  end if;

  v_fecha := coalesce(f.fecha_expedicion, privado.hoy());
  v_codigo_serie := case when f.tipo = 'ordinaria' then 'F' else 'R' end;

  -- Dentro de una serie, las fechas tienen que ir en orden con los números
  if exists (select 1 from public.facturas x
               join public.series_factura s on s.id = x.serie_id
              where x.estado = 'emitida' and s.codigo = v_codigo_serie
                and s.anio = extract(year from v_fecha) and x.fecha_expedicion > v_fecha) then
    raise exception 'Ya hay facturas de la serie % con fecha posterior al %.', v_codigo_serie, to_char(v_fecha, 'DD/MM/YYYY');
  end if;

  insert into public.series_factura (codigo, tipo, anio)
  values (v_codigo_serie, case when v_codigo_serie = 'F' then 'ordinaria' else 'rectificativa' end, extract(year from v_fecha))
  on conflict (codigo, anio) do nothing;

  -- El número: la fila de la serie queda bloqueada hasta el final de la transacción
  update public.series_factura
     set ultimo_numero = ultimo_numero + 1
   where codigo = v_codigo_serie and anio = extract(year from v_fecha)
  returning * into v_serie;

  v_codigo := v_serie.codigo || v_serie.anio || '-' || lpad(v_serie.ultimo_numero::text, 4, '0');
  v_huella := privado.calcular_huella(d.nif, v_codigo, v_fecha, f.tipo,
                                      f.base_imponible, f.cuota_impuestos, f.total,
                                      v_cadena.ultima_huella, v_ahora);

  perform set_config('agussolve.factura_interna', 'si', true);
  update public.facturas set
    estado            = 'emitida',
    serie_id          = v_serie.id,
    numero            = v_serie.ultimo_numero,
    codigo            = v_codigo,
    fecha_expedicion  = v_fecha,
    fecha_vencimiento = coalesce(f.fecha_vencimiento, v_fecha + e.dias_pago),
    receptor          = jsonb_build_object(
                          'nombre', e.nombre, 'nif', e.cif, 'direccion', e.direccion,
                          'codigo_postal', e.codigo_postal, 'ciudad', e.ciudad,
                          'provincia', e.provincia, 'pais', e.pais, 'email', e.email_facturacion),
    emisor            = to_jsonb(d) - 'id' - 'fecha_actualizacion',
    huella_anterior   = v_cadena.ultima_huella,
    huella            = v_huella,
    registrada_en     = v_ahora,
    num_registro      = v_cadena.num_registros + 1,
    emitida_por       = auth.uid()
  where id = f.id;
  perform set_config('agussolve.factura_interna', '', true);

  update privado.cadena_facturas
     set ultima_huella = v_huella, num_registros = num_registros + 1
   where id = 1;

  if f.pedido_id is not null then
    perform set_config('agussolve.pedido_interno', 'si', true);
    update public.pedidos_venta
       set importe_facturado = (select coalesce(sum(total), 0) from public.facturas
                                 where pedido_id = f.pedido_id and estado = 'emitida')
     where id = f.pedido_id;
    perform set_config('agussolve.pedido_interno', '', true);
  end if;

  return v_codigo;
end $$;
revoke all on function privado.emitir_factura(uuid) from public, anon, authenticated;

create or replace function public.emitir_factura(p_factura uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.tiene_rol('admin', 'administracion') then
    raise exception 'Solo administración puede emitir facturas.' using errcode = '42501';
  end if;
  return privado.emitir_factura(p_factura);
end $$;
revoke all on function public.emitir_factura(uuid) from public, anon;
grant execute on function public.emitir_factura(uuid) to authenticated;

-- 7.5 Comprobar la cadena
create or replace function public.comprobar_cadena()
returns table (orden integer, codigo text, registrada_en timestamptz, correcta boolean, motivo text)
language plpgsql stable security definer set search_path = public as $$
declare
  r          record;
  v_anterior text := null;
  v_calc     text;
  v_n        integer := 0;
  v_cadena   privado.cadena_facturas;
begin
  if auth.uid() is not null and not public.tiene_rol('admin', 'administracion') then
    raise exception 'Solo administración puede comprobar la cadena.' using errcode = '42501';
  end if;

  for r in
    select f.* from public.facturas f where f.estado = 'emitida' order by f.num_registro
  loop
    v_n := v_n + 1;
    orden := v_n; codigo := r.codigo; registrada_en := r.registrada_en;
    v_calc := privado.calcular_huella(r.emisor->>'nif', r.codigo, r.fecha_expedicion, r.tipo,
                                      r.base_imponible, r.cuota_impuestos, r.total,
                                      r.huella_anterior, r.registrada_en);
    if r.huella_anterior is distinct from v_anterior then
      correcta := false; motivo := 'No enlaza con la factura anterior (falta o sobra un registro).';
    elsif v_calc <> r.huella then
      correcta := false; motivo := 'Los datos no coinciden con su huella: la factura se ha modificado.';
    else
      correcta := true; motivo := null;
    end if;
    return next;
    v_anterior := r.huella;
  end loop;

  select * into v_cadena from privado.cadena_facturas where id = 1;
  if v_cadena.ultima_huella is distinct from v_anterior or v_cadena.num_registros <> v_n then
    orden := v_n + 1; codigo := null; registrada_en := null; correcta := false;
    motivo := 'La última huella registrada no es la de la última factura: se ha borrado alguna.';
    return next;
  end if;
end $$;
revoke all on function public.comprobar_cadena() from public, anon;
grant execute on function public.comprobar_cadena() to authenticated;

-- 7.6 Rectificativas y abonos (DV6)
create or replace function public.crear_rectificativa(p_origen uuid, p_tipo text, p_motivo text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  o     public.facturas;
  v_id  uuid;
begin
  if auth.uid() is not null and not public.tiene_rol('admin', 'administracion') then
    raise exception 'Solo administración puede rectificar facturas.' using errcode = '42501';
  end if;
  if p_tipo not in ('rectificativa', 'abono') then raise exception 'Tipo no válido.'; end if;
  if coalesce(char_length(trim(p_motivo)), 0) < 5 then raise exception 'Explica el motivo de la rectificación.'; end if;

  select * into o from public.facturas where id = p_origen;
  if not found or o.estado <> 'emitida' then raise exception 'Solo se rectifican facturas emitidas.'; end if;
  if o.tipo = 'abono' then raise exception 'Un abono no se rectifica.'; end if;
  if p_tipo = 'abono' and exists (select 1 from public.facturas where factura_origen_id = o.id and tipo = 'abono') then
    raise exception 'La factura % ya tiene un abono (emitido o en borrador).', o.codigo;
  end if;

  insert into public.facturas (tipo, empresa_id, pedido_id, suscripcion_id, factura_origen_id,
                               motivo_rectificacion, forma_pago, fecha_operacion)
  values (p_tipo, o.empresa_id, o.pedido_id, o.suscripcion_id, o.id, trim(p_motivo), o.forma_pago,
          coalesce(o.fecha_operacion, o.fecha_expedicion))
  returning id into v_id;

  -- El abono copia la factura en negativo; la rectificativa empieza vacía y se
  -- le añaden solo las diferencias.
  if p_tipo = 'abono' then
    insert into public.factura_lineas (factura_id, orden, tipo_linea, producto_id, descripcion,
                                       cantidad, precio_unitario, descuento_pct, tipo_impuesto_id)
    select v_id, l.orden, l.tipo_linea, l.producto_id, l.descripcion,
           -l.cantidad, l.precio_unitario, l.descuento_pct, l.tipo_impuesto_id
      from public.factura_lineas l where l.factura_id = o.id;
  end if;
  return v_id;
end $$;
revoke all on function public.crear_rectificativa(uuid, text, text) from public, anon;
grant execute on function public.crear_rectificativa(uuid, text, text) to authenticated;

-- 7.7 Facturar un pedido (todo o un porcentaje, p. ej. un anticipo del 50 %)
create or replace function public.facturar_pedido(p_pedido uuid, p_porcentaje numeric default 100)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  pv    public.pedidos_venta;
  v_id  uuid;
begin
  if auth.uid() is not null and not public.tiene_rol('admin', 'administracion') then
    raise exception 'Solo administración puede facturar pedidos.' using errcode = '42501';
  end if;
  if p_porcentaje is null or p_porcentaje <= 0 or p_porcentaje > 100 then
    raise exception 'El porcentaje tiene que estar entre 1 y 100.';
  end if;
  select * into pv from public.pedidos_venta where id = p_pedido;
  if not found then raise exception 'El pedido no existe.'; end if;
  if pv.estado = 'cancelado' then raise exception 'El pedido está cancelado.'; end if;

  insert into public.facturas (empresa_id, pedido_id, fecha_operacion,
                               forma_pago)
  values (pv.empresa_id, pv.id, pv.fecha,
          (select forma_pago_habitual from public.empresas where id = pv.empresa_id))
  returning id into v_id;

  insert into public.factura_lineas (factura_id, orden, tipo_linea, producto_id, descripcion,
                                     cantidad, precio_unitario, descuento_pct, tipo_impuesto_id)
  select v_id, l.orden, l.tipo_linea, l.producto_id,
         case when p_porcentaje < 100 and l.tipo_linea = 'producto'
              then l.descripcion || ' (' || replace(trim_scale(p_porcentaje)::text, '.', ',') || ' % del pedido ' || pv.numero || ')'
              else l.descripcion end,
         case when l.tipo_linea = 'producto' then round(l.cantidad * p_porcentaje / 100, 3) else 0 end,
         l.precio_unitario, l.descuento_pct, l.tipo_impuesto_id
    from public.presupuesto_lineas l
   where l.presupuesto_id = pv.presupuesto_id;
  return v_id;
end $$;
revoke all on function public.facturar_pedido(uuid, numeric) from public, anon;
grant execute on function public.facturar_pedido(uuid, numeric) to authenticated;

-- 8. Cobros -----------------------------------------------------------------------
create or replace function public.validar_cobro()
returns trigger language plpgsql as $$
declare
  f        public.facturas;
  v_cobrado numeric;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Un cobro no se modifica: bórralo y regístralo de nuevo.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    if old.movimiento_banco_id is not null and current_setting('agussolve.deshaciendo', true) is distinct from 'si' then
      raise exception 'Este cobro está conciliado con el banco. Deshaz antes la conciliación.' using errcode = '42501';
    end if;
    return old;
  end if;

  select * into f from public.facturas where id = new.factura_id for update;
  if f.estado <> 'emitida' then raise exception 'Solo se cobran facturas emitidas.'; end if;
  select coalesce(sum(importe), 0) into v_cobrado from public.cobros where factura_id = f.id;

  if f.total > 0 then
    if v_cobrado + new.importe > f.total then
      raise exception 'Con este cobro se pagarían % € de una factura de % €.', v_cobrado + new.importe, f.total;
    end if;
    if v_cobrado + new.importe < 0 then
      raise exception 'No se puede devolver más de lo cobrado.';
    end if;
  else
    -- Abono: lo que se «cobra» es una devolución al cliente (importe negativo)
    if v_cobrado + new.importe < f.total or v_cobrado + new.importe > 0 then
      raise exception 'La devolución no cuadra con el importe del abono.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_validar_cobro on public.cobros;
create trigger trg_validar_cobro before insert or update or delete on public.cobros
  for each row execute function public.validar_cobro();

create or replace function public.actualizar_importe_cobrado()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid := coalesce(new.factura_id, old.factura_id);
begin
  perform set_config('agussolve.factura_interna', 'si', true);
  update public.facturas
     set importe_cobrado = (select coalesce(sum(importe), 0) from public.cobros where factura_id = v_id)
   where id = v_id;
  perform set_config('agussolve.factura_interna', '', true);
  return null;
end $$;

drop trigger if exists trg_importe_cobrado on public.cobros;
create trigger trg_importe_cobrado after insert or delete on public.cobros
  for each row execute function public.actualizar_importe_cobrado();

-- 9. Conciliación bancaria ----------------------------------------------------------
-- Cobro de una factura con un movimiento del banco
create or replace function public.conciliar_cobro(p_movimiento uuid, p_factura uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  m     public.movimientos_banco;
  v_id  uuid;
begin
  select * into m from public.movimientos_banco where id = p_movimiento for update;
  if not found then raise exception 'El movimiento no existe.'; end if;
  if m.estado <> 'pendiente' then raise exception 'Este movimiento ya está conciliado o ignorado.'; end if;

  insert into public.cobros (factura_id, fecha, importe, metodo, referencia, movimiento_banco_id)
  values (p_factura, m.fecha, m.importe, 'transferencia', left(m.concepto, 200), m.id)
  returning id into v_id;

  update public.movimientos_banco set estado = 'conciliado' where id = m.id;
  return v_id;
end $$;

-- Pago de una factura de proveedor con un movimiento del banco
create or replace function public.conciliar_pago(p_movimiento uuid, p_factura_recibida uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  m  public.movimientos_banco;
  fr public.facturas_recibidas;
begin
  select * into m from public.movimientos_banco where id = p_movimiento for update;
  if not found or m.estado <> 'pendiente' then raise exception 'Este movimiento ya está conciliado o ignorado.'; end if;
  select * into fr from public.facturas_recibidas where id = p_factura_recibida for update;
  if not found then raise exception 'La factura del proveedor no existe.'; end if;
  if fr.estado = 'pagada' then raise exception 'Esa factura ya está pagada.'; end if;
  if -m.importe <> fr.total then
    raise exception 'El movimiento (% €) no coincide con la factura (% €).', -m.importe, fr.total;
  end if;

  update public.facturas_recibidas
     set estado = 'pagada', fecha_pago = m.fecha, movimiento_banco_id = m.id
   where id = fr.id;
  update public.movimientos_banco set estado = 'conciliado' where id = m.id;
end $$;

-- Deshacer: borra el cobro del movimiento (o desmarca el pago) y lo deja pendiente
create or replace function public.deshacer_conciliacion(p_movimiento uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  perform set_config('agussolve.deshaciendo', 'si', true);
  delete from public.cobros where movimiento_banco_id = p_movimiento;
  perform set_config('agussolve.deshaciendo', '', true);
  update public.facturas_recibidas
     set estado = 'pendiente_pago', fecha_pago = null, movimiento_banco_id = null
   where movimiento_banco_id = p_movimiento;
  update public.movimientos_banco set estado = 'pendiente' where id = p_movimiento;
end $$;

revoke all on function public.conciliar_cobro(uuid, uuid) from public, anon;
revoke all on function public.conciliar_pago(uuid, uuid) from public, anon;
revoke all on function public.deshacer_conciliacion(uuid) from public, anon;
grant execute on function public.conciliar_cobro(uuid, uuid) to authenticated;
grant execute on function public.conciliar_pago(uuid, uuid) to authenticated;
grant execute on function public.deshacer_conciliacion(uuid) to authenticated;

-- 10. Suscripciones: generar borradores del periodo (DV7) ---------------------------
create or replace function public.facturar_suscripciones(p_hasta date default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_hasta   date := coalesce(p_hasta, privado.hoy());
  s         public.suscripciones;
  v_fin     date;
  v_paso    interval;
  v_id      uuid;
  v_n       integer := 0;
begin
  if auth.uid() is not null and not public.tiene_rol('admin', 'administracion') then
    raise exception 'Solo administración puede facturar suscripciones.' using errcode = '42501';
  end if;

  for s in
    select * from public.suscripciones
     where estado = 'activa' and proxima_facturacion <= v_hasta
       and (fecha_fin is null or proxima_facturacion <= fecha_fin)
     order by proxima_facturacion
     for update
  loop
    v_paso := case s.periodicidad when 'mensual' then interval '1 month'
                                  when 'trimestral' then interval '3 months'
                                  else interval '1 year' end;
    -- Un periodo por factura, hasta ponerse al día
    while s.proxima_facturacion <= v_hasta and (s.fecha_fin is null or s.proxima_facturacion <= s.fecha_fin) loop
      v_fin := (s.proxima_facturacion + v_paso)::date - 1;

      insert into public.facturas (empresa_id, suscripcion_id, pedido_id, fecha_operacion, forma_pago)
      values (s.empresa_id, s.id, null, s.proxima_facturacion,
              (select forma_pago_habitual from public.empresas where id = s.empresa_id))
      returning id into v_id;

      insert into public.factura_lineas (factura_id, orden, producto_id, descripcion, cantidad, precio_unitario, tipo_impuesto_id)
      values (v_id, 0, s.producto_id,
              s.descripcion || ' · del ' || to_char(s.proxima_facturacion, 'DD/MM/YYYY') || ' al ' || to_char(v_fin, 'DD/MM/YYYY'),
              s.cantidad, s.precio, s.tipo_impuesto_id);

      -- Consumos del periodo que aún no se habían facturado
      insert into public.factura_lineas (factura_id, orden, producto_id, descripcion, cantidad, precio_unitario, tipo_impuesto_id)
      select v_id, row_number() over (order by c.fecha, c.fecha_creacion), s.producto_id,
             c.concepto || ' (' || to_char(c.fecha, 'DD/MM/YYYY') || ')', c.cantidad, c.precio_unitario, s.tipo_impuesto_id
        from public.consumos c
       where c.suscripcion_id = s.id and c.factura_id is null and c.fecha <= v_fin;
      update public.consumos set factura_id = v_id
       where suscripcion_id = s.id and factura_id is null and fecha <= v_fin;

      s.proxima_facturacion := v_fin + 1;
      v_n := v_n + 1;
    end loop;

    update public.suscripciones set proxima_facturacion = s.proxima_facturacion where id = s.id;
  end loop;
  return v_n;
end $$;
revoke all on function public.facturar_suscripciones(date) from public, anon;
grant execute on function public.facturar_suscripciones(date) to authenticated;

-- 11. Vistas con estados calculados ---------------------------------------------------
create or replace view public.vista_facturas with (security_invoker = on) as
select f.*,
       e.nombre as empresa_nombre,
       f.total - f.importe_cobrado as pendiente,
       case
         when f.estado = 'borrador' then 'borrador'
         when f.tipo <> 'abono' and exists (select 1 from public.facturas a
                where a.factura_origen_id = f.id and a.tipo = 'abono' and a.estado = 'emitida') then 'anulada'
         when f.total < 0 and f.importe_cobrado = f.total then 'devuelta'
         when f.total < 0 then 'abono'
         when f.importe_cobrado >= f.total then 'cobrada'
         when f.fecha_vencimiento < privado.hoy() then 'vencida'
         when f.importe_cobrado > 0 then 'parcial'
         else 'pendiente'
       end as estado_cobro,
       case when f.estado = 'emitida' and f.total > 0 and f.importe_cobrado < f.total
                 and f.fecha_vencimiento < privado.hoy()
            then privado.hoy() - f.fecha_vencimiento else 0 end as dias_vencida,
       o.codigo as factura_origen_codigo
  from public.facturas f
  join public.empresas e on e.id = f.empresa_id
  left join public.facturas o on o.id = f.factura_origen_id;

-- Sugerencias de conciliación: importe exacto, y mejor si el concepto trae el número
create or replace view public.vista_sugerencias_conciliacion with (security_invoker = on) as
select m.id as movimiento_id, m.fecha, m.concepto, m.importe,
       vf.id as factura_id, vf.codigo, vf.empresa_nombre, vf.pendiente,
       (case when m.concepto ilike '%' || vf.codigo || '%' then 2 else 0 end
        + case when m.concepto ilike '%' || split_part(vf.empresa_nombre, ' ', 1) || '%' then 1 else 0 end) as puntuacion
  from public.movimientos_banco m
  join public.vista_facturas vf
    on vf.estado = 'emitida' and vf.pendiente = m.importe and vf.estado_cobro in ('pendiente', 'parcial', 'vencida')
 where m.estado = 'pendiente' and m.importe > 0;

-- 12. Permisos (matriz de la fase 1) ------------------------------------------------
--    tabla                     leen                                  crean                     cambian                   borran
select privado.politicas_por_rol('datos_emisor',        '{admin,comercial,administracion}', '{}',                     '{admin}',                '{}');
select privado.politicas_por_rol('series_factura',      '{admin,comercial,administracion}', '{admin}',                '{admin}',                '{}');
select privado.politicas_por_rol('facturas',            '{admin,comercial,administracion}', '{admin,administracion}', '{admin,administracion}', '{admin,administracion}');
select privado.politicas_por_rol('factura_lineas',      '{admin,comercial,administracion}', '{admin,administracion}', '{admin,administracion}', '{admin,administracion}');
select privado.politicas_por_rol('suscripciones',       '{admin,comercial,administracion}', '{admin,administracion}', '{admin,administracion}', '{}');
select privado.politicas_por_rol('consumos',            '{admin,comercial,administracion}', '{admin,administracion}', '{admin,administracion}', '{admin,administracion}');
select privado.politicas_por_rol('cobros',              '{admin,comercial,administracion}', '{admin,administracion}', '{}',                     '{admin,administracion}');
select privado.politicas_por_rol('recordatorios_cobro', '{admin,comercial,administracion}', '{admin,administracion}', '{admin,administracion}', '{}');
select privado.politicas_por_rol('movimientos_banco',   '{admin,administracion}',           '{admin,administracion}', '{admin,administracion}', '{}');
select privado.politicas_por_rol('proveedores',         '{admin,administracion}',           '{admin,administracion}', '{admin,administracion}', '{}');
select privado.politicas_por_rol('facturas_recibidas',  '{admin,administracion}',           '{admin,administracion}', '{admin,administracion}', '{}');

-- Comprobación ---------------------------------------------------------------
select codigo, anio, ultimo_numero from public.series_factura order by anio, codigo;
