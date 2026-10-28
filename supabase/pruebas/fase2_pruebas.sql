-- ============================================================================
-- Pruebas de la fase 2 (Ventas, Facturación y Asistente: base de datos)
-- ----------------------------------------------------------------------------
-- Se ejecutan en el SQL Editor de Supabase, PRUEBA A PRUEBA: copia una sola
-- prueba en una pestaña nueva y pulsa Run. Necesitan los datos de ejemplo.
--
-- Las pruebas 2 a 6 terminan A PROPÓSITO con un mensaje en rojo «ERROR:
-- RESULTADO …». Así Postgres deshace todo lo que ha hecho la prueba (no deja
-- cambios) y el resultado se ve en el propio mensaje.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- PRUEBA 1a · Estados calculados
--    Esperado: 5 filas → cobrada, vencida, anulada, abono, parcial.
-- ---------------------------------------------------------------------------
select codigo, tipo, estado_cobro, total, importe_cobrado, pendiente
  from vista_facturas where estado = 'emitida' order by num_registro;


-- ---------------------------------------------------------------------------
-- PRUEBA 1b · La cadena de huellas está bien
--    Esperado: 5 filas, todas con correcta = true.
-- ---------------------------------------------------------------------------
select * from comprobar_cadena();


-- ---------------------------------------------------------------------------
-- PRUEBA 2 · Tocar a mano una factura emitida rompe «Comprobar cadena»
--    Esperado: ERROR: RESULTADO: F2026-0002 → Los datos no coinciden con su
--    huella: la factura se ha modificado.
-- ---------------------------------------------------------------------------
do $$
declare v text;
begin
  -- Sin desactivar el trigger, ni el dueño de la base de datos podría hacerlo
  alter table public.facturas disable trigger trg_proteger_factura;
  update public.facturas set total = total - 100
   where id = (select id from public.facturas where estado = 'emitida' order by num_registro limit 1 offset 1);
  alter table public.facturas enable trigger trg_proteger_factura;

  select string_agg(codigo || ' → ' || motivo, ' | ') into v
    from public.comprobar_cadena() where not correcta;
  raise exception 'RESULTADO: %', coalesce(v, 'la cadena sigue bien (¡no debería!)');
end $$;


-- ---------------------------------------------------------------------------
-- PRUEBA 3a · Una factura emitida no se modifica
--    Esperado: ERROR: La factura F2026-000x ya está emitida y no se puede modificar.
-- ---------------------------------------------------------------------------
update facturas set total = 1 where estado = 'emitida';


-- ---------------------------------------------------------------------------
-- PRUEBA 3b · Una factura emitida no se borra
--    Esperado: ERROR: Una factura emitida no se borra. Emite una rectificativa o un abono.
-- ---------------------------------------------------------------------------
delete from facturas where estado = 'emitida';


-- ---------------------------------------------------------------------------
-- PRUEBA 4 · Aceptación pública → pedido automático
--    Actúa como un cliente sin sesión (rol «anon») que solo tiene el enlace.
--    Esperado: ERROR: RESULTADO: anon ve 0 presupuestos | aceptado → pedido PV2026-000xx
-- ---------------------------------------------------------------------------
do $$
declare
  v_token  uuid;
  v_ve     bigint;
  v_r      jsonb;
  v_estado text;
begin
  select token_publico into v_token from public.presupuestos
   where estado = 'enviado' and valido_hasta >= privado.hoy() limit 1;
  if v_token is null then raise exception 'RESULTADO: no hay presupuestos enviados en plazo (¿cargaste los datos de ejemplo?)'; end if;

  set local role anon;
  select count(*) into v_ve from public.presupuestos;          -- sin sesión no ve ninguno
  v_r := public.aceptar_presupuesto(v_token, 'Cliente de prueba', null,
           '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L10 10"/></svg>');
  reset role;

  select estado into v_estado from public.presupuestos where token_publico = v_token;
  raise exception 'RESULTADO: anon ve % presupuestos | % → pedido %', v_ve, v_estado, v_r->>'pedido';
end $$;


-- ---------------------------------------------------------------------------
-- PRUEBA 5 · Un comercial no ve RRHH ajeno, ni el banco ni los proveedores
--    Cambia CORREO_DE_UN_COMERCIAL por el correo de una cuenta comercial tuya.
--    Esperado: fichas y nóminas = solo las suyas (0 o 1), candidatos 0,
--    banco 0, proveedores 0 y facturas > 0 (las ve, sin poder cambiarlas).
-- ---------------------------------------------------------------------------
do $$
declare
  v_id uuid := (select id from public.perfiles where email = 'CORREO_DE_UN_COMERCIAL');
  v text;
begin
  if v_id is null then raise exception 'RESULTADO: no encuentro ese correo en perfiles'; end if;
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  set local role authenticated;
  select format('rol %s | fichas %s | nóminas %s | candidatos %s | banco %s | proveedores %s | facturas %s',
                public.mi_rol(),
                (select count(*) from public.empleados), (select count(*) from public.nominas),
                (select count(*) from public.candidatos), (select count(*) from public.movimientos_banco),
                (select count(*) from public.proveedores), (select count(*) from public.facturas))
    into v;
  reset role;
  raise exception 'RESULTADO: %', v;
end $$;


-- ---------------------------------------------------------------------------
-- PRUEBA 6 · El agente no puede registrar una escritura sin confirmación
--    Cambia CORREO_DE_UNA_CUENTA por el correo de cualquier cuenta activa.
--    Esperado: ERROR: Esta escritura no se ha confirmado: el agente no puede ejecutarla.
-- ---------------------------------------------------------------------------
do $$
declare
  v_id uuid := (select id from public.perfiles where email = 'CORREO_DE_UNA_CUENTA');
  v_propuesta uuid;
begin
  if v_id is null then raise exception 'RESULTADO: no encuentro ese correo en perfiles'; end if;
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  set local role authenticated;
  insert into public.agente_registros (tipo, herramienta, estado)
  values ('escritura', 'crear_tarea', 'propuesta') returning id into v_propuesta;
  -- Intenta registrar la ejecución sin que el usuario haya confirmado:
  insert into public.agente_registros (tipo, herramienta, estado, registro_origen_id)
  values ('escritura', 'crear_tarea', 'ejecutada', v_propuesta);
  raise exception 'RESULTADO: se ha registrado sin confirmar (¡no debería!)';
end $$;
