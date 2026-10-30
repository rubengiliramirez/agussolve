import { Copiloto } from '@/components/asistente/Copiloto';
import { configuracionAgente } from '@/lib/agente/bucle';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  crearRectificativa, eliminarBorrador, emitirFactura, guardarFactura, guardarLineaFactura, quitarLineaFactura,
} from '@/app/actions/facturacion';
import { marcarRecordatorio, prepararRecordatorios, quitarCobro, registrarCobro } from '@/app/actions/finanzas';
import { CamposFactura } from '@/components/facturacion/CamposFactura';
import { FormularioModal } from '@/components/FormularioModal';
import { MenuAcciones } from '@/components/MenuAcciones';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CamposLinea, type ProductoOpcion } from '@/components/ventas/CamposLinea';
import { BarraEstados, TablaLineas } from '@/components/ventas/documento';
import {
  CabeceraPagina, Campo, ChipEstado, claseInput, claseTh, MigasPan, Tarjeta, TituloSeccion, Vacio,
} from '@/components/ui';
import { enlaceCorreo, NIVELES_RECORDATORIO } from '@/lib/finanzas';
import { fecha, fechaYHora, hoyMadrid, importe } from '@/lib/formato';
import { svgQr, textoQr } from '@/lib/qr';
import { sesionActual, tieneRol } from '@/lib/sesion';
import {
  ESTADO_COBRO, ETIQUETAS_TIPO_FACTURA, type Cobro, type FacturaLinea, type FacturaVista, type RecordatorioCobro,
} from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO, type TipoImpuesto } from '@/types/ventas';

export const dynamic = 'force-dynamic';

