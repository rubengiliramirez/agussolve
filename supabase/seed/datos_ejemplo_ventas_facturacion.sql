-- ============================================================================
-- Datos de ejemplo · Ventas, Facturación y Asistente  (OPCIONAL)
-- ----------------------------------------------------------------------------
-- Ejecútalo en el SQL Editor DESPUÉS de las migraciones 014–017.
-- Todo lo que crea lleva «[demo]» en las notas o el nombre.
--
-- Aviso: las facturas emitidas no se pueden borrar (es la regla que se
-- quiere demostrar), así que esto consume los primeros números de la serie F
-- y R del año. Si no quieres eso en tu proyecto real, no lo ejecutes.
--
-- Si ya existen los datos de ejemplo, no hace nada.
-- ============================================================================

do $$
declare
  v_hoy       date := privado.hoy();
  v_iva21     uuid := (select id from public.tipos_impuesto where nombre = 'IVA 21 %');
  v_srv_dev   uuid := (select id from public.servicios where nombre = 'Consultoría DevOps');
  v_srv_aud   uuid := (select id from public.servicios where nombre = 'Auditoría de seguridad');
  v_srv_cloud uuid := (select id from public.servicios where nombre = 'Migración Cloud');
  v_srv_auto  uuid := (select id from public.servicios where nombre = 'Automatización de procesos');
  v_srv_mant  uuid := (select id from public.servicios where nombre = 'Mantenimiento mensual');
  e_ebro uuid; e_delicias uuid; e_cierzo uuid; e_pilar uuid;
  c_ebro uuid; c_delicias uuid; c_cierzo uuid; c_pilar uuid;
  o_ebro uuid; o_cierzo uuid;
  p1 uuid; p2 uuid; p3 uuid; p4 uuid; p5 uuid; p6 uuid;
  pv_a uuid; pv_b uuid;
  f1 uuid; f2 uuid; f3 uuid; f4 uuid; ab uuid;
  cod1 text; cod2 text; cod3 text; cod4 text;
  prov1 uuid; prov2 uuid; prov3 uuid;
  fr1 uuid;
  m uuid;
  sus uuid;
