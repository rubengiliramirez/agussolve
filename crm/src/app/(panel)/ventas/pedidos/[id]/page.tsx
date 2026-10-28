import Link from 'next/link';
import { notFound } from 'next/navigation';

import { facturarPedido } from '@/app/actions/facturacion';
import { cambiarEstadoPedido, guardarPedido } from '@/app/actions/ventas';
import { FormularioModal } from '@/components/FormularioModal';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { BarraEstados, TablaLineas } from '@/components/ventas/documento';
import {
  CabeceraPagina, Campo, ChipEstado, claseInput, claseTh, MigasPan, Tarjeta, TituloSeccion, Vacio,
} from '@/components/ui';
import { fecha, importe } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { ESTADO_COBRO, type FacturaVista } from '@/types/facturacion';
import {
  ESTADO_FACTURACION_PEDIDO, ESTADO_PEDIDO, type PedidoVista, type PresupuestoLinea,
} from '@/types/ventas';

export const dynamic = 'force-dynamic';

/** Ficha de un pedido: lo aceptado (líneas del presupuesto) y cómo va su facturación. */
export default async function FichaPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');
  const puedeFacturar = tieneRol(perfil, 'admin', 'administracion');

  const { data } = await supabase.from('vista_pedidos').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const pv = data as PedidoVista;

  const [lineasRes, facturasRes] = await Promise.all([
    supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', pv.presupuesto_id).order('orden').order('fecha_creacion'),
    supabase.from('vista_facturas').select('*').eq('pedido_id', id).order('fecha_creacion'),
  ]);
  const lineas = (lineasRes.data ?? []) as PresupuestoLinea[];
  const facturas = (facturasRes.data ?? []) as FacturaVista[];

  const pasoActual = { confirmado: 0, en_curso: 1, completado: 2, cancelado: 0 }[pv.estado];
  const abierto = pv.estado !== 'cancelado' && pv.estado !== 'completado';

  const principal = !puedeEditar ? null
    : pv.estado === 'confirmado' ? (
      <BotonAccion variante="principal" texto="Empezar el trabajo" textoPendiente="Guardando…" accion={cambiarEstadoPedido.bind(null, pv.id, 'en_curso')} />
    ) : pv.estado === 'en_curso' ? (
      <BotonAccion variante="principal" texto="Marcar como completado" textoPendiente="Guardando…"
        accion={cambiarEstadoPedido.bind(null, pv.id, 'completado')}
        confirmar={`¿Dar ${pv.numero} por completado? Significa que el trabajo está entregado.`}
        textoConfirmar="Marcar como completado" />
    ) : null;

  return (
    <>
      <MigasPan items={[{ texto: 'Ventas', href: '/ventas' }, { texto: 'Pedidos', href: '/ventas/pedidos' }, { texto: pv.numero }]} />
      <CabeceraPagina sobretitulo={`Pedido · ${pv.empresa_nombre}`} titulo={pv.numero}>
        <div className="flex flex-wrap items-start gap-space-sm">
          <ChipEstado estado={ESTADO_PEDIDO[pv.estado]} />
          <ChipEstado estado={ESTADO_FACTURACION_PEDIDO[pv.estado_facturacion]} />
          {principal}
        </div>
      </CabeceraPagina>

      <div className="mb-space-lg flex flex-wrap items-center justify-between gap-space-sm">
        {pv.estado === 'cancelado'
          ? <p className="font-label-md text-[14px] font-bold text-on-surface-variant">– Pedido cancelado</p>
          : <BarraEstados pasos={['Confirmado', 'En curso', 'Completado']} actual={pasoActual} />}

        {puedeEditar && abierto && (
          <details className="relative">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
              Más acciones ▾
            </summary>
            <div className="absolute right-0 z-20 mt-1 flex w-80 flex-col items-stretch gap-space-sm rounded-xl bg-surface-container-lowest p-space-md shadow-flyout">
              <FormularioModal titulo={`Editar ${pv.numero}`} etiquetaAbrir="Cambiar entrega o notas" etiquetaGuardar="Guardar pedido" accion={guardarPedido} variante="secundario">
                <input type="hidden" name="id" value={pv.id} />
                <Campo etiqueta="Entrega prevista" nombre="fecha_entrega_prevista">
                  <input id="fecha_entrega_prevista" name="fecha_entrega_prevista" type="date" defaultValue={pv.fecha_entrega_prevista ?? ''} className={claseInput} />
                </Campo>
                <Campo etiqueta="Notas" nombre="notas">
                  <textarea id="notas" name="notas" rows={3} maxLength={4000} defaultValue={pv.notas ?? ''} className={`${claseInput} resize-none`} />
                </Campo>
              </FormularioModal>
              <BotonAccion
                texto="Cancelar pedido" textoPendiente="Cancelando…" peligroso
                accion={cambiarEstadoPedido.bind(null, pv.id, 'cancelado')}
                confirmar={`¿Cancelar ${pv.numero} de ${pv.empresa_nombre}? Si ya tiene facturas, antes hay que emitir un abono. No se puede deshacer.`}
                textoConfirmar="Cancelar pedido"
              />
            </div>
          </details>
        )}
      </div>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        <div className="space-y-space-lg xl:col-span-2">
          <Tarjeta>
            <dl className="grid grid-cols-1 gap-x-space-lg gap-y-space-sm font-body-sm text-[13px] sm:grid-cols-2">
              <Dato titulo="Cliente"><Link href={`/empresas/${pv.empresa_id}`} className="font-semibold text-secondary hover:underline">{pv.empresa_nombre}</Link></Dato>
              <Dato titulo="Presupuesto"><Link href={`/ventas/presupuestos/${pv.presupuesto_id}`} className="font-semibold text-secondary hover:underline">{pv.presupuesto_numero}</Link></Dato>
              <Dato titulo="Fecha del pedido">{fecha(pv.fecha)}</Dato>
              <Dato titulo="Entrega prevista">{fecha(pv.fecha_entrega_prevista)}</Dato>
            </dl>
            {pv.notas && <p className="mt-space-md whitespace-pre-wrap border-t border-surface-container-high/60 pt-space-md font-body-sm text-[13px] text-on-surface-variant">{pv.notas}</p>}
          </Tarjeta>

          <section>
            <TituloSeccion>Lo que se ha vendido</TituloSeccion>
            <TablaLineas lineas={lineas} />
          </section>
        </div>

        <aside className="space-y-space-lg">
          <Tarjeta>
            <div className="flex flex-wrap items-center justify-between gap-space-sm">
              <p className="font-label-md text-[13px] font-bold text-primary">Facturación</p>
              {puedeFacturar && pv.estado !== 'cancelado' && pv.pendiente_facturar > 0 && (
                <FormularioModal titulo={`Facturar ${pv.numero}`} etiquetaAbrir="Crear factura" etiquetaGuardar="Crear borrador de factura" accion={facturarPedido}>
                  <input type="hidden" name="pedido_id" value={pv.id} />
                  <p className="font-body-sm text-[13px] text-on-surface-variant">
                    Se copian las líneas del pedido en un borrador. Para un anticipo, factura solo un porcentaje.
                    Quedan {importe(pv.pendiente_facturar)} por facturar.
                  </p>
                  <Campo etiqueta="Porcentaje a facturar *" nombre="porcentaje">
                    <input id="porcentaje" name="porcentaje" type="number" min="1" max="100" step="0.01" required
                      defaultValue={Math.min(100, Math.round((pv.pendiente_facturar / pv.total) * 10000) / 100)}
                      className={`${claseInput} max-w-[10rem] text-right`} />
                  </Campo>
                </FormularioModal>
              )}
            </div>
            <dl className="mt-space-sm space-y-1 font-body-sm text-[13px]">
              <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Total del pedido</dt><dd className="tabular-nums">{importe(pv.total)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Facturado</dt><dd className="tabular-nums">{importe(pv.importe_facturado)}</dd></div>
              <div className="flex justify-between gap-2 border-t border-surface-container-high pt-1 font-bold text-primary"><dt>Pendiente de facturar</dt><dd className="tabular-nums">{importe(pv.pendiente_facturar)}</dd></div>
            </dl>
          </Tarjeta>

          <section>
            <TituloSeccion>Facturas</TituloSeccion>
            {facturas.length === 0 ? (
              <Vacio>Todavía no hay facturas de este pedido.{puedeFacturar ? ' Usa «Crear factura».' : ' Las crea Administración.'}</Vacio>
            ) : (
              <Tarjeta className="overflow-x-auto">
                <table className="w-full">
                  <caption className="sr-only">Facturas del pedido</caption>
                  <thead>
                    <tr className="border-b border-surface-container-high text-left">
                      <th scope="col" className={claseTh}>Factura</th>
                      <th scope="col" className={`${claseTh} text-right`}>Total</th>
                      <th scope="col" className={claseTh}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facturas.map((f) => (
                      <tr key={f.id} className="border-b border-surface-container-high/40 last:border-0">
                        <td className="py-space-sm pr-space-md font-body-sm text-[13px] font-bold text-on-surface">
                          <Link href={`/facturacion/facturas/${f.id}`} className="text-secondary hover:underline">{f.codigo ?? 'Borrador'}</Link>
                          <span className="block font-normal text-on-surface-variant">{fecha(f.fecha_expedicion)}</span>
                        </td>
                        <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{importe(f.total)}</td>
                        <td className="py-space-sm"><ChipEstado estado={ESTADO_COBRO[f.estado_cobro]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Tarjeta>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-on-surface-variant">{titulo}:</dt>
      <dd className="text-on-surface">{children}</dd>
    </div>
  );
}
