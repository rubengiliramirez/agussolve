import Link from 'next/link';

import { guardarEvaluacion } from '@/app/actions/rrhh';
import { FormularioModal } from '@/components/FormularioModal';
import { Avatar, CamposEvaluacion, Estrellas } from '@/components/rrhh-ui';
import { CabeceraPagina, Metrica, Tarjeta, Vacio } from '@/components/ui';
import { enlacesFirmados, exigirAdminRrhh, trimestreActual, trimestresRecientes } from '@/lib/rrhh';
import { clienteSupabase } from '@/lib/sesion';
import { nombreCompleto, type Empleado, type Evaluacion, type EvaluacionesExistentes } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

export default async function EvaluacionesPage() {
  const supabase = await clienteSupabase();
  // El permiso se comprueba a la vez que salen las consultas (RLS ya las limita a RRHH)
  const sesionP = exigirAdminRrhh();
  sesionP.catch(() => {}); // si hay que redirigir, se relanza al esperarla más abajo
  const trimestres = trimestresRecientes(4);
  const actual = trimestreActual();

  const [empleadosRes, evaluacionesRes] = await Promise.all([
    supabase.from('empleados').select('*').eq('estado', 'activo').order('nombre'),
    supabase.from('evaluaciones').select('*').gte('anio', trimestres[0].anio).limit(5000),
  ]);
  const { miEmpleado } = await sesionP;

  const empleados = (empleadosRes.data ?? []) as Empleado[];
  const evaluaciones = (evaluacionesRes.data ?? []) as Evaluacion[];
  const fotos = await enlacesFirmados(supabase, empleados.map((e) => e.foto_path));

  const nota = (empleadoId: string, anio: number, t: number) =>
    evaluaciones.find((e) => e.empleado_id === empleadoId && e.anio === anio && e.trimestre === t);

  // Para avisar antes de sustituir una evaluación que ya existe.
  const existentes: EvaluacionesExistentes = Object.fromEntries(
    evaluaciones.map((e) => [`${e.empleado_id}|${e.anio}-${e.trimestre}`, { puntuacion: e.puntuacion }]),
  );
    // Nadie se evalúa a sí mismo: su propia fila no ofrece «Evaluar».
  const evaluables = empleados.filter((e) => e.id !== miEmpleado?.id);

  const delTrimestre = evaluaciones.filter((e) => e.anio === actual.anio && e.trimestre === actual.trimestre);
  const mediaEquipo = delTrimestre.length ? delTrimestre.reduce((s, e) => s + e.puntuacion, 0) / delTrimestre.length : 0;

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Evaluaciones">
        <FormularioModal titulo="Nueva evaluación" etiquetaAbrir="Nueva evaluación" etiquetaGuardar="Guardar evaluación" accion={guardarEvaluacion}>
          <CamposEvaluacion empleados={evaluables} existentes={existentes} />
        </FormularioModal>
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={`${delTrimestre.length}/${empleados.length}`} etiqueta={`Evaluados en el T${actual.trimestre}`} />
        <Metrica valor={mediaEquipo ? mediaEquipo.toFixed(1).replace('.', ',') : '—'} etiqueta="Media del equipo" acento="text-[#a86f00]" nota="sobre 5, este trimestre" />
        <Metrica valor={String(empleados.length - delTrimestre.length)} etiqueta="Pendientes de evaluar" />
      </section>

      {empleados.length > 0 ? (
        <Tarjeta className="!p-0 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left">
            <thead className="border-b border-surface-container-high bg-surface-container-low/60">
              <tr>
                <th scope="col" className="px-space-md py-2 font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Empleado</th>
                {trimestres.map((t) => (
                  <th key={t.etiqueta} scope="col" className="px-2 py-2 text-center font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">{t.etiqueta}</th>
                ))}
                <th scope="col" className="px-2 py-2 text-center font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Media</th>
                <th scope="col" className="px-space-md py-2"><span className="sr-only">Acción</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-high/60">
              {empleados.map((e) => {
                const notas = trimestres.map((t) => nota(e.id, t.anio, t.trimestre));
                const validas = notas.filter((n): n is Evaluacion => Boolean(n));
                const media = validas.length ? validas.reduce((s, n) => s + n.puntuacion, 0) / validas.length : 0;
                return (
                  <tr key={e.id} className="hover:bg-surface-container-low/50">
                    <td className="px-space-md py-2.5">
                      <Link href={`/rrhh/empleados/${e.id}`} className="flex items-center gap-2 font-body-md text-[14px] font-semibold text-on-surface hover:underline">
                        <Avatar nombre={nombreCompleto(e)} url={e.foto_path ? fotos.get(e.foto_path) : null} tamano="sm" />
                        <span>
                          {nombreCompleto(e)}
                          <span className="block font-body-sm text-[12px] font-normal text-on-surface-variant">{e.puesto}</span>
                        </span>
                      </Link>
                      {validas.length > 0 && (
                        // Los comentarios, a la vista con clic o teclado (no dependen del ratón).
                        <details className="mt-1">
                          <summary className="flex min-h-9 cursor-pointer items-center font-label-md text-[12px] font-bold text-secondary">
                            Comentarios ({validas.length})
                          </summary>
                          <ul className="max-w-md space-y-1 pb-1">
                            {validas.map((n) => (
                              <li key={n.id} className="font-body-sm text-[12px] text-on-surface">
                                <strong>T{n.trimestre} {n.anio} · {n.puntuacion}/5:</strong> {n.comentario}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                    {notas.map((n, i) => (
                      <td key={trimestres[i].etiqueta} className="px-2 py-2.5 text-center">
                        {n ? (
                          <span className="inline-flex flex-col items-center">
                            <span className="font-title-md text-[15px] font-bold text-on-surface">{n.puntuacion}</span>
                            <Estrellas valor={n.puntuacion} tamano={11} />
                          </span>
                        ) : (
                          <span className="text-on-surface-variant/60">—</span>
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-center font-title-md text-[15px] font-bold text-primary">{media ? media.toFixed(1).replace('.', ',') : '—'}</td>
                    <td className="px-space-md py-2.5 text-right">
                      {e.id === miEmpleado?.id ? (
                        <span className="font-body-sm text-[12px] text-on-surface-variant">Te evalúa otra persona</span>
                      ) : (
                        <FormularioModal titulo={`Evaluar a ${e.nombre}`} etiquetaAbrir={notas[notas.length - 1] ? 'Cambiar nota' : 'Evaluar'} etiquetaGuardar="Guardar evaluación" accion={guardarEvaluacion} variante="secundario">
                          <CamposEvaluacion
                            empleadoId={e.id}
                            existentes={existentes}
                            inicial={notas[notas.length - 1] ? {
                              puntuacion: notas[notas.length - 1]!.puntuacion,
                              comentario: notas[notas.length - 1]!.comentario,
                            } : undefined}
                          />
                        </FormularioModal>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Tarjeta>
      ) : (
        <Vacio>No hay empleados activos que evaluar.</Vacio>
      )}
      <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant/70">
        Pulsa «Comentarios» para leerlos. Cada trabajador ve solo sus propias evaluaciones, en su espacio.
      </p>
    </>
  );
}
