import { Copiloto } from '@/components/asistente/Copiloto';
import { configuracionAgente } from '@/lib/agente/bucle';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { registrarInteraccion, guardarTarea } from '@/app/actions/crm';
import { anadirServicio } from '@/app/actions/oportunidades';
import { crearPresupuesto } from '@/app/actions/ventas';
import { CamposInteraccion } from '@/components/CamposInteraccion';
import { CamposLineaServicio } from '@/components/CamposLineaServicio';
import { CamposTarea } from '@/components/CamposTarea';
import { FichaOportunidad } from '@/components/FichaOportunidad';
import { FormularioModal } from '@/components/FormularioModal';
import { LineasServicio } from '@/components/LineasServicio';
import { CamposPresupuesto } from '@/components/ventas/CamposPresupuesto';
import { CabeceraPagina, Chip, ChipEstado, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { euros, fecha, fechaCorta, fechaHora, importe } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { ESTADO_PRESUPUESTO, type PresupuestoVista } from '@/types/ventas';
import {
  ETIQUETAS_ESTADO, ETIQUETAS_INTERACCION,
  type InteraccionConAutor, type Oportunidad, type Perfil,
  type Servicio, type TareaConRelaciones,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FichaOportunidadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  const puedeVender = tieneRol(perfil, 'admin', 'comercial');

  // Todo depende solo del id: la oportunidad y lo relacionado se piden a la vez
  const [{ data }, perfilesRes, serviciosRes, lineasRes, interaccionesRes, tareasRes, presupuestosRes, empresasRes, contactosRes] = await Promise.all([
    supabase.from('oportunidades').select('*').eq('id', id).single(),
    supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo'),
    supabase.from('servicios').select('*').eq('activo', true).order('nombre'),
    supabase
      .from('oportunidad_servicios')
      .select('*, servicios:servicio_id(id,nombre,precio_base)')
      .eq('oportunidad_id', id),
    supabase
      .from('interacciones')
      .select('*, perfiles:creado_por(id,nombre_completo)')
      .eq('oportunidad_id', id)
      .order('fecha', { ascending: false }),
    supabase
      .from('tareas')
      .select('*, perfiles:asignado_a(id,nombre_completo), oportunidades:oportunidad_id(id,titulo,empresa), contactos:contacto_id(id,nombre,email)')
      .eq('oportunidad_id', id)
      .order('fecha_vencimiento'),
    supabase.from('vista_presupuestos').select('*').eq('oportunidad_id', id).order('fecha_creacion', { ascending: false }),
    puedeVender ? supabase.from('empresas').select('id, nombre, cif, dias_pago').order('nombre') : Promise.resolve({ data: [] }),
    puedeVender ? supabase.from('contactos').select('id, nombre, apellidos, empresa_id').order('nombre') : Promise.resolve({ data: [] }),
  ]);
  if (!data) notFound();
  const oportunidad = data as Oportunidad;
  const presupuestos = (presupuestosRes.data ?? []) as PresupuestoVista[];

  const perfiles = (perfilesRes.data ?? []) as Perfil[];
  const servicios = (serviciosRes.data ?? []) as Servicio[];
  const lineas = (lineasRes.data ?? []) as unknown as Array<{
    servicio_id: string; cantidad: number; precio_unitario: number;
    servicios: { id: string; nombre: string; precio_base: number } | null;
  }>;
  const interacciones = (interaccionesRes.data ?? []) as unknown as InteraccionConAutor[];
  const tareas = (tareasRes.data ?? []) as unknown as TareaConRelaciones[];

  return (
    <>
      <CabeceraPagina
        sobretitulo={`Oportunidad · ${ETIQUETAS_ESTADO[oportunidad.estado]}`}
        titulo={oportunidad.titulo ?? oportunidad.empresa}
      >
        <div className="flex flex-wrap gap-space-sm">
          <FormularioModal
            titulo="Registrar interacción"
            etiquetaAbrir="Registrar interacción"
            accion={registrarInteraccion}
            variante="secundario"
          >
            <input type="hidden" name="oportunidad_id" value={oportunidad.id} />
            <input type="hidden" name="contacto_id" value={oportunidad.contacto_id ?? ''} />
            <input type="hidden" name="empresa_id" value={oportunidad.empresa_id ?? ''} />
            <CamposInteraccion />
          </FormularioModal>

          <FormularioModal
            titulo="Nueva tarea"
            etiquetaAbrir="Nueva tarea"
            accion={guardarTarea}
          >
            <input type="hidden" name="oportunidad_id" value={oportunidad.id} />
            <input type="hidden" name="contacto_id" value={oportunidad.contacto_id ?? ''} />
            <input type="hidden" name="empresa_id" value={oportunidad.empresa_id ?? ''} />
            <CamposTarea perfiles={perfiles} />
          </FormularioModal>
        </div>
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <Metrica valor={euros(oportunidad.valor_estimado)} etiqueta="Valor del negocio" />
        <Metrica valor={`${oportunidad.probabilidad}%`} etiqueta="Probabilidad de éxito" acento="text-brand-teal" />
        <Metrica valor={euros(oportunidad.valor_ponderado)} etiqueta="Valor ponderado" acento="text-brand-emerald" />
        <Metrica
          valor={fechaCorta(oportunidad.fecha_cierre_prevista)}
          etiqueta="Cierre previsto"
          nota={oportunidad.fecha_cierre_real ? `Cerrada el ${fechaCorta(oportunidad.fecha_cierre_real)}` : undefined}
        />
      </section>

      <div className="grid grid-cols-1 gap-space-lg lg:grid-cols-3">
        <div className="space-y-space-md">
          <FichaOportunidad oportunidad={oportunidad} perfiles={perfiles} />

          <Tarjeta>
            <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
              Contacto de origen
            </p>
            <p className="mt-space-sm font-title-md text-title-md font-bold text-on-surface">
              {oportunidad.nombre}
            </p>
            <p className="font-body-sm text-[13px] text-on-surface-variant">{oportunidad.empresa}</p>
            <div className="mt-space-sm space-y-0.5">
              <a href={`mailto:${oportunidad.email}`} className="block truncate font-body-sm text-[13px] text-secondary hover:underline">
                {oportunidad.email}
              </a>
              {oportunidad.telefono && (
                <a href={`tel:${oportunidad.telefono}`} className="block font-body-sm text-[13px] text-on-surface-variant hover:underline">
                  {oportunidad.telefono}
                </a>
              )}
            </div>
            <div className="mt-space-md flex gap-space-sm">
              {oportunidad.contacto_id && (
                <Link href={`/contactos/${oportunidad.contacto_id}`} className="font-label-md text-[13px] text-secondary hover:underline">
                  Ver contacto
                </Link>
              )}
              {oportunidad.empresa_id && (
                <Link href={`/empresas/${oportunidad.empresa_id}`} className="font-label-md text-[13px] text-secondary hover:underline">
                  Ver empresa
                </Link>
              )}
            </div>

            {oportunidad.mensaje && (
              <p className="mt-space-md whitespace-pre-wrap border-t border-surface-container-high/60 pt-space-md font-body-sm text-[13px] text-on-surface-variant">
                {oportunidad.mensaje}
              </p>
            )}
          </Tarjeta>
        </div>

        <div className="space-y-space-xl lg:col-span-2">
          {/* -------------------------------------------- Servicios */}
          <section>
            <TituloSeccion
              accion={
                <FormularioModal
                  titulo="Añadir servicio"
                  etiquetaAbrir="Añadir servicio"
                  accion={anadirServicio}
                  variante="secundario"
                >
                  <input type="hidden" name="oportunidad_id" value={oportunidad.id} />
                  <CamposLineaServicio servicios={servicios} />
                </FormularioModal>
              }
            >
              Servicios de interés
            </TituloSeccion>
            <LineasServicio oportunidadId={oportunidad.id} lineas={lineas} />
          </section>

          {/* -------------------------------------------- Presupuestos (Ventas) */}
          <section>
            <TituloSeccion
              accion={puedeVender ? (
                <FormularioModal titulo="Nuevo presupuesto" etiquetaAbrir="Crear presupuesto" etiquetaGuardar="Crear presupuesto" accion={crearPresupuesto} variante="secundario">
                  <CamposPresupuesto
                    empresas={(empresasRes.data ?? []) as never}
                    contactos={(contactosRes.data ?? []) as never}
                    oportunidades={[{ id: oportunidad.id, titulo: oportunidad.titulo, empresa: oportunidad.empresa, empresa_id: oportunidad.empresa_id }]}
                    inicial={{ empresa_id: oportunidad.empresa_id, oportunidad_id: oportunidad.id, contacto_id: oportunidad.contacto_id }}
                  />
                </FormularioModal>
              ) : undefined}
            >
              Presupuestos
            </TituloSeccion>
            {presupuestos.length === 0 ? (
              <Vacio>
                Aún no hay presupuestos para esta oportunidad.
                {!oportunidad.empresa_id && puedeVender ? ' Al crearlo, elige la empresa cliente.' : ''}
              </Vacio>
            ) : (
              <ul className="space-y-space-sm">
                {presupuestos.map((pr) => (
                  <li key={pr.id}>
                    <Link href={`/ventas/presupuestos/${pr.id}`} className="block">
                      <Tarjeta className="flex flex-wrap items-center justify-between gap-space-sm transition-shadow hover:shadow-tier-2">
                        <span className="font-title-md text-[14px] font-bold text-secondary">{pr.numero}</span>
                        <span className="font-body-sm text-[13px] text-on-surface-variant">válido hasta {fecha(pr.valido_hasta)}</span>
                        <span className="font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(pr.total)}</span>
                        <ChipEstado estado={ESTADO_PRESUPUESTO[pr.estado_visible]} />
                      </Tarjeta>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* -------------------------------------------- Tareas */}
          <section>
            <TituloSeccion>Tareas asociadas</TituloSeccion>
            <div className="space-y-space-sm">
              {tareas.map((t) => (
                <Tarjeta key={t.id}>
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="min-w-0">
                      <p className="font-title-md text-[14px] font-bold text-on-surface">{t.titulo}</p>
                      <p className="mt-0.5 font-body-sm text-[12px] text-on-surface-variant">
                        Vence {fechaHora(t.fecha_vencimiento)}
                        {t.perfiles ? ` · ${t.perfiles.nombre_completo}` : ''}
                      </p>
                    </div>
                    <Chip tono={t.estado === 'completada' ? 'bg-brand-emerald-tint text-brand-emerald' : 'bg-surface-container text-on-surface-variant'}>
                      {t.estado}
                    </Chip>
                  </div>
                </Tarjeta>
              ))}
              {tareas.length === 0 && <Vacio>Sin tareas para esta oportunidad.</Vacio>}
            </div>
          </section>

          {/* -------------------------------------------- Historial */}
          <section>
            <TituloSeccion>Historial</TituloSeccion>
            <ol className="space-y-space-sm">
              {interacciones.map((i) => (
                <li key={i.id}>
                  <Tarjeta>
                    <div className="flex items-start justify-between gap-space-sm">
                      <div className="min-w-0">
                        <p className="font-title-md text-[14px] font-bold text-on-surface">{i.asunto}</p>
                        {i.descripcion && (
                          <p className="mt-1 whitespace-pre-wrap font-body-sm text-[13px] text-on-surface-variant">
                            {i.descripcion}
                          </p>
                        )}
                        <p className="mt-space-sm font-body-sm text-[11px] text-on-surface-variant/70">
                          {fechaHora(i.fecha)}
                          {i.perfiles ? ` · ${i.perfiles.nombre_completo}` : ''}
                        </p>
                      </div>
                      <Chip tono="bg-secondary/10 text-secondary">{ETIQUETAS_INTERACCION[i.tipo]}</Chip>
                    </div>
                  </Tarjeta>
                </li>
              ))}
              {interacciones.length === 0 && <Vacio>Sin interacciones registradas.</Vacio>}
            </ol>
          </section>
        </div>
      </div>
      {configuracionAgente().configurado && (
        <Copiloto tipo="oportunidad" id={oportunidad.id} titulo={oportunidad.titulo ?? oportunidad.empresa}
          sugerencias={['Resume esta oportunidad y su última actividad', '¿Qué tareas tiene pendientes?', 'Propón el siguiente paso']} />
      )}
    </>
  );
}