begin
  if exists (select 1 from public.empresas where notas = '[demo]') then
    raise notice 'Los datos de ejemplo ya estaban cargados.';
    return;
  end if;

  -- Clientes ---------------------------------------------------------------
  insert into public.empresas (nombre, cif, sector, direccion, codigo_postal, ciudad, provincia, email_facturacion, dias_pago, notas)
  values ('Talleres Ebro S.L.', 'B50111111', 'Industria', 'Calle Mayor, 12', '50001', 'Zaragoza', 'Zaragoza', 'facturas@talleresebro.example', 30, '[demo]')
  returning id into e_ebro;
  insert into public.empresas (nombre, cif, sector, direccion, codigo_postal, ciudad, provincia, email_facturacion, dias_pago, notas)
  values ('Clínica Delicias S.L.P.', 'B50222222', 'Salud', 'Avenida de Madrid, 150', '50017', 'Zaragoza', 'Zaragoza', 'admin@clinicadelicias.example', 15, '[demo]')
  returning id into e_delicias;
  insert into public.empresas (nombre, cif, sector, direccion, codigo_postal, ciudad, provincia, email_facturacion, dias_pago, notas)
  values ('Logística Cierzo S.A.', 'A50333333', 'Logística', 'Polígono PLAZA, nave 7', '50197', 'Zaragoza', 'Zaragoza', 'pagos@cierzo.example', 60, '[demo]')
  returning id into e_cierzo;
  insert into public.empresas (nombre, cif, sector, direccion, codigo_postal, ciudad, provincia, email_facturacion, dias_pago, notas)
  values ('Panadería El Pilar', '17444444K', 'Comercio', 'Calle Alfonso I, 3', '50003', 'Zaragoza', 'Zaragoza', 'elpilar@panaderia.example', 30, '[demo]')
  returning id into e_pilar;

  insert into public.contactos (empresa_id, nombre, apellidos, cargo, email, es_principal, origen, notas) values
    (e_ebro,     'Laura',  'Gimeno Pardo', 'Gerente',       'laura.gimeno@talleresebro.example', true, 'manual', '[demo]') returning id into c_ebro;
  insert into public.contactos (empresa_id, nombre, apellidos, cargo, email, es_principal, origen, notas) values
    (e_delicias, 'Javier', 'Lasheras',     'Administración', 'javier@clinicadelicias.example', true, 'manual', '[demo]') returning id into c_delicias;
  insert into public.contactos (empresa_id, nombre, apellidos, cargo, email, es_principal, origen, notas) values
    (e_cierzo,   'Marta',  'Royo',         'Directora TI',   'marta.royo@cierzo.example', true, 'manual', '[demo]') returning id into c_cierzo;
  insert into public.contactos (empresa_id, nombre, apellidos, cargo, email, es_principal, origen, notas) values
    (e_pilar,    'Pilar',  'Aznar',        'Propietaria',    'pilar@panaderia.example', true, 'manual', '[demo]') returning id into c_pilar;

  -- Oportunidades que acabarán ganadas al aceptarse su presupuesto
  insert into public.oportunidades (titulo, nombre, empresa, email, estado, empresa_id, contacto_id, valor_estimado, probabilidad, origen)
  values ('Pipeline CI/CD [demo]', 'Laura Gimeno', 'Talleres Ebro S.L.', 'laura.gimeno@talleresebro.example',
          'negociacion', e_ebro, c_ebro, 12000, 70, 'crm')
  returning id into o_ebro;
  insert into public.oportunidades (titulo, nombre, empresa, email, estado, empresa_id, contacto_id, valor_estimado, probabilidad, origen)
  values ('Migración a la nube [demo]', 'Marta Royo', 'Logística Cierzo S.A.', 'marta.royo@cierzo.example',
          'propuesta_enviada', e_cierzo, c_cierzo, 18000, 50, 'crm')
  returning id into o_cierzo;

  -- Presupuestos -------------------------------------------------------------
  -- P1: aceptado desde el CRM → pedido A
  insert into public.presupuestos (empresa_id, contacto_id, oportunidad_id, fecha_emision, valido_hasta, condiciones, notas_internas)
  values (e_ebro, c_ebro, o_ebro, v_hoy - 60, v_hoy + 30, 'Pago por transferencia.', '[demo]') returning id into p1;
  insert into public.presupuesto_lineas (presupuesto_id, orden, tipo_linea, descripcion) values (p1, 0, 'seccion', 'Fase 1 · Análisis');
  insert into public.presupuesto_lineas (presupuesto_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (p1, 1, v_srv_dev, 'Consultoría DevOps: diseño del pipeline', 1, 12000);
  insert into public.presupuesto_lineas (presupuesto_id, orden, tipo_linea, descripcion) values (p1, 2, 'nota', 'Incluye dos sesiones de formación.');
  update public.presupuestos set estado = 'enviado' where id = p1;
  perform public.aceptar_presupuesto_interno(p1, 'Laura Gimeno (por correo)');
  select id into pv_a from public.pedidos_venta where presupuesto_id = p1;
  -- El pedido A es de hace casi dos meses (así la fecha de la operación va antes que la de la factura)
  perform set_config('agussolve.pedido_interno', 'si', true);
  update public.pedidos_venta set fecha = v_hoy - 55 where id = pv_a;
  perform set_config('agussolve.pedido_interno', '', true);

  -- P2: aceptado por el cliente desde el enlace público → pedido B
  insert into public.presupuestos (empresa_id, contacto_id, oportunidad_id, fecha_emision, valido_hasta, notas_internas)
  values (e_cierzo, c_cierzo, o_cierzo, v_hoy - 20, v_hoy + 10, '[demo]') returning id into p2;
  insert into public.presupuesto_lineas (presupuesto_id, orden, producto_id, descripcion, cantidad, precio_unitario, descuento_pct)
  values (p2, 0, v_srv_cloud, 'Migración Cloud a AWS', 1, 18000, 10);
  update public.presupuestos set estado = 'enviado' where id = p2;
  perform public.aceptar_presupuesto(
    (select token_publico from public.presupuestos where id = p2),
    'Marta Royo', '25111111X',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60"><path d="M10 40 C 40 10, 60 50, 90 30 S 150 20, 190 35" fill="none" stroke="black"/></svg>',
    '127.0.0.1', 'datos de ejemplo');
  select id into pv_b from public.pedidos_venta where presupuesto_id = p2;
  perform set_config('agussolve.pedido_interno', 'si', true);
  update public.pedidos_venta set fecha = v_hoy - 10 where id = pv_b;
  perform set_config('agussolve.pedido_interno', '', true);

  -- P3: enviado y en plazo
  insert into public.presupuestos (empresa_id, contacto_id, valido_hasta, notas_internas)
  values (e_delicias, c_delicias, v_hoy + 20, '[demo]') returning id into p3;
  insert into public.presupuesto_lineas (presupuesto_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (p3, 0, v_srv_aud, 'Auditoría de seguridad ISO 27001', 1, 6000);
  update public.presupuestos set estado = 'enviado' where id = p3;

  -- P4: enviado y caducado (se fuerza la fecha solo en los datos de ejemplo)
  insert into public.presupuestos (empresa_id, contacto_id, fecha_emision, valido_hasta, notas_internas)
  values (e_pilar, c_pilar, v_hoy - 50, v_hoy + 1, '[demo]') returning id into p4;
  insert into public.presupuesto_lineas (presupuesto_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (p4, 0, v_srv_auto, 'Automatización de pedidos', 1, 2500);
  update public.presupuestos set estado = 'enviado' where id = p4;
  perform set_config('agussolve.presupuesto_interno', 'si', true);
  update public.presupuestos set valido_hasta = v_hoy - 20, enviado_en = now() - interval '50 days' where id = p4;
  perform set_config('agussolve.presupuesto_interno', '', true);

  -- P5: rechazado
  insert into public.presupuestos (empresa_id, valido_hasta, notas_internas) values (e_delicias, v_hoy + 15, '[demo]') returning id into p5;
  insert into public.presupuesto_lineas (presupuesto_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (p5, 0, v_srv_mant, 'Mantenimiento mensual', 12, 450);
  update public.presupuestos set estado = 'enviado' where id = p5;
  update public.presupuestos set estado = 'rechazado', motivo_rechazo = 'Lo harán con su proveedor actual.' where id = p5;

  -- P6: borrador
  insert into public.presupuestos (empresa_id, contacto_id, valido_hasta, notas_internas) values (e_ebro, c_ebro, v_hoy + 30, '[demo]') returning id into p6;
  insert into public.presupuesto_lineas (presupuesto_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (p6, 0, v_srv_dev, 'Horas de soporte DevOps', 20, 75);

  -- Facturas (se emiten por orden de fecha) ----------------------------------
  -- F1: pedido A completo, cobrada por banco
  f1 := public.facturar_pedido(pv_a, 100);
  update public.facturas set fecha_expedicion = v_hoy - 45 where id = f1;
  cod1 := public.emitir_factura(f1);

  -- F2: factura suelta, vencida y sin cobrar
  insert into public.facturas (empresa_id, fecha_expedicion, notas) values (e_pilar, v_hoy - 40, '[demo]') returning id into f2;
  insert into public.factura_lineas (factura_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (f2, 0, v_srv_auto, 'Puesta en marcha de la tienda online', 1, 800);
  cod2 := public.emitir_factura(f2);

  -- F3: emitida con un error y anulada con un abono
  insert into public.facturas (empresa_id, fecha_expedicion, notas) values (e_delicias, v_hoy - 20, '[demo]') returning id into f3;
  insert into public.factura_lineas (factura_id, orden, producto_id, descripcion, cantidad, precio_unitario)
  values (f3, 0, v_srv_aud, 'Auditoría de seguridad (importe erróneo)', 1, 9000);
  cod3 := public.emitir_factura(f3);
  ab := public.crear_rectificativa(f3, 'abono', 'Importe erróneo: se anula la factura completa.');
  update public.facturas set fecha_expedicion = v_hoy - 15 where id = ab;
  perform public.emitir_factura(ab);

  -- F4: anticipo del 50 % del pedido B, cobrado a medias
  f4 := public.facturar_pedido(pv_b, 50);
  update public.facturas set fecha_expedicion = v_hoy - 5 where id = f4;
  cod4 := public.emitir_factura(f4);
  insert into public.cobros (factura_id, fecha, importe, metodo, referencia, notas)
  values (f4, v_hoy - 2, round((select total from public.facturas where id = f4) / 2, 2), 'transferencia', 'Primer pago', '[demo]');

  -- Suscripción con consumos → un borrador para revisar y emitir
  insert into public.suscripciones (empresa_id, contacto_id, producto_id, descripcion, precio, tipo_impuesto_id,
                                    periodicidad, fecha_inicio, proxima_facturacion)
  values (e_ebro, c_ebro, v_srv_mant, 'Mantenimiento mensual de la plataforma', 450, v_iva21,
          'mensual', v_hoy - 1, v_hoy - 1)
  returning id into sus;
  insert into public.consumos (suscripcion_id, fecha, concepto, cantidad, precio_unitario) values
    (sus, v_hoy - 1, 'Horas extra de soporte', 3, 60),
    (sus, v_hoy,     'Restauración de copia de seguridad', 1, 90);
  perform public.facturar_suscripciones(v_hoy);

  -- Proveedores y gastos ------------------------------------------------------
  insert into public.proveedores (nombre, nif, email, categoria_gasto, notas)
  values ('Nube Ibérica S.L.', 'B99000001', 'facturas@nubeiberica.example', 'Infraestructura', '[demo]') returning id into prov1;
  insert into public.proveedores (nombre, nif, email, categoria_gasto, notas)
  values ('Oficinas Coso S.L.', 'B99000002', 'alquiler@oficinascoso.example', 'Alquiler', '[demo]') returning id into prov2;
  insert into public.proveedores (nombre, nif, email, categoria_gasto, notas)
  values ('Papelería Delicias', '17999999Z', 'tienda@papeleria.example', 'Material de oficina', '[demo]') returning id into prov3;

  insert into public.facturas_recibidas (proveedor_id, numero_proveedor, fecha_expedicion, fecha_vencimiento, concepto,
                                         base_imponible, cuota_iva, total, categoria_gasto, estado)
  values (prov1, 'NI-2026-0915', v_hoy - 30, v_hoy - 15, 'Servidores en la nube', 600, 126, 726, 'Infraestructura', 'pendiente_pago')
  returning id into fr1;
  insert into public.facturas_recibidas (proveedor_id, numero_proveedor, fecha_expedicion, fecha_vencimiento, concepto,
                                         base_imponible, cuota_iva, total, categoria_gasto, estado)
  values (prov2, 'A-118', v_hoy - 10, v_hoy + 5, 'Alquiler de la oficina', 1200, 252, 1452, 'Alquiler', 'pendiente_pago'),
         (prov3, '2026/431', v_hoy - 3, null, 'Tóner y papel', 45.50, 9.56, 55.06, 'Material de oficina', 'pendiente_revision');

  -- Movimientos del banco -----------------------------------------------------
  insert into public.movimientos_banco (fecha, concepto, importe, referencia, lote, huella_fila) values
    (v_hoy - 30, 'TRANSF TALLERES EBRO ' || cod1, (select total from public.facturas where id = f1), 'TR-001', 'demo.csv', 'demo-1')
  returning id into m;
  perform public.conciliar_cobro(m, f1);

  insert into public.movimientos_banco (fecha, concepto, importe, referencia, lote, huella_fila) values
    (v_hoy - 14, 'RECIBO NUBE IBERICA NI-2026-0915', -726, 'RC-002', 'demo.csv', 'demo-2')
  returning id into m;
  perform public.conciliar_pago(m, fr1);

  insert into public.movimientos_banco (fecha, concepto, importe, referencia, lote, huella_fila) values
    (v_hoy - 2,  'TRANSF PANADERIA EL PILAR FRA ' || cod2, (select total from public.facturas where id = f2), 'TR-003', 'demo.csv', 'demo-3'),
    (v_hoy - 12, 'COMISION MANTENIMIENTO CUENTA', -12, 'CM-004', 'demo.csv', 'demo-4'),
    (v_hoy - 9,  'TARJETA GASOLINERA', -64.20, 'TJ-005', 'demo.csv', 'demo-5'),
    (v_hoy - 7,  'TARJETA RESTAURANTE COMIDA CLIENTE', -48.90, 'TJ-006', 'demo.csv', 'demo-6'),
    (v_hoy - 6,  'TRANSF RECIBIDA SIN CONCEPTO', 150, 'TR-007', 'demo.csv', 'demo-7'),
    (v_hoy - 4,  'CUOTA SEGURIDAD SOCIAL', -1320.40, 'SS-008', 'demo.csv', 'demo-8'),
    (v_hoy - 3,  'RECIBO LUZ', -142.15, 'RC-009', 'demo.csv', 'demo-9'),
    (v_hoy - 1,  'RECIBO TELEFONO', -59.90, 'RC-010', 'demo.csv', 'demo-10');

  -- Recordatorio preparado para la factura vencida (no se envía: DV8)
  insert into public.recordatorios_cobro (factura_id, nivel, programado_para, asunto, cuerpo, origen)
  values (f2, 1, v_hoy, 'Recordatorio: factura ' || cod2 || ' pendiente',
          'Hola, Pilar: te recordamos que la factura ' || cod2 || ' venció hace unos días. Si ya la has pagado, ignora este mensaje. Gracias.',
          'regla');

  -- Asistente: un correo para analizar y una puntuación de lead
  insert into public.correos_entrantes (remitente, asunto, cuerpo, origen)
  values ('compras@hotelaljaferia.example', 'Presupuesto para migrar nuestro sistema de reservas',
          'Buenos días: somos un hotel de 80 habitaciones y queremos llevar el sistema de reservas a la nube antes de marzo. ¿Podéis enviarnos un presupuesto? Gracias.',
          'pegado');
  insert into public.puntuaciones_lead (oportunidad_id, puntuacion, motivo, metodo)
  values (o_cierzo, 85, 'Presupuesto aceptado y empresa con volumen alto.', 'reglas');

  raise notice 'Datos de ejemplo cargados: facturas %, %, %, %.', cod1, cod2, cod3, cod4;
end $$;

-- Comprobación ---------------------------------------------------------------
select codigo, tipo, estado_cobro, total, importe_cobrado
  from public.vista_facturas where estado = 'emitida' order by registrada_en;