/** Ficha de una factura: el documento, su registro (huella y QR) y sus cobros. */
export default async function FichaFacturaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');

  // La factura y todo lo que depende solo de su id, a la vez (el pedido viene
  // embebido desde la tabla de facturas, con el mismo RLS)
  const [{ data }, lineasRes, cobrosRes, derivadasRes, pedidoRes, recordatoriosRes] = await Promise.all([
    supabase.from('vista_facturas').select('*').eq('id', id).maybeSingle(),
    supabase.from('factura_lineas').select('*').eq('factura_id', id).order('orden').order('fecha_creacion'),
    supabase.from('cobros').select('*').eq('factura_id', id).order('fecha'),
    supabase.from('vista_facturas').select('id, codigo, tipo, estado, total').eq('factura_origen_id', id).order('fecha_creacion'),
    supabase.from('facturas').select('pedido_ficha:pedido_id(id, numero)').eq('id', id).maybeSingle(),
    supabase.from('recordatorios_cobro').select('*').eq('factura_id', id).order('nivel'),
  ]);
  if (!data) notFound();
  const f = data as FacturaVista;
  const borrador = f.estado === 'borrador';
  const editable = puedeEditar && borrador;

  // Catálogo para editar líneas: solo en borradores que se pueden editar
  const [productosRes, impuestosRes] = editable
    ? await Promise.all([
      supabase.from('servicios').select('id, codigo, nombre, descripcion, precio_base, unidad, tipo_impuesto_id').eq('activo', true).order('nombre'),
      supabase.from('tipos_impuesto').select('*').eq('activo', true).order('porcentaje', { ascending: false }),
    ])
    : [{ data: [] }, { data: [] }];
  const lineas = (lineasRes.data ?? []) as FacturaLinea[];
  const cobros = (cobrosRes.data ?? []) as Cobro[];
  const derivadas = (derivadasRes.data ?? []) as Array<Pick<FacturaVista, 'id' | 'codigo' | 'tipo' | 'estado' | 'total'>>;
  const pedido = f.pedido_id
    ? ((pedidoRes.data as unknown as { pedido_ficha: { id: string; numero: string } | null } | null)?.pedido_ficha ?? null)
    : null;
  const productos = (productosRes.data ?? []) as ProductoOpcion[];
  const impuestos = (impuestosRes.data ?? []) as TipoImpuesto[];
  const recordatorios = (recordatoriosRes.data ?? []) as RecordatorioCobro[];
  const devolucion = Number(f.total) < 0;
  // Se puede cobrar (o devolver) lo que falta, salvo si está anulada
  const cobrable = puedeEditar && f.estado === 'emitida' && f.estado_cobro !== 'anulada' && Number(f.pendiente) !== 0;
  const correoCliente = ((f.receptor ?? {}) as Record<string, string | null>).email ?? null;

  const titulo = f.codigo ?? `Borrador de ${ETIQUETAS_TIPO_FACTURA[f.tipo].toLowerCase()}`;
  const esAbono = f.tipo === 'abono';
  const rectificable = puedeEditar && f.estado === 'emitida' && !esAbono && f.estado_cobro !== 'anulada';
  const pasos = esAbono ? ['Borrador', 'Emitida'] : ['Borrador', 'Emitida', 'Cobrada'];
  const pasoActual = borrador ? 0 : f.estado_cobro === 'cobrada' || f.estado_cobro === 'devuelta' ? 2 : 1;
  const receptor = (f.receptor ?? {}) as Record<string, string | null>;

  // El verbo dice qué se emite: factura, rectificativa o abono
  const queSeEmite = f.tipo === 'ordinaria' ? 'factura' : f.tipo === 'abono' ? 'abono' : 'rectificativa';
  const textoEmitir = `Emitir ${queSeEmite}`;
  const avisoEmitir = f.tipo === 'ordinaria'
    ? `Se le pondrá el siguiente número de la serie F y quedará registrada con su huella. Después ya no se podrá modificar ni borrar: para corregirla habrá que hacer una rectificativa. ¿Emitimos la factura de ${f.empresa_nombre} por ${importe(f.total)}?`
    : `Se le pondrá el siguiente número de la serie R y quedará registrada con su huella. ${f.tipo === 'abono' ? `${f.factura_origen_codigo} quedará anulada. ` : ''}Después ya no se podrá modificar ni borrar. ¿Emitimos ${f.tipo === 'abono' ? 'el abono' : 'la rectificativa'} de ${f.empresa_nombre} por ${importe(f.total)}?`;

  const principal = borrador ? (
    editable ? (
      <BotonAccion
        variante="principal"
        texto={textoEmitir}
        textoPendiente="Emitiendo…"
        accion={emitirFactura.bind(null, f.id)}
        confirmar={avisoEmitir}
        textoConfirmar={textoEmitir}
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
          <MenuAcciones>
              {borrador && (
                <>
                  <a href={`/api/facturas/${f.id}/pdf`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
                    Vista previa del PDF
                  </a>
                  <BotonAccion
                    texto="Eliminar borrador" textoPendiente="Eliminando…" peligroso irAlTerminar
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
            </MenuAcciones>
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
          {/* Registro de la factura: QR, huella y huella anterior */}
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
                      <tr key={c.id} className="border-t border-surface-container-high/40 align-top">
                        <td className="py-1 pr-space-md font-body-sm text-[13px] tabular-nums">
                          {fecha(c.fecha)}
                          <span className="block text-[11px] text-on-surface-variant">{ETIQUETAS_FORMA_PAGO[c.metodo]}{c.movimiento_banco_id ? ' · desde el banco' : ''}{c.referencia ? ` · ${c.referencia}` : ''}</span>
                          {puedeEditar && !c.movimiento_banco_id && (
                            <BotonAccion variante="texto" texto="Quitar" textoPendiente="Quitando…" accion={quitarCobro.bind(null, c.id, f.id)}
                              confirmar={`¿Quitar el ${devolucion ? 'movimiento' : 'cobro'} de ${importe(c.importe)} del ${fecha(c.fecha)}? Úsalo solo si se apuntó por error.`}
                              textoConfirmar="Quitar" />
                          )}
                        </td>
                        <td className="py-1 text-right font-body-sm text-[13px] tabular-nums">{importe(c.importe)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {cobrable && (
                <div className="mt-space-md">
                  <FormularioModal
                    titulo={`${devolucion ? 'Registrar devolución' : 'Registrar cobro'} de ${f.codigo}`}
                    etiquetaAbrir={devolucion ? 'Registrar devolución' : 'Registrar cobro'}
                    etiquetaGuardar={devolucion ? 'Registrar devolución' : 'Registrar cobro'}
                    accion={registrarCobro}
                  >
                    <input type="hidden" name="factura_id" value={f.id} />
                    <p className="font-body-sm text-[13px] text-on-surface-variant">
                      {devolucion
                        ? `Dinero devuelto al cliente. Quedan ${importe(Math.abs(Number(f.pendiente)))} por devolver.`
                        : `Quedan ${importe(f.pendiente)} por cobrar. Si el cobro está en el extracto del banco, mejor concílialo desde Banco.`}
                    </p>
                    <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
                      <Campo etiqueta="Importe (€) *" nombre="importe">
                        <input id="importe" name="importe" type="number" inputMode="decimal" min="0.01" step="0.01" required
                          max={Math.abs(Number(f.pendiente))} defaultValue={Math.abs(Number(f.pendiente))} className={`${claseInput} text-right tabular-nums`} />
                      </Campo>
                      <Campo etiqueta="Fecha *" nombre="fecha">
                        <input id="fecha" name="fecha" type="date" required max={hoyMadrid()} defaultValue={hoyMadrid()} className={claseInput} />
                      </Campo>
                      <Campo etiqueta="Cómo" nombre="metodo">
                        <select id="metodo" name="metodo" defaultValue={f.forma_pago} className={claseInput}>
                          {Object.entries(ETIQUETAS_FORMA_PAGO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                      </Campo>
                    </div>
                    <Campo etiqueta="Referencia" nombre="referencia">
                      <input id="referencia" name="referencia" maxLength={200} className={claseInput} placeholder="N.º de recibo, últimos dígitos de la tarjeta…" />
                    </Campo>
                  </FormularioModal>
                </div>
              )}
            </Tarjeta>
          )}

          {/* Recobro: recordatorios de esta factura */}
          {(recordatorios.length > 0 || f.estado_cobro === 'vencida') && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">Recordatorios de pago</p>
              {recordatorios.length === 0 ? (
                <p className="mt-space-sm font-body-sm text-[13px] text-on-surface-variant">Todavía no se ha preparado ninguno.</p>
              ) : (
                <ul className="mt-space-sm space-y-space-sm font-body-sm text-[13px]">
                  {recordatorios.map((r) => (
                    <li key={r.id}>
                      <span className="font-semibold text-on-surface">Nivel {r.nivel} · {NIVELES_RECORDATORIO[r.nivel].titulo}</span>
                      <span className="block text-on-surface-variant">
                        {r.estado === 'preparado' ? `Preparado el ${fecha(r.fecha_creacion)}, por enviar`
                          : r.estado === 'marcado_enviado' ? `✓ Enviado el ${fecha(r.marcado_enviado_en)}` : 'Descartado'}
                      </span>
                      {puedeEditar && r.estado === 'preparado' && (
                        <span className="mt-1 flex flex-wrap items-start gap-space-sm">
                          <a href={enlaceCorreo(correoCliente, r.asunto, r.cuerpo)} className="inline-flex min-h-11 items-center font-bold text-secondary underline">Preparar correo</a>
                          <BotonAccion variante="texto" texto="Marcar como enviado" accion={marcarRecordatorio.bind(null, r.id, 'marcado_enviado')} />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {puedeEditar && f.estado_cobro === 'vencida' && !recordatorios.some((r) => r.estado === 'preparado') && (
                <div className="mt-space-sm">
                  <BotonAccion texto="Preparar recordatorio" textoPendiente="Preparando…" accion={prepararRecordatorios.bind(null, f.id)} />
                </div>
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
      {configuracionAgente().configurado && (
        <Copiloto tipo="factura" id={f.id} titulo={`${f.codigo ?? 'Borrador'} · ${f.empresa_nombre}`}
          sugerencias={['Explícame esta factura', '¿Está cobrada? ¿Cuánto falta?', '¿Qué más nos debe este cliente?']} />
      )}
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
