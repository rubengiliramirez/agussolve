import { hoyMadrid } from '@/lib/formato';
import { aCsv, BOM_UTF8, TIPOS_EXPORTACION, TRAMOS_DEUDA, type ColumnaCsv } from '@/lib/informes';
import { sesionActual, tieneRol } from '@/lib/sesion';
import type { Cobro, FacturaRecibida, FacturaVista, MovimientoBanco } from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO } from '@/types/ventas';

/**
 * Exportaciones en CSV para Excel (fase 6). Solo admin y administración
 * (y RLS lo vuelve a comprobar en cada tabla). Se genera al pedirlo con los
 * datos del periodo elegido: no se guarda ningún archivo.
 *
 *   /api/exportar?tipo=facturas-emitidas&desde=2026-01-01&hasta=2026-12-31
 */

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
type Tipo = keyof typeof TIPOS_EXPORTACION;

const ESTADO_COBRO_TEXTO: Record<string, string> = {
  pendiente: 'Pendiente', parcial: 'Cobro parcial', cobrada: 'Cobrada', vencida: 'Vencida',
  anulada: 'Anulada', abono: 'Abono', devuelta: 'Devuelto', borrador: 'Borrador',
};

export async function GET(request: Request) {
  const { supabase, perfil } = await sesionActual();
  if (!tieneRol(perfil, 'admin', 'administracion')) {
    return new Response('Solo administración puede exportar datos.', { status: 403 });
  }

  const url = new URL(request.url);
  const tipo = url.searchParams.get('tipo') as Tipo | null;
  const desde = url.searchParams.get('desde') ?? '';
  const hasta = url.searchParams.get('hasta') ?? '';
  if (!tipo || !(tipo in TIPOS_EXPORTACION)) return new Response('Tipo de exportación no válido.', { status: 400 });
  if (!FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) {
    return new Response('Revisa las fechas: «desde» tiene que ser anterior a «hasta».', { status: 400 });
  }

  let csv: string;
  if (tipo === 'facturas-emitidas') {
    const { data, error } = await supabase.from('vista_facturas').select('*')
      .eq('estado', 'emitida').gte('fecha_expedicion', desde).lte('fecha_expedicion', hasta)
      .order('num_registro');
    if (error) return new Response('No se pudieron leer las facturas.', { status: 500 });
    const cols: ColumnaCsv<FacturaVista>[] = [
      { titulo: 'Fecha', valor: (f) => f.fecha_expedicion, tipo: 'fecha' },
      { titulo: 'Número', valor: (f) => f.codigo },
      { titulo: 'Tipo', valor: (f) => ({ ordinaria: 'Factura', rectificativa: 'Rectificativa', abono: 'Abono' })[f.tipo] },
      { titulo: 'Rectifica a', valor: (f) => f.factura_origen_codigo },
      { titulo: 'Cliente', valor: (f) => f.empresa_nombre },
      { titulo: 'NIF', valor: (f) => (f.receptor as Record<string, string | null> | null)?.nif ?? null },
      { titulo: 'Base imponible', valor: (f) => f.base_imponible, tipo: 'importe' },
      { titulo: 'IVA', valor: (f) => f.cuota_impuestos, tipo: 'importe' },
      { titulo: 'Total', valor: (f) => f.total, tipo: 'importe' },
      { titulo: 'Cobrado', valor: (f) => f.importe_cobrado, tipo: 'importe' },
      { titulo: 'Pendiente', valor: (f) => f.pendiente, tipo: 'importe' },
      { titulo: 'Vencimiento', valor: (f) => f.fecha_vencimiento, tipo: 'fecha' },
      { titulo: 'Estado', valor: (f) => ESTADO_COBRO_TEXTO[f.estado_cobro] ?? f.estado_cobro },
      { titulo: 'Huella', valor: (f) => f.huella },
    ];
    csv = aCsv(cols, (data ?? []) as FacturaVista[]);
  } else if (tipo === 'facturas-recibidas') {
    const [{ data, error }, { data: proveedores }] = await Promise.all([
      supabase.from('facturas_recibidas').select('*').gte('fecha_expedicion', desde).lte('fecha_expedicion', hasta).order('fecha_expedicion'),
      supabase.from('proveedores').select('id, nombre, nif'),
    ]);
    if (error) return new Response('No se pudieron leer los gastos.', { status: 500 });
    const prov = new Map(((proveedores ?? []) as Array<{ id: string; nombre: string; nif: string | null }>).map((x) => [x.id, x]));
    const cols: ColumnaCsv<FacturaRecibida>[] = [
      { titulo: 'Fecha', valor: (g) => g.fecha_expedicion, tipo: 'fecha' },
      { titulo: 'Proveedor', valor: (g) => prov.get(g.proveedor_id)?.nombre },
      { titulo: 'NIF', valor: (g) => prov.get(g.proveedor_id)?.nif },
      { titulo: 'Número', valor: (g) => g.numero_proveedor },
      { titulo: 'Concepto', valor: (g) => g.concepto },
      { titulo: 'Categoría', valor: (g) => g.categoria_gasto },
      { titulo: 'Base imponible', valor: (g) => g.base_imponible, tipo: 'importe' },
      { titulo: 'IVA', valor: (g) => g.cuota_iva, tipo: 'importe' },
      { titulo: 'Retención', valor: (g) => g.retencion, tipo: 'importe' },
      { titulo: 'Total', valor: (g) => g.total, tipo: 'importe' },
      { titulo: 'Vencimiento', valor: (g) => g.fecha_vencimiento, tipo: 'fecha' },
      { titulo: 'Estado', valor: (g) => ({ pendiente_revision: 'Por revisar', pendiente_pago: 'Por pagar', pagada: 'Pagada' })[g.estado] },
      { titulo: 'Fecha de pago', valor: (g) => g.fecha_pago, tipo: 'fecha' },
    ];
    csv = aCsv(cols, (data ?? []) as FacturaRecibida[]);
  } else if (tipo === 'cobros') {
    const { data, error } = await supabase.from('cobros').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha');
    if (error) return new Response('No se pudieron leer los cobros.', { status: 500 });
    const cobros = (data ?? []) as Cobro[];
    const ids = [...new Set(cobros.map((c) => c.factura_id))];
    const { data: facturas } = ids.length
      ? await supabase.from('vista_facturas').select('id, codigo, empresa_nombre').in('id', ids)
      : { data: [] };
    const fact = new Map(((facturas ?? []) as Array<{ id: string; codigo: string; empresa_nombre: string }>).map((f) => [f.id, f]));
    const cols: ColumnaCsv<Cobro>[] = [
      { titulo: 'Fecha', valor: (c) => c.fecha, tipo: 'fecha' },
      { titulo: 'Factura', valor: (c) => fact.get(c.factura_id)?.codigo },
      { titulo: 'Cliente', valor: (c) => fact.get(c.factura_id)?.empresa_nombre },
      { titulo: 'Importe', valor: (c) => c.importe, tipo: 'importe' },
      { titulo: 'Forma de pago', valor: (c) => ETIQUETAS_FORMA_PAGO[c.metodo] },
      { titulo: 'Referencia', valor: (c) => c.referencia },
      { titulo: 'Desde el banco', valor: (c) => (c.movimiento_banco_id ? 'Sí' : 'No') },
    ];
    csv = aCsv(cols, cobros);
  } else if (tipo === 'movimientos-banco') {
    const { data, error } = await supabase.from('movimientos_banco').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha');
    if (error) return new Response('No se pudieron leer los movimientos.', { status: 500 });
    const cols: ColumnaCsv<MovimientoBanco>[] = [
      { titulo: 'Fecha', valor: (m) => m.fecha, tipo: 'fecha' },
      { titulo: 'Concepto', valor: (m) => m.concepto },
      { titulo: 'Referencia', valor: (m) => m.referencia },
      { titulo: 'Importe', valor: (m) => m.importe, tipo: 'importe' },
      { titulo: 'Estado', valor: (m) => ({ pendiente: 'Por conciliar', conciliado: 'Conciliado', ignorado: 'No es de una factura' })[m.estado] },
      { titulo: 'Extracto', valor: (m) => m.lote },
    ];
    csv = aCsv(cols, (data ?? []) as MovimientoBanco[]);
  } else {
    // Deuda: foto de hoy (las fechas no aplican)
    const { data, error } = await supabase.from('vista_antiguedad_deuda').select('*').order('dias', { ascending: false });
    if (error) return new Response('No se pudo leer la deuda.', { status: 500 });
    type Deuda = { codigo: string; empresa_nombre: string; fecha_vencimiento: string; dias: number; tramo: string; pendiente: number };
    const cols: ColumnaCsv<Deuda>[] = [
      { titulo: 'Factura', valor: (d) => d.codigo },
      { titulo: 'Cliente', valor: (d) => d.empresa_nombre },
      { titulo: 'Vencimiento', valor: (d) => d.fecha_vencimiento, tipo: 'fecha' },
      { titulo: 'Días de retraso', valor: (d) => d.dias },
      { titulo: 'Tramo', valor: (d) => TRAMOS_DEUDA.find((t) => t.clave === d.tramo)?.titulo ?? d.tramo },
      { titulo: 'Pendiente', valor: (d) => d.pendiente, tipo: 'importe' },
    ];
    csv = aCsv(cols, (data ?? []) as Deuda[]);
  }

  const nombre = tipo === 'deuda' ? `agussolve-deuda-${hoyMadrid()}.csv` : `agussolve-${tipo}-${desde}_${hasta}.csv`;
  const texto = new TextEncoder().encode(csv);
  const cuerpo = new Uint8Array(BOM_UTF8.length + texto.length);
  cuerpo.set(BOM_UTF8);
  cuerpo.set(texto, BOM_UTF8.length);
  return new Response(cuerpo, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
