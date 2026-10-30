-- ============================================================================
-- 020 · Índices de rendimiento (30/10/2026)
--
-- Solo índices nuevos: no cambia tablas, columnas, datos, permisos ni
-- comportamiento. Cada uno cubre un filtro u orden que el CRM usa de verdad
-- (se indica la pantalla) o una clave ajena sin índice, que además hace lento
-- el borrado de la fila a la que apunta.
--
-- Se puede ejecutar más de una vez (if not exists). Las tablas son pequeñas,
-- así que `create index` normal tarda milisegundos; con tablas grandes se
-- usaría `create index concurrently`, fuera de una transacción.
-- ============================================================================

-- ---------------------------------------------------------------- Ventas / CRM
-- Ficha de oportunidad: sus tareas
create index if not exists tareas_oportunidad_idx on public.tareas (oportunidad_id, fecha_vencimiento);
-- Fichas de contacto y de empresa: tareas ligadas
create index if not exists tareas_contacto_idx on public.tareas (contacto_id);
create index if not exists tareas_empresa_idx on public.tareas (empresa_id);
-- Ficha de empresa: últimas interacciones (empresa_id + fecha desc, limit 10)
create index if not exists interacciones_empresa_fecha_idx on public.interacciones (empresa_id, fecha desc);
-- Presupuestos: «solo los míos» y fichas de contacto
create index if not exists presupuestos_comercial_idx on public.presupuestos (comercial_id);
create index if not exists presupuestos_contacto_idx on public.presupuestos (contacto_id);
create index if not exists pedidos_venta_comercial_idx on public.pedidos_venta (comercial_id);
-- Borrar o desactivar un producto comprueba sus líneas
create index if not exists presupuesto_lineas_producto_idx on public.presupuesto_lineas (producto_id);
create index if not exists factura_lineas_producto_idx on public.factura_lineas (producto_id);
-- Automatizaciones: registro por oportunidad y por regla
create index if not exists registro_automatizaciones_oportunidad_idx on public.registro_automatizaciones (oportunidad_id);
create index if not exists registro_automatizaciones_regla_idx on public.registro_automatizaciones (regla_id);

-- --------------------------------------------------------- Facturación y finanzas
-- Ficha de suscripción: sus facturas
create index if not exists facturas_suscripcion_idx on public.facturas (suscripcion_id);
-- Consumos ya facturados (al anular o rectificar una factura)
create index if not exists consumos_factura_idx on public.consumos (factura_id) where factura_id is not null;
-- Suscripciones creadas desde un pedido
create index if not exists suscripciones_pedido_idx on public.suscripciones (pedido_id);
-- Gastos: lista ordenada por fecha de la factura y conciliación con el banco
create index if not exists facturas_recibidas_fecha_idx on public.facturas_recibidas (fecha_expedicion desc);
create index if not exists facturas_recibidas_movimiento_idx on public.facturas_recibidas (movimiento_banco_id) where movimiento_banco_id is not null;
-- Cobros: últimos 25 y cobrado este mes
create index if not exists cobros_fecha_idx on public.cobros (fecha desc, fecha_creacion desc);
-- Cobros: recordatorios recientes
create index if not exists recordatorios_cobro_creacion_idx on public.recordatorios_cobro (fecha_creacion desc);

-- ------------------------------------------------------------------------ RRHH
-- Resumen y horarios: fichajes de la semana (filtro por entrada)
create index if not exists fichajes_entrada_idx on public.fichajes (entrada);
-- Resumen: vacaciones pendientes o futuras
create index if not exists vacaciones_fin_idx on public.vacaciones (fecha_fin);
create index if not exists vacaciones_pendientes_idx on public.vacaciones (fecha_inicio) where estado = 'pendiente';
-- Resumen: nóminas sin firmar
create index if not exists nominas_sin_firmar_idx on public.nominas (anio desc, mes desc) where firmada_en is null;
-- Resumen y primer día: tareas de acogida pendientes
create index if not exists tareas_onboarding_pendientes_idx on public.tareas_onboarding (empleado_id) where completada = false;
-- Ficha de empleado: historial de evaluaciones
create index if not exists evaluaciones_historial_empleado_idx on public.evaluaciones_historial (empleado_id, cambiada_en desc);
-- Candidato contratado ↔ ficha de empleado
create index if not exists candidatos_empleado_idx on public.candidatos (empleado_id);
create index if not exists empleados_candidato_idx on public.empleados (candidato_id);

-- -------------------------------------------------------------------- Agente
-- Registro del agente: el admin lo ve todo ordenado por fecha (filtros por día)
create index if not exists agente_registros_fecha_idx on public.agente_registros (fecha desc);

-- Estadísticas al día para que el planificador use los índices nuevos
analyze public.tareas, public.interacciones, public.presupuestos, public.facturas, public.facturas_recibidas,
  public.cobros, public.recordatorios_cobro, public.fichajes, public.vacaciones, public.nominas,
  public.tareas_onboarding, public.evaluaciones_historial, public.agente_registros;
