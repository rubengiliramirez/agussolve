import Link from 'next/link';
import { notFound } from 'next/navigation';

import { registrarInteraccion, guardarTarea } from '@/app/actions/crm';
import { anadirServicio } from '@/app/actions/oportunidades';
import { CamposInteraccion } from '@/components/CamposInteraccion';
import { CamposTarea } from '@/components/CamposTarea';
import { FichaOportunidad } from '@/components/FichaOportunidad';
import { FormularioModal } from '@/components/FormularioModal';
import { LineasServicio } from '@/components/LineasServicio';
import { CabeceraPagina, Campo, Chip, claseInput, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { euros, fechaHora } from '@/lib/formato';
import { sesionActual } from '@/lib/sesion';
import {
  ETIQUETAS_ESTADO, ETIQUETAS_INTERACCION,
  type InteraccionConAutor, type Oportunidad, type Perfil,
  type Servicio, type TareaConRelaciones,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FichaOportunidadPage({ params }: { params: { id: string } }) {
  const { supabase } = await sesionActual();

  const { data } = await supabase.from('oportunidades').select('*').eq('id', params.id).single();
  if (!data) notFound();
  const oportunidad = data as Oportunidad;

  const [perfilesRes, serviciosRes, lineasRes, interaccionesRes, tareasRes] = await Promise.all([
    supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo'),
    supabase.from('servicios').select('*').eq('activo', true).order('nombre'),
    supabase
      .from('oportunidad_servicios')
      .select('*, servicios:servicio_id(id,nombre,precio_base)')
      .eq('oportunidad_id', oportunidad.id),
    supabase
      .from('interacciones')
      .select('*, perfiles:creado_por(id,nombre_completo)')
      .eq('oportunidad_id', oportunidad.id)
      .order('fecha', { ascending: false }),
    supabase
      .from('tareas')
      .select('*, perfiles:asignado_a(id,nombre_completo), oportunidades:oportunidad_id(id,titulo,empresa), contactos:contacto_id(id,nombre,email)')
      .eq('oportunidad_id', oportunidad.id)
      .order('fecha_vencimiento'),
  ]);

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
          valor={oportunidad.fecha_cierre_prevista ?? '—'}
          etiqueta="Cierre previsto"
          nota={oportunidad.fecha_cierre_real ? `Cerrada el ${oportunidad.fecha_cierre_real}` : undefined}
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
                  <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
                    <div className="sm:col-span-3">
                      <Campo etiqueta="Servicio" nombre="servicio_id">
                        <select id="servicio_id" name="servicio_id" required className={claseInput}>
                          {servicios.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nombre} — {euros(s.precio_base)}
                            </option>
                          ))}
                        </select>
                      </Campo>
                    </div>
                    <Campo etiqueta="Cantidad" nombre="cantidad">
                      <input id="cantidad" name="cantidad" type="number" min="1" defaultValue={1} className={claseInput} />
                    </Campo>
                    <div className="sm:col-span-2">
                      <Campo etiqueta="Precio unitario (€)" nombre="precio_unitario">
                        <input id="precio_unitario" name="precio_unitario" type="number" min="0" step="100" defaultValue={0} className={claseInput} />
                      </Campo>
                    </div>
                  </div>
                  <p className="font-body-sm text-[12px] text-on-surface-variant">
                    El valor total de la oportunidad se recalcula solo: lo hace un trigger de
                    Postgres, no la aplicación.
                  </p>
                </FormularioModal>
              }
            >
              Servicios de interés
            </TituloSeccion>
            <LineasServicio oportunidadId={oportunidad.id} lineas={lineas} />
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
    </>
  );
}
