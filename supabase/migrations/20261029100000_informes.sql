-- =============================================================================
-- 019 · Informes de ventas y de finanzas (fase 6)
--
-- Solo vistas de lectura, con security_invoker: cada persona ve lo que su
-- rol puede leer en las tablas de debajo (RLS). Un comercial ve las ventas;
-- el IVA soportado y los gastos solo los ven admin y administración.
--
-- Idempotente: se puede ejecutar más de una vez.
-- =============================================================================

-- 1. Ventas: una fila por factura emitida, con su mes, su trimestre y su comercial.
--    Las rectificativas y los abonos van en negativo, así las sumas son ventas netas.
create or replace view public.vista_informe_facturas with (security_invoker = on) as
select f.id,
       f.codigo,
       f.tipo,
       f.fecha_expedicion,
       to_char(f.fecha_expedicion, 'YYYY-MM')            as mes,
       extract(year from f.fecha_expedicion)::int         as anio,
       extract(quarter from f.fecha_expedicion)::int      as trimestre,
       f.empresa_id,
       e.nombre                                           as empresa_nombre,
       pv.comercial_id,
       pf.nombre_completo                                 as comercial_nombre,
       f.base_imponible,
       f.cuota_impuestos,
       f.total,
       f.importe_cobrado
  from public.facturas f
  join public.empresas e       on e.id = f.empresa_id
  left join public.pedidos_venta pv on pv.id = f.pedido_id
  left join public.perfiles pf on pf.id = pv.comercial_id
 where f.estado = 'emitida';

-- 2. Embudo: cada presupuesto y hasta dónde ha llegado (enviado → aceptado → facturado → cobrado).
--    Importes con IVA en las cuatro columnas, para poder compararlos.
create or replace view public.vista_informe_embudo with (security_invoker = on) as
select pr.id,
       pr.numero,
       pr.fecha_emision,
       extract(year from pr.fecha_emision)::int           as anio,
       pr.comercial_id,
       pf.nombre_completo                                 as comercial_nombre,
       pr.estado,
       pr.total,
       pr.estado <> 'borrador'                            as enviado,
       pv.id is not null                                  as aceptado,
       coalesce(pv.importe_facturado, 0)                  as facturado,
       coalesce((select sum(f.importe_cobrado) from public.facturas f
                  where f.pedido_id = pv.id and f.estado = 'emitida'), 0) as cobrado
  from public.presupuestos pr
  left join public.pedidos_venta pv on pv.presupuesto_id = pr.id
  left join public.perfiles pf on pf.id = pr.comercial_id;

-- 3. Antigüedad de la deuda: lo que falta por cobrar, por tramos de retraso
create or replace view public.vista_antiguedad_deuda with (security_invoker = on) as
select vf.id,
       vf.codigo,
       vf.empresa_id,
       vf.empresa_nombre,
       vf.fecha_vencimiento,
       vf.pendiente,
       greatest(privado.hoy() - vf.fecha_vencimiento, 0)  as dias,
       case
         when vf.fecha_vencimiento >= privado.hoy()             then 'al_dia'
         when privado.hoy() - vf.fecha_vencimiento <= 30        then '1_30'
         when privado.hoy() - vf.fecha_vencimiento <= 60        then '31_60'
         when privado.hoy() - vf.fecha_vencimiento <= 90        then '61_90'
         else 'mas_90'
       end                                                as tramo
  from public.vista_facturas vf
 where vf.estado_cobro in ('pendiente', 'parcial', 'vencida');

-- 4. IVA por trimestre (referencia para el modelo 303; no es una presentación).
--    Repercutido: líneas de las facturas emitidas, por tipo de IVA.
--    Soportado: facturas de proveedor ya revisadas (las «por revisar» no cuentan).
create or replace view public.vista_iva_trimestral with (security_invoker = on) as
with repercutido as (
  select extract(year from f.fecha_expedicion)::int    as anio,
         extract(quarter from f.fecha_expedicion)::int as trimestre,
         l.porcentaje_impuesto                         as porcentaje,
         sum(l.base)                                   as base,
         sum(l.cuota)                                  as cuota
    from public.facturas f
    join public.factura_lineas l on l.factura_id = f.id and l.tipo_linea = 'producto'
   where f.estado = 'emitida'
   group by 1, 2, 3
), soportado as (
  select extract(year from fr.fecha_expedicion)::int    as anio,
         extract(quarter from fr.fecha_expedicion)::int as trimestre,
         sum(fr.base_imponible)                         as base,
         sum(fr.cuota_iva)                              as cuota,
         sum(fr.retencion)                              as retencion
    from public.facturas_recibidas fr
   where fr.estado <> 'pendiente_revision'
   group by 1, 2
)
select 'repercutido'::text as tipo, anio, trimestre, porcentaje, base, cuota, 0::numeric(12,2) as retencion from repercutido
union all
select 'soportado'::text, anio, trimestre, null::numeric, base, cuota, retencion from soportado;

-- Los anónimos no tienen nada que leer aquí
revoke all on public.vista_informe_facturas, public.vista_informe_embudo,
              public.vista_antiguedad_deuda, public.vista_iva_trimestral from anon;
grant select on public.vista_informe_facturas, public.vista_informe_embudo,
                public.vista_antiguedad_deuda, public.vista_iva_trimestral to authenticated;

-- Comprobación -----------------------------------------------------------------
select 'vista_informe_facturas' as vista, count(*) from public.vista_informe_facturas
union all select 'vista_informe_embudo', count(*) from public.vista_informe_embudo
union all select 'vista_antiguedad_deuda', count(*) from public.vista_antiguedad_deuda
union all select 'vista_iva_trimestral', count(*) from public.vista_iva_trimestral;
