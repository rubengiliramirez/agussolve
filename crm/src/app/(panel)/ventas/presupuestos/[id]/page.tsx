import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { guardarTarea, registrarInteraccion } from '@/app/actions/crm';
import {
  aceptarPresupuesto, cambiarEstadoPresupuesto, duplicarPresupuesto, guardarLinea, guardarPresupuesto,
  quitarLinea, rechazarPresupuesto,
} from '@/app/actions/ventas';
import { CamposInteraccion } from '@/components/CamposInteraccion';
import { CamposTarea } from '@/components/CamposTarea';
import { FormularioModal } from '@/components/FormularioModal';
import { MenuAcciones } from '@/components/MenuAcciones';
import { BotonAccion, EnlaceCliente } from '@/components/ventas/acciones-cliente';
import { CamposLinea, type ProductoOpcion } from '@/components/ventas/CamposLinea';
import { CamposPresupuesto } from '@/components/ventas/CamposPresupuesto';
import { BarraEstados, TablaLineas } from '@/components/ventas/documento';
import { CabeceraPagina, Campo, ChipEstado, claseInput, MigasPan, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { fecha, fechaYHora } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { ETIQUETAS_INTERACCION, ETIQUETAS_TAREA, type Perfil } from '@/types/database';
import {
  ESTADO_PRESUPUESTO, type Aceptacion, type PresupuestoLinea, type PresupuestoVista, type TipoImpuesto,
} from '@/types/ventas';

export const dynamic = 'force-dynamic';

/** Ficha de un presupuesto: documento a la izquierda, acciones y actividad a la derecha. */
export default async function FichaPresupuestoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');

  // Todo en una sola tanda: lo que depende de la empresa, el contacto o la
  // oportunidad del presupuesto viene embebido desde la tabla presupuestos
  // (mismo RLS); el resto depende solo del id
  const [{ data }, relacionadasRes, lineasRes, aceptacionRes, pedidoRes,
    productosRes, impuestosRes, perfilesRes, notasRes, tareasRes] = await Promise.all([
    supabase.from('vista_presupuestos').select('*').eq('id', id).maybeSingle(),
    supabase.from('presupuestos').select(
      'empresa_ficha:empresa_id(id, nombre, cif, email_facturacion, dias_pago, contactos(id, nombre, apellidos, empresa_id), oportunidades(id, titulo, empresa, empresa_id)), '
      + 'contacto_ficha:contacto_id(id, nombre, apellidos, email), oportunidad_ficha:oportunidad_id(id, titulo, empresa)',
    ).eq('id', id).maybeSingle(),
    supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', id).order('orden').order('fecha_creacion'),
    supabase.from('aceptaciones').select('*').eq('presupuesto_id', id).maybeSingle(),
    supabase.from('pedidos_venta').select('id, numero').eq('presupuesto_id', id).maybeSingle(),
    supabase.from('servicios').select('id, codigo, nombre, descripcion, precio_base, unidad, tipo_impuesto_id').eq('activo', true).order('nombre'),
    supabase.from('tipos_impuesto').select('*').eq('activo', true).order('porcentaje', { ascending: false }),
    supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo'),
    supabase.from('interacciones').select('id, tipo, asunto, descripcion, fecha, perfiles:creado_por(nombre_completo)')
      .eq('presupuesto_id', id).order('fecha', { ascending: false }),
    supabase.from('tareas').select('id, tipo, titulo, estado, fecha_vencimiento, perfiles:asignado_a(nombre_completo)')
      .eq('presupuesto_id', id).order('fecha_vencimiento'),
  ]);

  if (!data) notFound();
  const pr = data as PresupuestoVista;
  const relacionadas = relacionadasRes.data as unknown as {
    empresa_ficha: { id: string; nombre: string; cif: string | null; email_facturacion: string | null; dias_pago: number;
      contactos: Array<{ id: string; nombre: string; apellidos: string | null; empresa_id: string | null }>;
      oportunidades: Array<{ id: string; titulo: string | null; empresa: string; empresa_id: string | null }> } | null;
    contacto_ficha: { id: string; nombre: string; apellidos: string | null; email: string } | null;
    oportunidad_ficha: { id: string; titulo: string | null; empresa: string } | null;
  } | null;
  const { contactos: contactosEmpresa = [], oportunidades: oportunidadesEmpresa = [], ...empresaFicha } = relacionadas?.empresa_ficha
    ?? { contactos: [], oportunidades: [] };
  const empresaRes = { data: relacionadas?.empresa_ficha ? empresaFicha : null };
  const contactoRes = { data: pr.contacto_id ? relacionadas?.contacto_ficha ?? null : null };
  const oportunidadRes = { data: pr.oportunidad_id ? relacionadas?.oportunidad_ficha ?? null : null };
  const contactosRes = { data: contactosEmpresa };
  const oportunidadesRes = { data: oportunidadesEmpresa };

  const lineas = (lineasRes.data ?? []) as PresupuestoLinea[];
  const aceptacion = aceptacionRes.data as Aceptacion | null;
  const pedido = pedidoRes.data as { id: string; numero: string } | null;
  const empresa = empresaRes.data as { id: string; nombre: string; cif: string | null; email_facturacion: string | null; dias_pago: number } | null;
  const contacto = contactoRes.data as { id: string; nombre: string; apellidos: string | null; email: string } | null;
  const oportunidad = oportunidadRes.data as { id: string; titulo: string | null; empresa: string } | null;
  const productos = (productosRes.data ?? []) as ProductoOpcion[];
  const impuestos = (impuestosRes.data ?? []) as TipoImpuesto[];
  const perfiles = (perfilesRes.data ?? []) as Perfil[];
  const notas = (notasRes.data ?? []) as unknown as Array<{ id: string; tipo: keyof typeof ETIQUETAS_INTERACCION; asunto: string; descripcion: string | null; fecha: string; perfiles: { nombre_completo: string } | null }>;
  const tareas = (tareasRes.data ?? []) as unknown as Array<{ id: string; tipo: keyof typeof ETIQUETAS_TAREA; titulo: string; estado: string; fecha_vencimiento: string; perfiles: { nombre_completo: string } | null }>;

  const estado = pr.estado_visible;
  const editable = puedeEditar && pr.estado === 'borrador';
  const pasoActual = { borrador: 0, enviado: 1, caducado: 1, aceptado: 2, rechazado: 1, cancelado: 0 }[estado];

  // URL pública que se comparte con el cliente
  const cabeceras = await headers();
  const host = cabeceras.get('x-forwarded-host') ?? cabeceras.get('host');
  const protocolo = cabeceras.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  const urlCliente = `${protocolo}://${host}/presupuesto/${pr.token_publico}`;

  // ------------------------------------------------------------- acciones
  // Un solo botón principal por estado (ficha 5); lo peligroso, aparte.
  const principal = !puedeEditar ? null
    : estado === 'borrador' ? (
      <BotonAccion
        variante="principal"
        texto="Enviar al cliente"
        textoPendiente="Enviando…"
        accion={cambiarEstadoPresupuesto.bind(null, pr.id, 'enviado')}
        confirmar={`Al enviar ${pr.numero} ya no se podrán cambiar sus líneas y se activará el enlace para que ${pr.empresa_nombre} lo acepte. ¿Seguimos?`}
        textoConfirmar="Enviar presupuesto"
      />
    ) : estado === 'enviado' ? (
      <FormularioModal titulo={`Marcar ${pr.numero} como aceptado`} etiquetaAbrir="Marcar como aceptado" etiquetaGuardar="Aceptar y crear pedido" accion={aceptarPresupuesto}>
        <input type="hidden" name="id" value={pr.id} />
        <p className="font-body-sm text-[13px] text-on-surface-variant">
          Úsalo si el cliente lo ha aceptado por correo, por teléfono o en persona. Se creará el pedido
          y la oportunidad pasará a ganada.
        </p>
        <Campo etiqueta="Quién lo acepta y cómo *" nombre="firmante">
          <input id="firmante" name="firmante" required minLength={2} maxLength={120}
            defaultValue={contacto ? `${contacto.nombre} ${contacto.apellidos ?? ''}`.trim() + ', por correo' : ''}
            className={claseInput} />
        </Campo>
      </FormularioModal>
    ) : estado === 'caducado' ? (
      <BotonAccion variante="principal" texto="Hacer uno nuevo" textoPendiente="Copiando…" accion={duplicarPresupuesto.bind(null, pr.id)} />
    ) : estado === 'aceptado' && pedido ? (
      <Link href={`/ventas/pedidos/${pedido.id}`} className="inline-flex min-h-11 items-center rounded-lg bg-brand-navy px-4 font-label-md text-[14px] font-bold text-on-primary hover:bg-brand-navy-hover">
        Ver pedido {pedido.numero}
      </Link>
    ) : (
      <BotonAccion variante="principal" texto="Duplicar" textoPendiente="Copiando…" accion={duplicarPresupuesto.bind(null, pr.id)} />
    );

  return (
    <>
      <MigasPan items={[{ texto: 'Ventas', href: '/ventas' }, { texto: 'Presupuestos', href: '/ventas' }, { texto: pr.numero }]} />
      <CabeceraPagina sobretitulo={`Presupuesto · ${pr.empresa_nombre}`} titulo={pr.numero}>
        <div className="flex flex-wrap items-start gap-space-sm">
          <ChipEstado estado={ESTADO_PRESUPUESTO[estado]} />
          {principal}
        </div>
      </CabeceraPagina>

      <div className="mb-space-lg flex flex-wrap items-center justify-between gap-space-sm">
        <BarraEstados pasos={['Borrador', 'Enviado', 'Aceptado · pedido']} actual={pasoActual} />

        <div className="flex flex-wrap items-center gap-space-sm">
        <a href={`/api/presupuestos/${pr.id}/pdf`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[14px] font-bold text-secondary hover:bg-surface-container-low">
          Descargar PDF
        </a>
        {/* Acciones secundarias y peligrosas, separadas de la principal */}
        {puedeEditar && !['aceptado', 'cancelado'].includes(estado) && (
          <MenuAcciones>
              {estado === 'enviado' && (
                <FormularioModal titulo={`Rechazado por el cliente: ${pr.numero}`} etiquetaAbrir="Marcar como rechazado" etiquetaGuardar="Marcar como rechazado" accion={rechazarPresupuesto} variante="secundario">
                  <input type="hidden" name="id" value={pr.id} />
                  <Campo etiqueta="Motivo *" nombre="motivo_rechazo">
                    <textarea id="motivo_rechazo" name="motivo_rechazo" required minLength={3} rows={3} className={`${claseInput} resize-none`}
                      placeholder="Precio, plazos, se queda con otro proveedor…" />
                  </Campo>
                </FormularioModal>
              )}
              {(estado === 'enviado' || estado === 'caducado') && (
                <BotonAccion
                  texto="Volver a borrador"
                  accion={cambiarEstadoPresupuesto.bind(null, pr.id, 'borrador')}
                  confirmar="Podrás cambiar las líneas, pero el enlace que tiene el cliente dejará de funcionar y tendrás que enviarlo de nuevo."
                  textoConfirmar="Volver a borrador"
                />
              )}
              {estado !== 'caducado' && estado !== 'rechazado' && (
                <BotonAccion texto="Duplicar" textoPendiente="Copiando…" accion={duplicarPresupuesto.bind(null, pr.id)} />
              )}
              {estado !== 'rechazado' && (
                <BotonAccion
                  texto="Cancelar presupuesto"
                  textoPendiente="Cancelando…"
                  peligroso
                  accion={cambiarEstadoPresupuesto.bind(null, pr.id, 'cancelado')}
                  confirmar={`¿Cancelar ${pr.numero} de ${pr.empresa_nombre}? El cliente ya no podrá aceptarlo. No se puede deshacer.`}
                  textoConfirmar="Cancelar presupuesto"
                />
              )}
            </MenuAcciones>
        )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        {/* ------------------------------------------------ documento */}
        <div className="space-y-space-lg xl:col-span-2">
          <Tarjeta>
            <dl className="grid grid-cols-1 gap-x-space-lg gap-y-space-sm font-body-sm text-[13px] sm:grid-cols-2">
              <Dato titulo="Cliente">
                <Link href={`/empresas/${pr.empresa_id}`} className="font-semibold text-secondary hover:underline">{pr.empresa_nombre}</Link>
                {empresa?.cif && <span className="text-on-surface-variant"> · {empresa.cif}</span>}
              </Dato>
              <Dato titulo="Contacto">
                {contacto ? <Link href={`/contactos/${contacto.id}`} className="font-semibold text-secondary hover:underline">{contacto.nombre} {contacto.apellidos ?? ''}</Link> : '—'}
              </Dato>
              <Dato titulo="Fecha">{fecha(pr.fecha_emision)}</Dato>
              <Dato titulo="Válido hasta">
                {fecha(pr.valido_hasta)}{estado === 'caducado' && <strong className="text-error"> · ! caducado</strong>}
              </Dato>
              <Dato titulo="Condiciones de pago">{pr.dias_pago === 0 ? 'Al contado' : `${pr.dias_pago} días`}</Dato>
              <Dato titulo="Entrega prevista">{fecha(pr.fecha_entrega_prevista)}</Dato>
              <Dato titulo="Oportunidad">
                {oportunidad ? <Link href={`/oportunidades/${oportunidad.id}`} className="font-semibold text-secondary hover:underline">{oportunidad.titulo ?? oportunidad.empresa}</Link> : '—'}
              </Dato>
              <Dato titulo="Comercial">{pr.comercial_nombre ?? '—'}</Dato>
            </dl>
            {editable && (
              <div className="mt-space-md border-t border-surface-container-high/60 pt-space-md">
                <FormularioModal titulo={`Editar ${pr.numero}`} etiquetaAbrir="Editar datos" etiquetaGuardar="Guardar presupuesto" accion={guardarPresupuesto} variante="secundario">
                  <CamposPresupuesto
                    presupuesto={pr}
                    empresas={empresa ? [empresa] : []}
                    contactos={(contactosRes.data ?? []) as never}
                    oportunidades={(oportunidadesRes.data ?? []) as never}
                  />
                </FormularioModal>
              </div>
            )}
          </Tarjeta>

          <section>
            <TituloSeccion
              accion={editable ? (
                <FormularioModal titulo="Añadir línea" etiquetaAbrir="Añadir línea" etiquetaGuardar="Añadir línea" accion={guardarLinea} variante="secundario">
                  <CamposLinea documento={{ campo: 'presupuesto_id', id: pr.id }} productos={productos} impuestos={impuestos} />
                </FormularioModal>
              ) : undefined}
            >
              Líneas
            </TituloSeccion>
            {!editable && pr.estado === 'borrador' && !puedeEditar && (
              <p className="mb-space-sm font-body-sm text-[13px] text-on-surface-variant">Solo lectura: los presupuestos los preparan los comerciales.</p>
            )}
            {pr.estado !== 'borrador' && puedeEditar && (
              <p className="mb-space-sm font-body-sm text-[13px] text-on-surface-variant">
                Las líneas ya no se pueden cambiar porque el presupuesto se ha enviado. Para corregirlo, usa «Más acciones → Volver a borrador».
              </p>
            )}
            <TablaLineas
              lineas={lineas}
              edicion={editable ? {
                documento: { campo: 'presupuesto_id', id: pr.id }, guardar: guardarLinea, quitar: quitarLinea, productos, impuestos,
              } : undefined}
            />
          </section>

          {pr.condiciones && (
            <section>
              <TituloSeccion>Términos y condiciones</TituloSeccion>
              <Tarjeta><p className="whitespace-pre-wrap font-body-sm text-[13px] text-on-surface">{pr.condiciones}</p></Tarjeta>
            </section>
          )}
        </div>

        {/* ------------------------------------------------ columna lateral */}
        <aside className="space-y-space-lg">
          {['enviado', 'caducado'].includes(estado) && (
            <Tarjeta>
              <EnlaceCliente url={urlCliente} numero={pr.numero} correo={contacto?.email ?? empresa?.email_facturacion ?? null} cliente={pr.empresa_nombre} />
            </Tarjeta>
          )}

          {estado === 'rechazado' && pr.motivo_rechazo && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">✕ Motivo del rechazo</p>
              <p className="mt-1 whitespace-pre-wrap font-body-sm text-[13px] text-on-surface">{pr.motivo_rechazo}</p>
            </Tarjeta>
          )}

          {aceptacion && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">✓ Aceptación</p>
              <dl className="mt-space-sm space-y-1 font-body-sm text-[13px]">
                <Dato titulo="Firmante">{aceptacion.firmante_nombre}{aceptacion.firmante_nif ? ` · ${aceptacion.firmante_nif}` : ''}</Dato>
                <Dato titulo="Cuándo">{fechaYHora(aceptacion.aceptado_en)}</Dato>
                <Dato titulo="Cómo">{aceptacion.canal === 'enlace' ? 'Desde el enlace, con firma' : 'Registrada desde el CRM'}</Dato>
              </dl>
              {aceptacion.firma_svg && (
                // La firma es un SVG guardado como texto: se pinta como imagen (no ejecuta nada)
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(aceptacion.firma_svg)}`}
                  alt={`Firma de ${aceptacion.firmante_nombre}`}
                  className="mt-space-sm h-20 w-full rounded-lg bg-surface-container-lowest object-contain ring-1 ring-surface-container-high"
                />
              )}
              <p className="mt-space-sm break-all font-body-sm text-[11px] text-on-surface-variant">
                Huella del documento aceptado: {aceptacion.huella_documento}
              </p>
            </Tarjeta>
          )}

          {/* Actividad: notas y tareas ligadas al presupuesto (como el chatter de Odoo) */}
          <section aria-labelledby="actividad">
            <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-sm">
              <h2 id="actividad" className="font-headline-sm text-headline-sm font-bold text-primary">Actividad</h2>
            </div>
            <div className="mb-space-md flex flex-wrap gap-space-sm">
              <FormularioModal titulo="Registrar una nota" etiquetaAbrir="Registrar nota" etiquetaGuardar="Guardar nota" accion={registrarInteraccion} variante="secundario">
                <input type="hidden" name="presupuesto_id" value={pr.id} />
                <input type="hidden" name="empresa_id" value={pr.empresa_id} />
                <input type="hidden" name="contacto_id" value={pr.contacto_id ?? ''} />
                <input type="hidden" name="oportunidad_id" value={pr.oportunidad_id ?? ''} />
                <CamposInteraccion />
              </FormularioModal>
              <FormularioModal titulo="Programar una actividad" etiquetaAbrir="Programar actividad" etiquetaGuardar="Guardar actividad" accion={guardarTarea} variante="secundario">
                <input type="hidden" name="presupuesto_id" value={pr.id} />
                <input type="hidden" name="empresa_id" value={pr.empresa_id} />
                <input type="hidden" name="contacto_id" value={pr.contacto_id ?? ''} />
                <input type="hidden" name="oportunidad_id" value={pr.oportunidad_id ?? ''} />
                <CamposTarea perfiles={perfiles} />
              </FormularioModal>
            </div>

            {tareas.length === 0 && notas.length === 0 ? (
              <Vacio>Sin actividad. Registra una llamada o programa un seguimiento.</Vacio>
            ) : (
              <ol className="space-y-space-sm">
                {tareas.map((t) => (
                  <li key={t.id} className="rounded-xl bg-surface-container-low p-space-sm">
                    <p className="font-label-md text-[13px] font-bold text-on-surface">
                      {t.estado === 'completada' ? '✓' : '○'} {ETIQUETAS_TAREA[t.tipo]}: {t.titulo}
                    </p>
                    <p className="font-body-sm text-[12px] text-on-surface-variant">
                      {fechaYHora(t.fecha_vencimiento)} · {t.perfiles?.nombre_completo ?? 'Sin asignar'}
                    </p>
                  </li>
                ))}
                {notas.map((n) => (
                  <li key={n.id} className="rounded-xl bg-surface-container-lowest p-space-sm shadow-tier-1">
                    <p className="font-label-md text-[13px] font-bold text-on-surface">{ETIQUETAS_INTERACCION[n.tipo]}: {n.asunto}</p>
                    {n.descripcion && <p className="whitespace-pre-wrap font-body-sm text-[13px] text-on-surface-variant">{n.descripcion}</p>}
                    <p className="font-body-sm text-[11px] text-on-surface-variant">{fechaYHora(n.fecha)} · {n.perfiles?.nombre_completo ?? '—'}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {pr.notas_internas && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">Notas internas</p>
              <p className="mt-1 whitespace-pre-wrap font-body-sm text-[13px] text-on-surface-variant">{pr.notas_internas}</p>
            </Tarjeta>
          )}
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
