import { randomUUID } from 'node:crypto';

import Link from 'next/link';

import { contratarCandidato, guardarCandidato } from '@/app/actions/rrhh';
import { FormularioModal } from '@/components/FormularioModal';
import { FaseCandidato } from '@/components/rrhh-cliente';
import { CamposCandidato, CamposContratar } from '@/components/rrhh-ui';
import { CabeceraPagina, Metrica } from '@/components/ui';
import { fechaCorta, hora, tiempoRelativo } from '@/lib/formato';
import { enlacesFirmados, exigirAdminRrhh } from '@/lib/rrhh';
import { clienteSupabase } from '@/lib/sesion';
import { ETIQUETAS_CANDIDATO, FASES_SELECCION, type CambioFase, type Candidato } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

const PUNTO: Record<string, string> = {
  recibido: 'bg-outline',
  entrevista: 'bg-[#5598e7]',
  prueba: 'bg-[#256abf]',
  oferta: 'bg-[#eda100]',
  contratado: 'bg-brand-emerald',
  descartado: 'bg-error',
};

export default async function SeleccionPage() {
  const supabase = await clienteSupabase();
  // El permiso se comprueba a la vez que salen las consultas (RLS ya las limita a RRHH)
  const sesionP = exigirAdminRrhh();
  sesionP.catch(() => {}); // si hay que redirigir, se relanza al esperarla más abajo

  const [candidatosRes, cambiosRes, correosRes] = await Promise.all([
    supabase.from('candidatos').select('*').order('fecha_creacion', { ascending: false }).limit(1000),
    supabase.from('candidatos_cambios_fase').select('*, perfiles:hecho_por(nombre_completo)')
      .order('hecho_en', { ascending: false }).limit(5000),
    supabase.from('empleados').select('email_corporativo').not('email_corporativo', 'is', null),
  ]);
  await sesionP;
  const candidatos = (candidatosRes.data ?? []) as Candidato[];
  const cambios = (cambiosRes.data ?? []) as CambioFase[];
  // Para que la confirmación de «Contratar» enseñe el correo exacto (con número si hace falta).
  const correos = ((correosRes.data ?? []) as { email_corporativo: string }[]).map((e) => e.email_corporativo);
  const cvs = await enlacesFirmados(supabase, candidatos.map((c) => c.cv_path));

  const enProceso = candidatos.filter((c) => !['contratado', 'descartado'].includes(c.estado)).length;
  const contratados = candidatos.filter((c) => c.estado === 'contratado').length;

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Selección">
        <FormularioModal titulo="Nuevo candidato" etiquetaAbrir="Nuevo candidato" etiquetaGuardar="Añadir candidato" accion={guardarCandidato}>
          <CamposCandidato id={randomUUID()} />
        </FormularioModal>
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={String(enProceso)} etiqueta="En proceso" />
        <Metrica valor={String(contratados)} etiqueta="Contratados" acento="text-brand-emerald" />
        <Metrica valor={String(candidatos.length)} etiqueta="Candidatos en total" />
      </section>

      <div className="-mx-1 flex gap-space-md overflow-x-auto px-1 pb-space-sm">
        {FASES_SELECCION.map((fase) => {
          const items = candidatos.filter((c) => c.estado === fase);
          return (
            <section key={fase} aria-label={ETIQUETAS_CANDIDATO[fase]} className="flex w-72 shrink-0 flex-col rounded-xl bg-surface-container-low/70 p-space-sm shadow-tier-1">
              <header className="mb-space-sm flex items-center justify-between px-space-sm pt-space-sm">
                <span className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${PUNTO[fase]}`} aria-hidden />
                  <h2 className="font-title-md text-[15px] font-bold text-primary">{ETIQUETAS_CANDIDATO[fase]}</h2>
                </span>
                <span className="rounded-full bg-surface-container-highest px-2.5 py-0.5 font-label-sm text-[11px] font-bold text-on-surface-variant">{items.length}</span>
              </header>

              <div className="flex flex-col gap-space-sm">
                {items.map((c) => {
                  const cv = c.cv_path ? cvs.get(c.cv_path) : null;
                  return (
                    <article key={c.id} className="rounded-lg bg-surface-container-lowest p-space-md shadow-tier-1">
                      <p className="font-title-md text-[14px] font-bold text-on-surface">{c.nombre} {c.apellidos ?? ''}</p>
                      <p className="font-body-sm text-[12px] text-on-surface-variant">{c.puesto}</p>
                      <p className="mt-1 truncate font-body-sm text-[12px] text-secondary">{c.email}</p>
                      <p className="font-body-sm text-[11px] text-on-surface-variant/80">Recibido {tiempoRelativo(c.fecha_creacion)}</p>
                      {c.notas && <p className="mt-1 line-clamp-2 font-body-sm text-[12px] text-on-surface-variant">{c.notas}</p>}

                      {(() => {
                        const suyos = cambios.filter((h) => h.candidato_id === c.id);
                        if (suyos.length === 0) return null;
                        return (
                          <details className="mt-space-sm rounded-md bg-surface-container-low/70 px-2 py-1">
                            <summary className="flex min-h-9 cursor-pointer items-center font-label-md text-[12px] font-bold text-secondary">
                              Historial ({suyos.length})
                            </summary>
                            <ol className="space-y-1 pb-1">
                              {suyos.map((h) => (
                                <li key={h.id} className="font-body-sm text-[12px] text-on-surface">
                                  {h.fase_anterior ? `${ETIQUETAS_CANDIDATO[h.fase_anterior]} → ` : 'Alta en '}
                                  <strong>{ETIQUETAS_CANDIDATO[h.fase_nueva]}</strong>
                                  <span className="block text-on-surface-variant">
                                    {fechaCorta(h.hecho_en)} {hora(h.hecho_en)}{h.perfiles?.nombre_completo ? ` · ${h.perfiles.nombre_completo}` : ''}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          </details>
                        );
                      })()}

                      <div className="mt-space-sm flex items-center gap-space-sm">
                        {cv ? (
                          <a href={cv} target="_blank" rel="noopener" className="font-label-md text-[12px] font-bold text-secondary hover:underline">Ver CV</a>
                        ) : (
                          <span className="font-body-sm text-[12px] text-on-surface-variant/70">Sin CV</span>
                        )}
                        {c.empleado_id && (
                          <Link href={`/rrhh/empleados/${c.empleado_id}`} className="font-label-md text-[12px] font-bold text-secondary hover:underline">Ver ficha</Link>
                        )}
                      </div>

                      {c.estado !== 'contratado' && (
                        <div className="mt-space-sm space-y-space-sm border-t border-surface-container-high/60 pt-space-sm">
                          <FaseCandidato id={c.id} estado={c.estado} />
                          {c.estado !== 'descartado' && (
                            <FormularioModal titulo={`Contratar a ${c.nombre}`} etiquetaAbrir="Contratar" etiquetaGuardar="Contratar y crear ficha" accion={contratarCandidato} variante="secundario">
                              <CamposContratar candidato={c} correosExistentes={correos} />
                            </FormularioModal>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
                {items.length === 0 && (
                  <p className="rounded-lg border-2 border-dashed border-outline-variant/50 py-6 text-center font-body-sm text-[12px] text-on-surface-variant/70">
                    Nadie en esta fase
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
