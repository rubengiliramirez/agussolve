-- ============================================================================
-- 018 · El enlace público del presupuesto enseña quién lo emite
-- ----------------------------------------------------------------------------
-- La página /presupuesto/[token] la abre el cliente sin sesión, y RLS no le
-- deja leer datos_emisor. Se añaden a lo que devuelve presupuesto_publico()
-- (solo los datos que se imprimirían en el documento).
-- Se puede ejecutar varias veces.
-- ============================================================================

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
    'emisor', (select jsonb_build_object(
                 'razon_social', d.razon_social, 'nif', d.nif, 'direccion', d.direccion,
                 'codigo_postal', d.codigo_postal, 'ciudad', d.ciudad, 'email', d.email, 'telefono', d.telefono)
               from public.datos_emisor d where d.id = 1),
    'cliente', jsonb_build_object('nombre', e.nombre, 'cif', e.cif, 'direccion', e.direccion,
                                  'codigo_postal', e.codigo_postal, 'ciudad', e.ciudad),
    'contacto', case when c.id is null then null else jsonb_build_object('nombre', trim(c.nombre || ' ' || coalesce(c.apellidos, ''))) end,
    'aceptado', (select jsonb_build_object('nombre', a.firmante_nombre, 'fecha', a.aceptado_en)
                   from public.aceptaciones a where a.presupuesto_id = p.id),
    'motivo_rechazo', case when p.estado = 'rechazado' then p.motivo_rechazo end,
    'lineas', coalesce((select jsonb_agg(jsonb_build_object(
                 'tipo', l.tipo_linea, 'descripcion', l.descripcion, 'cantidad', l.cantidad,
                 'precio_unitario', l.precio_unitario, 'descuento_pct', l.descuento_pct,
                 'porcentaje_impuesto', l.porcentaje_impuesto, 'base', l.base, 'cuota', l.cuota)
                 order by l.orden, l.fecha_creacion)
               from public.presupuesto_lineas l where l.presupuesto_id = p.id), '[]'::jsonb)
  )
  from public.presupuestos p
  join public.empresas e on e.id = p.empresa_id
  left join public.contactos c on c.id = p.contacto_id
  -- Un borrador no se enseña: el enlace solo vale desde que se envía
  where p.token_publico = p_token and p.estado <> 'borrador';
$$;

revoke all on function public.presupuesto_publico(uuid) from public;
grant execute on function public.presupuesto_publico(uuid) to anon, authenticated;

-- Comprobación: debe salir el nombre del emisor de un presupuesto enviado
select (public.presupuesto_publico(token_publico) -> 'emisor' ->> 'razon_social') as emisor
  from public.presupuestos where estado <> 'borrador' limit 1;
