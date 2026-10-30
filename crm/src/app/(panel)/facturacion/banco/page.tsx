import Link from 'next/link';

import {
  conciliar, conciliarManual, deshacerConciliacion, importarExtracto, marcarMovimiento,
} from '@/app/actions/finanzas';
import { Filtros, Indicador } from '@/components/facturacion/Indicador';
import { FormularioModal } from '@/components/FormularioModal';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { Buscador } from '@/components/ventas/Buscador';
import {
  CabeceraPagina, ChipEstado, claseTh, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio,
} from '@/components/ui';
import { ESTADO_MOVIMIENTO } from '@/lib/finanzas';
import { fecha, fechaYHora, importe } from '@/lib/formato';
import { clienteSupabase, comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import type { FacturaRecibida, FacturaVista, MovimientoBanco } from '@/types/facturacion';

export const dynamic = 'force-dynamic';

const FILTROS = [
  { valor: '', titulo: 'Por conciliar' },
  { valor: 'conciliado', titulo: 'Conciliados' },
  { valor: 'ignorado', titulo: 'No son de una factura' },
  { valor: 'todos', titulo: 'Todos' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];

type Doc = { id: string; texto: string; detalle: string; importe: number; href: string };

/**
 * Banco: se importa el extracto (CSV) y cada movimiento se empareja con su
 * factura. El CRM propone la pareja (mismo importe y, mejor, el número de la
 * factura en el concepto) y la persona confirma. Todo se puede deshacer.
 */
export default async function BancoPage({ searchParams }: { searchParams: Promise<{ estado?: string; pagina?: string }> }) {
  const supabase = await clienteSupabase();
  const p = await searchParams;
  const filtro: Filtro = FILTROS.some((f) => f.valor === p.estado) ? (p.estado as Filtro) : '';
  const pagina = paginaDe(p.pagina);
  const desde = (pagina - 1) * POR_PAGINA;

  let consulta = supabase.from('movimientos_banco').select('*', { count: 'exact' })
    .order('fecha', { ascending: false }).order('fecha_creacion', { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);
  if (filtro === '') consulta = consulta.eq('estado', 'pendiente');
  else if (filtro !== 'todos') consulta = consulta.eq('estado', filtro);

  // Las consultas salen a la vez que se comprueba el perfil (RLS ya las limita a Administración)
  const datosP = Promise.all([
    consulta,
    supabase.from('movimientos_banco').select('estado, importe, fecha_creacion, lote'),
    supabase.from('vista_sugerencias_conciliacion').select('*').order('puntuacion', { ascending: false }),
    supabase.from('vista_facturas').select('id, codigo, empresa_nombre, pendiente, estado_cobro')
      .eq('estado', 'emitida').in('estado_cobro', ['pendiente', 'parcial', 'vencida', 'abono']),
    supabase.from('facturas_recibidas').select('id, proveedor_id, numero_proveedor, total, estado, movimiento_banco_id'),
    supabase.from('proveedores').select('id, nombre'),
  ]);
  const { perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  if (!puedeEditar) {
    return (
      <>
        <CabeceraPagina sobretitulo="Facturación" titulo="Banco" />
        <Vacio>Solo Administración puede ver los movimientos del banco.</Vacio>
      </>
    );
  }

  const [listaRes, resumenRes, sugerenciasRes, facturasRes, gastosRes, proveedoresRes] = await datosP;
  const movimientos = comprobar(listaRes, 'los movimientos del banco') as MovimientoBanco[];
  const total = listaRes.count ?? movimientos.length;
  const resumen = (resumenRes.data ?? []) as Array<Pick<MovimientoBanco, 'estado' | 'importe' | 'fecha_creacion' | 'lote'>>;
  const sugerencias = (sugerenciasRes.data ?? []) as Array<{ movimiento_id: string; factura_id: string; codigo: string; empresa_nombre: string; puntuacion: number }>;
  const facturasPend = (facturasRes.data ?? []) as Array<Pick<FacturaVista, 'id' | 'codigo' | 'empresa_nombre' | 'pendiente' | 'estado_cobro'>>;
  const gastos = (gastosRes.data ?? []) as Array<Pick<FacturaRecibida, 'id' | 'proveedor_id' | 'numero_proveedor' | 'total' | 'estado' | 'movimiento_banco_id'>>;
  const proveedor = new Map(((proveedoresRes.data ?? []) as Array<{ id: string; nombre: string }>).map((x) => [x.id, x.nombre]));

  // Qué hay conciliado con cada movimiento de esta página
  const ids = movimientos.map((m) => m.id);
  const { data: cobrosRes } = ids.length
    ? await supabase.from('cobros').select('movimiento_banco_id, factura_id').in('movimiento_banco_id', ids)
    : { data: [] };
  const cobroDe = new Map(((cobrosRes ?? []) as Array<{ movimiento_banco_id: string; factura_id: string }>).map((c) => [c.movimiento_banco_id, c.factura_id]));
  const idsFacturasCobro = [...new Set(cobroDe.values())];
  const { data: codigosRes } = idsFacturasCobro.length
    ? await supabase.from('vista_facturas').select('id, codigo, empresa_nombre').in('id', idsFacturasCobro)
    : { data: [] };
  const codigo = new Map(((codigosRes ?? []) as Array<{ id: string; codigo: string; empresa_nombre: string }>).map((f) => [f.id, f]));

  // Documentos con los que se puede conciliar: facturas (cobros y devoluciones) y gastos por pagar
  const docsFactura: Doc[] = facturasPend.map((f) => ({
    id: f.id, texto: `${f.codigo} · ${f.empresa_nombre}`, detalle: `${f.estado_cobro === 'abono' ? 'devolución ' : ''}${importe(f.pendiente)}`,
    importe: Number(f.pendiente), href: `/facturacion/facturas/${f.id}`,
  }));
  const docsGasto: Doc[] = gastos.filter((g) => g.estado !== 'pagada').map((g) => ({
    id: g.id, texto: `${g.numero_proveedor} · ${proveedor.get(g.proveedor_id) ?? ''}`, detalle: importe(-g.total),
    importe: -Number(g.total), href: `/facturacion/gastos/${g.id}`,
  }));

  /** La mejor pareja para un movimiento pendiente. */
  function propuesta(m: MovimientoBanco): { tipo: 'factura' | 'gasto'; doc: Doc } | null {
    if (m.importe > 0) {
      const s = sugerencias.find((x) => x.movimiento_id === m.id);
      const doc = s && docsFactura.find((d) => d.id === s.factura_id);
      return doc ? { tipo: 'factura', doc } : null;
    }
    const conRef = (d: Doc) => m.concepto.toUpperCase().includes(d.texto.split(' · ')[0].toUpperCase());
    const gastosIguales = docsGasto.filter((d) => d.importe === m.importe);
    const gasto = gastosIguales.find(conRef) ?? gastosIguales[0];
    if (gasto) return { tipo: 'gasto', doc: gasto };
    const devolucion = docsFactura.find((d) => d.importe === m.importe);
    return devolucion ? { tipo: 'factura', doc: devolucion } : null;
  }

  const pendientes = resumen.filter((m) => m.estado === 'pendiente');
  const ingresos = pendientes.filter((m) => m.importe > 0).reduce((s, m) => s + Number(m.importe), 0);
  const pagos = pendientes.filter((m) => m.importe < 0).reduce((s, m) => s + Number(m.importe), 0);
  const ultimo = resumen.reduce<(typeof resumen)[number] | null>((u, m) => (!u || m.fecha_creacion > u.fecha_creacion ? m : u), null);
  const enlace = (estado: string) => (estado ? `/facturacion/banco?estado=${estado}` : '/facturacion/banco');

  const importar = (
    <FormularioModal titulo="Importar extracto del banco" etiquetaAbrir="Importar extracto" etiquetaGuardar="Importar" accion={importarExtracto}>
      <div className="space-y-1">
        <label htmlFor="archivo" className="font-label-md text-[13px] font-bold text-primary">Archivo CSV *</label>
        <input id="archivo" name="archivo" type="file" accept=".csv,text/csv" required
          className="block w-full rounded-lg bg-surface-container-low px-3 py-2 font-body-sm text-[13px] text-on-surface file:mr-3 file:rounded-md file:border-0 file:bg-surface-container-highest file:px-3 file:py-1.5 file:font-bold file:text-primary" />
      </div>
      <div className="rounded-lg bg-surface-container-low p-space-sm font-body-sm text-[13px] text-on-surface-variant">
        <p>La primera línea es la cabecera: <code className="font-mono text-[12px]">fecha;concepto;importe;referencia</code> (separado por «;» o «,»).</p>
        <p className="mt-1">Fechas como 14/10/2026 e importes como 1.234,56 (los pagos, en negativo). Hasta 900 KB.</p>
        <p className="mt-1">Si importas el mismo archivo dos veces, los movimientos repetidos se saltan.</p>
        <a href="/ejemplos/extracto-banco-ejemplo.csv" download className="mt-1 inline-flex min-h-11 items-center font-bold text-secondary underline">Descargar un ejemplo</a>
      </div>
    </FormularioModal>
  );

  return (
    <>
      <CabeceraPagina sobretitulo="Facturación" titulo="Banco">{importar}</CabeceraPagina>

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href={enlace('')} valor={String(pendientes.length)} titulo="Movimientos por conciliar" nota="Empareja cada uno con su factura" aviso={false} />
        <Indicador href={enlace('')} valor={importe(ingresos)} titulo="Ingresos sin conciliar" nota="Cobros que aún no constan" />
        <Indicador href={enlace('')} valor={importe(pagos)} titulo="Pagos sin conciliar" nota="Gastos, comisiones, nóminas…" />
        <Indicador href={enlace('todos')} valor={ultimo ? fecha(ultimo.fecha_creacion) : '—'} titulo="Último extracto" nota={ultimo?.lote ?? 'Todavía no has importado ninguno'} />
      </section>

      <Filtros etiqueta="Filtrar movimientos" opciones={FILTROS} actual={filtro} enlace={enlace} />

      {movimientos.length === 0 ? (
        filtro === '' && resumen.length > 0 ? (
          <Vacio>✓ Todo conciliado. Cuando importes un extracto nuevo, aparecerán aquí sus movimientos.</Vacio>
        ) : resumen.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-outline-variant/50 p-space-xl text-center">
            <p className="font-title-md text-title-md font-bold text-primary">Todavía no hay movimientos</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Descarga el extracto de tu banca online en CSV e impórtalo. El CRM te propondrá con qué factura va cada movimiento.
            </p>
            <div className="mt-space-md flex justify-center">{importar}</div>
          </div>
        ) : (
          <Vacio>No hay movimientos con este filtro. <Link href="/facturacion/banco?estado=todos" className="font-bold text-secondary underline">Ver todos</Link></Vacio>
        )
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <caption className="sr-only">Movimientos del banco</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Fecha</th>
                <th scope="col" className={claseTh}>Concepto</th>
                <th scope="col" className={`${claseTh} text-right`}>Importe</th>
                <th scope="col" className={claseTh}>Estado</th>
                <th scope="col" className={claseTh}>Factura</th>
              </tr>
            </thead>
            <tbody>
              {movimientos.map((m) => {
                const idFactura = cobroDe.get(m.id);
                const gasto = gastos.find((g) => g.movimiento_banco_id === m.id);
                const prop = m.estado === 'pendiente' ? propuesta(m) : null;
                // En el modal «Elegir…»: facturas por cobrar si entra dinero; gastos por pagar si sale
                const opciones = m.importe > 0 ? docsFactura.filter((d) => d.importe > 0) : docsGasto;
                return (
                  <tr key={m.id} className="border-b border-surface-container-high/40 align-top last:border-0">
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums">{fecha(m.fecha)}</td>
                    <td className="max-w-xs py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface">
                      {m.concepto}
                      {m.referencia && <span className="block text-[11px] text-on-surface-variant">Ref. {m.referencia}</span>}
                    </td>
                    <td className={`whitespace-nowrap py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums ${m.importe < 0 ? 'text-on-surface' : 'text-secondary'}`}>
                      {importe(m.importe)}
                    </td>
                    <td className="py-space-sm pr-space-md"><ChipEstado estado={ESTADO_MOVIMIENTO[m.estado]} /></td>
                    <td className="py-space-sm font-body-sm text-[13px]">
                      {m.estado === 'conciliado' && (
                        <div className="flex flex-wrap items-start gap-space-sm">
                          {idFactura ? (
                            <Link href={`/facturacion/facturas/${idFactura}`} className="inline-flex min-h-11 items-center font-bold text-secondary hover:underline">
                              {codigo.get(idFactura)?.codigo} · {codigo.get(idFactura)?.empresa_nombre}
                            </Link>
                          ) : gasto ? (
                            <Link href={`/facturacion/gastos/${gasto.id}`} className="inline-flex min-h-11 items-center font-bold text-secondary hover:underline">
                              {gasto.numero_proveedor} · {proveedor.get(gasto.proveedor_id)}
                            </Link>
                          ) : null}
                          <BotonAccion
                            variante="texto" texto="Deshacer" textoPendiente="Deshaciendo…"
                            accion={deshacerConciliacion.bind(null, m.id)}
                            confirmar={`¿Deshacer la conciliación de ${importe(m.importe)}? Se quita el ${m.importe > 0 ? 'cobro de la factura' : 'pago del gasto'} y el movimiento vuelve a estar por conciliar.`}
                            textoConfirmar="Deshacer conciliación"
                          />
                        </div>
                      )}
                      {m.estado === 'ignorado' && (
                        <BotonAccion variante="texto" texto="Volver a conciliar" accion={marcarMovimiento.bind(null, m.id, 'pendiente')} />
                      )}
                      {m.estado === 'pendiente' && (
                        <div className="flex flex-wrap items-start gap-space-sm">
                          {prop ? (
                            <BotonAccion
                              texto={`Conciliar con ${prop.doc.texto.split(' · ')[0]}`}
                              textoPendiente="Conciliando…"
                              accion={conciliar.bind(null, m.id, prop.tipo, prop.doc.id)}
                            />
                          ) : (
                            <span className="inline-flex min-h-11 items-center text-on-surface-variant">Sin propuesta</span>
                          )}
                          {opciones.length > 0 && (
                            <FormularioModal titulo={`Conciliar ${importe(m.importe)} del ${fecha(m.fecha)}`} etiquetaAbrir={prop ? 'Otra…' : 'Elegir…'} etiquetaGuardar="Conciliar" accion={conciliarManual} variante="secundario">
                              <input type="hidden" name="movimiento_id" value={m.id} />
                              <p className="font-body-sm text-[13px] text-on-surface-variant">«{m.concepto}»</p>
                              <Buscador
                                nombre={m.importe > 0 ? 'factura_id' : 'factura_recibida_id'}
                                etiqueta={m.importe > 0 ? 'Factura que se cobra' : 'Factura de proveedor que se paga'}
                                requerido
                                opciones={opciones.map((d) => ({ id: d.id, texto: d.texto, detalle: d.detalle }))}
                                placeholder="Busca por número o nombre…"
                                ayuda={m.importe > 0
                                  ? 'Si el importe es menor que lo pendiente, queda como cobro parcial.'
                                  : 'El importe tiene que coincidir con el total de la factura del proveedor.'}
                              />
                            </FormularioModal>
                          )}
                          <BotonAccion variante="texto" texto="No es de una factura" textoPendiente="Guardando…" accion={marcarMovimiento.bind(null, m.id, 'ignorado')} />
                        </div>
                      )}
                      {m.estado !== 'pendiente' && (
                        <span className="block text-[11px] text-on-surface-variant">Importado el {fechaYHora(m.fecha_creacion)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Paginacion ruta="/facturacion/banco" pagina={pagina} total={total} extra={{ estado: filtro || undefined }} />
    </>
  );
}
