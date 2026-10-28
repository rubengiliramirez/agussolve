import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  crearRectificativa, eliminarBorrador, emitirFactura, guardarFactura, guardarLineaFactura, quitarLineaFactura,
} from '@/app/actions/facturacion';
import { CamposFactura } from '@/components/facturacion/CamposFactura';
import { FormularioModal } from '@/components/FormularioModal';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CamposLinea, type ProductoOpcion } from '@/components/ventas/CamposLinea';
import { BarraEstados, TablaLineas } from '@/components/ventas/documento';
import {
  CabeceraPagina, Campo, ChipEstado, claseInput, claseTh, MigasPan, Tarjeta, TituloSeccion, Vacio,
} from '@/components/ui';
import { fecha, fechaYHora, importe } from '@/lib/formato';
import { svgQr, textoQr } from '@/lib/qr';
import { sesionActual, tieneRol } from '@/lib/sesion';
import {
  AVISO_VERIFACTU, ESTADO_COBRO, ETIQUETAS_TIPO_FACTURA, type Cobro, type FacturaLinea, type FacturaVista,
} from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO, type TipoImpuesto } from '@/types/ventas';

export const dynamic = 'force-dynamic';

/** Ficha de una factura: el documento, su registro (huella y QR) y sus cobros. */
export default async function FichaFacturaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');

  const { data } = await supabase.from('vista_facturas').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const f = data as FacturaVista;
  const borrador = f.estado === 'borrador';
  const editable = puedeEditar && borrador;

  const [lineasRes, cobrosRes, derivadasRes, pedidoRes, productosRes, impuestosRes] = await Promise.all([
    supabase.from('factura_lineas').select('*').eq('factura_id', id).order('orden').order('fecha_creacion'),
    supabase.from('cobros').select('*').eq('factura_id', id).order('fecha'),
    supabase.from('vista_facturas').select('id, codigo, tipo, estado, total').eq('factura_origen_id', id).order('fecha_creacion'),
    f.pedido_id ? supabase.from('pedidos_venta').select('id, numero').eq('id', f.pedido_id).maybeSingle() : Promise.resolve({ data: null }),
    editable ? supabase.from('servicios').select('id, codigo, nombre, descripcion, precio_base, unidad, tipo_impuesto_id').eq('activo', true).order('nombre') : Promise.resolve({ data: [] }),
    editable ? supabase.from('tipos_impuesto').select('*').eq('activo', true).order('porcentaje', { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  const lineas = (lineasRes.data ?? []) as FacturaLinea[];
  const cobros = (cobrosRes.data ?? []) as Cobro[];
  const derivadas = (derivadasRes.data ?? []) as Array<Pick<FacturaVista, 'id' | 'codigo' | 'tipo' | 'estado' | 'total'>>;
  const pedido = pedidoRes.data as { id: string; numero: string } | null;
  const productos = (productosRes.data ?? []) as ProductoOpcion[];
  const impuestos = (impuestosRes.data ?? []) as TipoImpuesto[];

  const titulo = f.codigo ?? `Borrador de ${ETIQUETAS_TIPO_FACTURA[f.tipo].toLowerCase()}`;
  const esAbono = f.tipo === 'abono';
  const rectificable = puedeEditar && f.estado === 'emitida' && !esAbono && f.estado_cobro !== 'anulada';
  const pasos = esAbono ? ['Borrador', 'Emitida'] : ['Borrador', 'Emitida', 'Cobrada'];
  const pasoActual = borrador ? 0 : f.estado_cobro === 'cobrada' || f.estado_cobro === 'devuelta' ? 2 : 1;
  const receptor = (f.receptor ?? {}) as Record<string, string | null>;

  const principal = borrador ? (
    editable ? (
      <BotonAccion
        variante="principal"
        texto="Emitir factura"
        textoPendiente="Emitiendo…"
        accion={emitirFactura.bind(null, f.id)}
        confirmar={`Se le pondrá el siguiente número de la serie ${f.tipo === 'ordinaria' ? 'F' : 'R'} y quedará registrada con su huella. Después ya no se podrá modificar ni borrar: para corregirla habrá que hacer una rectificativa. ¿Emitimos la factura de ${f.empresa_nombre} por ${importe(f.total)}?`}
        textoConfirmar="Emitir factura"
      />
    ) : null
  ) : (
    <a href={`/api/facturas/${f.id}/pdf`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-lg bg-brand-navy px-4 font-label-md text-[14px] font-bold text-on-primary hover:bg-brand-navy-hover">
      Descargar PDF
    </a>
  );

  return (
    <>
      <MigasPan items={[{ texto: 'Facturación', href: '/facturacion' }, { texto: 'Facturas', href: '/facturacion' }, { texto: titulo }]} />
      <CabeceraPagina sobretitulo={`${ETIQUETAS_TIPO_FACTURA[f.tipo]} · ${f.empresa_nombre}`} titulo={titulo}>
        <div className="flex flex-wrap items-start gap-space-sm">
          <ChipEstado estado={ESTADO_COBRO[f.estado_cobro]} />
          {principal}
        </div>
      </CabeceraPagina>

      <div className="mb-space-lg flex flex-wrap items-center justify-between gap-space-sm">
        <BarraEstados pasos={pasos} actual={Math.min(pasoActual, pasos.length - 1)} />
        {puedeEditar && (borrador || rectificable) && (
          <details className="relative">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
              Más acciones ▾
            </summary>
            <div className="absolute right-0 z-20 mt-1 flex w-80 flex-col items-stretch gap-space-sm rounded-xl bg-surface-container-lowest p-space-md shadow-flyout">
              {borrador && (
                <>
                  <a href={`/api/facturas/${f.id}/pdf`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
                    Vista previa del PDF
                  </a>
                  <BotonAccion
                    texto="Eliminar borrador" textoPendiente="Eliminando…" peligroso
                    accion={eliminarBorrador.bind(null, f.id)}
                    confirmar={`¿Eliminar este borrador de ${f.empresa_nombre}? Las líneas se borran con él. No se puede deshacer.`}
                    textoConfirmar="Eliminar borrador"
                  />
                </>
              )}
              {rectificable && (
                <>
                  <FormularioModal titulo={`Rectificar ${f.codigo}`} etiquetaAbrir="Crear rectificativa" etiquetaGuardar="Crear rectificativa" accion={crearRectificativa} variante="secundario">
                    <input type="hidden" name="factura_origen_id" value={f.id} />
                    <input type="hidden" name="tipo" value="rectificativa" />
                    <p className="font-body-sm text-[13px] text-on-surface-variant">
                      Se crea un borrador en la serie R. Añade solo la diferencia: por ejemplo, una línea con cantidad −1 para un descuento olvidado.
                    </p>
                    <Campo etiqueta="Motivo *" nombre="motivo">
                      <textarea id="motivo" name="motivo" required minLength={5} rows={3} className={`${claseInput} resize-none`}
                        placeholder="Precio mal aplicado en la línea 2" />
                    </Campo>
                  </FormularioModal>
                  <FormularioModal titulo={`Anular ${f.codigo} con un abono`} etiquetaAbrir="Anular con un abono" etiquetaGuardar="Crear abono" accion={crearRectificativa} variante="secundario">
                    <input type="hidden" name="factura_origen_id" value={f.id} />
                    <input type="hidden" name="tipo" value="abono" />
                    <p className="font-body-sm text-[13px] text-on-surface-variant">
                      Se crea un borrador en la serie R con todas las líneas de {f.codigo} en negativo ({importe(-f.total)}).
                      Cuando lo emitas, {f.codigo} quedará anulada. La factura original no se borra nunca.
                    </p>
                    <Campo etiqueta="Motivo *" nombre="motivo">
                      <textarea id="motivo" name="motivo" required minLength={5} rows={3} className={`${claseInput} resize-none`}
                        placeholder="El cliente cancela el servicio" />
                    </Campo>
                  </FormularioModal>
                </>
              )}
            </div>
          </details>
        )}
      </div>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        <div className="space-y-space-lg xl:col-span-2">
          <Tarjeta>
            <dl className="grid grid-cols-1 gap-x-space-lg gap-y-space-sm font-body-sm text-[13px] sm:grid-cols-2">
              <Dato titulo="Cliente">
                <Link href={`/empresas/${f.empresa_id}`} className="font-semibold text-secondary hover:underline">{f.empresa_nombre}</Link>
                {receptor.nif && <span className="text-on-surface-variant"> · {receptor.nif}</span>}
              </Dato>
              <Dato titulo="Pedido">
                {pedido ? <Link href={`/ventas/pedidos/${pedido.id}`} className="font-semibold text-secondary hover:underline">{pedido.numero}</Link> : f.suscripcion_id ? 'De una suscripción' : '—'}
              </Dato>
              <Dato titulo="Fecha de la factura">{f.fecha_expedicion ? fecha(f.fecha_expedicion) : 'al emitirla'}</Dato>
              <Dato titulo="Fecha de la operación">{fecha(f.fecha_operacion)}</Dato>
              <Dato titulo="Vencimiento">
                {f.fecha_vencimiento ? fecha(f.fecha_vencimiento) : 'al emitirla, según el cliente'}
                {f.estado_cobro === 'vencida' && <strong className="text-error"> · ! vencida hace {f.dias_vencida} días</strong>}
              </Dato>
              <Dato titulo="Forma de pago">{ETIQUETAS_FORMA_PAGO[f.forma_pago]}</Dato>
              {f.factura_origen_id && (
                <Dato titulo="Rectifica a">
                  <Link href={`/facturacion/facturas/${f.factura_origen_id}`} className="font-semibold text-secondary hover:underline">{f.factura_origen_codigo}</Link>
                  <span className="text-on-surface-variant"> · {f.motivo_rectificacion}</span>
                </Dato>
              )}
            </dl>
            {editable && (
              <div className="mt-space-md border-t border-surface-container-high/60 pt-space-md">
                <FormularioModal titulo="Editar borrador" etiquetaAbrir="Editar datos" etiquetaGuardar="Guardar borrador" accion={guardarFactura} variante="secundario">
                  <CamposFactura factura={f} />
                </FormularioModal>
              </div>
            )}
          </Tarjeta>

          <section>
            <TituloSeccion
              accion={editable ? (
                <FormularioModal titulo="Añadir línea" etiquetaAbrir="Añadir línea" etiquetaGuardar="Añadir línea" accion={guardarLineaFactura} variante="secundario">
                  <CamposLinea documento={{ campo: 'factura_id', id: f.id }} productos={productos} impuestos={impuestos} permitirNegativos={f.tipo !== 'ordinaria'} />
                </FormularioModal>
              ) : undefined}
            >
              Líneas
            </TituloSeccion>
            {!borrador && (
              <p className="mb-space-sm font-body-sm text-[13px] text-on-surface-variant">
                Factura emitida: no se puede modificar.
                {rectificable && ' Para corregirla, usa «Más acciones → Crear rectificativa».'}
              </p>
            )}
            <TablaLineas
              lineas={lineas}
              edicion={editable ? {
                documento: { campo: 'factura_id', id: f.id }, guardar: guardarLineaFactura, quitar: quitarLineaFactura,
                productos, impuestos, permitirNegativos: f.tipo !== 'ordinaria',
              } : undefined}
            />
          </section>

          {f.notas && (
            <section>
              <TituloSeccion>Notas para el cliente</TituloSeccion>
              <Tarjeta><p className="whitespace-pre-wrap font-body-sm text-[13px] text-on-surface">{f.notas}</p></Tarjeta>
            </section>
          )}
        </div>

        <aside className="space-y-space-lg">
          {/* Registro tipo Veri*factu (simulado) */}
          {f.estado === 'emitida' ? (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">Registro de la factura</p>
              <div className="mt-space-sm flex gap-space-md">
                <div
                  role="img"
                  aria-label={`Código QR de la factura ${f.codigo} (simulado)`}
                  className="h-28 w-28 shrink-0 rounded-lg bg-surface-container-lowest text-on-surface ring-1 ring-surface-container-high"
                  dangerouslySetInnerHTML={{ __html: svgQr(textoQr(f)) }}
                />
                <dl className="min-w-0 space-y-1 font-body-sm text-[12px]">
                  <div><dt className="text-on-surface-variant">N.º de registro</dt><dd className="font-semibold text-on-surface">{f.num_registro}</dd></div>
                  <div><dt className="text-on-surface-variant">Registrada</dt><dd className="text-on-surface">{fechaYHora(f.registrada_en)}</dd></div>
                </dl>
              </div>
              <dl className="mt-space-sm space-y-1 font-body-sm text-[11px]">
                <div><dt className="text-on-surface-variant">Huella</dt><dd className="break-all font-mono text-on-surface">{f.huella}</dd></div>
                <div><dt className="text-on-surface-variant">Huella anterior</dt><dd className="break-all font-mono text-on-surface-variant">{f.huella_anterior ?? 'Primera factura de la cadena'}</dd></div>
              </dl>
              <p className="mt-space-sm rounded-lg bg-surface-container-low px-space-sm py-space-sm font-body-sm text-[12px] text-on-surface-variant ring-1 ring-outline-variant">
                {AVISO_VERIFACTU}
              </p>
              <Link href="/facturacion/cadena" className="mt-space-sm inline-flex min-h-11 items-center font-label-md text-[13px] font-bold text-secondary hover:underline">
                Comprobar la cadena →
              </Link>
            </Tarjeta>
          ) : (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">Antes de emitir</p>
              <ul className="mt-space-sm list-inside list-disc space-y-1 font-body-sm text-[13px] text-on-surface-variant">
                <li>El cliente necesita CIF y dirección (en su ficha de empresa).</li>
                <li>La fecha no puede ser anterior a la de la última factura de la serie.</li>
                <li>Al emitir recibe número, huella y QR, y ya no se puede tocar.</li>
              </ul>
            </Tarjeta>
          )}

          {/* Cobros */}
          {f.estado === 'emitida' && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">{f.total < 0 ? 'Devolución' : 'Cobro'}</p>
              <dl className="mt-space-sm space-y-1 font-body-sm text-[13px]">
                <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Total</dt><dd className="tabular-nums">{importe(f.total)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">{f.total < 0 ? 'Devuelto' : 'Cobrado'}</dt><dd className="tabular-nums">{importe(f.importe_cobrado)}</dd></div>
                <div className="flex justify-between gap-2 border-t border-surface-container-high pt-1 font-bold text-primary"><dt>Pendiente</dt><dd className="tabular-nums">{importe(f.pendiente)}</dd></div>
              </dl>
              {cobros.length === 0 ? (
                <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">Todavía no hay movimientos.</p>
              ) : (
                <table className="mt-space-sm w-full">
                  <caption className="sr-only">Cobros de la factura</caption>
                  <thead><tr className="text-left"><th scope="col" className={claseTh}>Fecha</th><th scope="col" className={`${claseTh} text-right`}>Importe</th></tr></thead>
                  <tbody>
                    {cobros.map((c) => (
                      <tr key={c.id} className="border-t border-surface-container-high/40">
                        <td className="py-1 pr-space-md font-body-sm text-[13px] tabular-nums">{fecha(c.fecha)}<span className="block text-[11px] text-on-surface-variant">{ETIQUETAS_FORMA_PAGO[c.metodo]}{c.movimiento_banco_id ? ' · conciliado' : ''}</span></td>
                        <td className="py-1 text-right font-body-sm text-[13px] tabular-nums">{importe(c.importe)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Tarjeta>
          )}

          {derivadas.length > 0 && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">Rectificaciones de esta factura</p>
              <ul className="mt-space-sm space-y-1 font-body-sm text-[13px]">
                {derivadas.map((d) => (
                  <li key={d.id} className="flex justify-between gap-2">
                    <Link href={`/facturacion/facturas/${d.id}`} className="font-semibold text-secondary hover:underline">
                      {d.codigo ?? 'Borrador'} · {ETIQUETAS_TIPO_FACTURA[d.tipo]}
                    </Link>
                    <span className="tabular-nums">{importe(d.total)}</span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}

          {!puedeEditar && <Vacio>Solo lectura: las facturas las gestiona Administración.</Vacio>}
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
