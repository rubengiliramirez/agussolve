import {
  anadirTareaEmpleado, guardarEmpleado, guardarEvaluacion, quitarTareaEmpleado, solicitarVacaciones, subirNomina,
} from '@/app/actions/rrhh';
import { AccesoEmpleado } from '@/components/AccesoEmpleado';
import { FirmaNomina } from '@/components/FirmaNomina';
import { FormularioModal } from '@/components/FormularioModal';
import { BotonFichar, BotonQuitar, CancelarVacaciones, CasillaInicio, RevisarVacaciones } from '@/components/rrhh-cliente';
import {
  Avatar, CamposEmpleado, CamposEvaluacion, CamposNomina, CamposVacaciones, Estrellas, Progreso,
} from '@/components/rrhh-ui';
import { Campo, Chip, claseInput, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { euros, fechaCorta, fechaHora, hora, hoyMadrid } from '@/lib/formato';
import {
  enlacesFirmados, estadoJornada, filtroJornadas, horasYMinutos, inicioHoyISO, inicioSemanaISO,
  minutosTrabajados, saldoVacaciones, sesionRrhh,
} from '@/lib/rrhh';
import type { Perfil } from '@/types/database';
import {
  ETIQUETAS_VACACIONES, MESES, nombreCompleto, TONO_VACACIONES,
  type Empleado, type Evaluacion, type EvaluacionHistorial, type Fichaje, type Nomina, type PlantillaOnboarding,
  type TareaOnboarding, type Vacaciones,
} from '@/types/rrhh';

/**
 * Ficha completa de un empleado. La usan dos pantallas:
 *  - /rrhh/empleados/[id]  → un admin gestionando a alguien (o a sí mismo).
 *  - /rrhh                 → "Mi espacio" de cualquier trabajador.
 * Lo que se puede hacer depende de quién mira: el admin edita, evalúa, sube
 * nóminas y marca las tareas del primer día; el titular ficha, pide vacaciones y
 * firma sus nóminas.
 */
export async function FichaEmpleado({ empleado }: { empleado: Empleado }) {
  const { supabase, admin, miEmpleado } = await sesionRrhh();
  const esPropia = miEmpleado?.id === empleado.id;

  const hace60 = new Date(Date.now() - 60 * 86400000).toISOString();

  const [fichajesRes, vacacionesRes, tareasRes, evaluacionesRes, nominasRes, perfilesRes, festivosRes, plantillaRes, historialRes] = await Promise.all([
    supabase.from('fichajes').select('*').eq('empleado_id', empleado.id)
      .or(filtroJornadas(hace60)).order('entrada', { ascending: false }).limit(300),
    supabase.from('vacaciones').select('*').eq('empleado_id', empleado.id)
      .order('fecha_inicio', { ascending: false }).limit(50),
    supabase.from('tareas_onboarding').select('*, perfiles:completada_por(nombre_completo)').eq('empleado_id', empleado.id).order('orden'),
    supabase.from('evaluaciones').select('*').eq('empleado_id', empleado.id)
      .order('anio', { ascending: false }).order('trimestre', { ascending: false }),
    supabase.from('nominas').select('*').eq('empleado_id', empleado.id)
      .order('anio', { ascending: false }).order('mes', { ascending: false }).limit(24),
    admin ? supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo') : Promise.resolve({ data: [] }),
    supabase.from('festivos').select('fecha').gte('fecha', hoyMadrid()),
    admin ? supabase.from('plantilla_onboarding').select('*').eq('activa', true).order('orden') : Promise.resolve({ data: [] }),
    supabase.from('evaluaciones_historial').select('*').eq('empleado_id', empleado.id).order('cambiada_en', { ascending: false }),
  ]);

  const fichajes = (fichajesRes.data ?? []) as Fichaje[];
  const vacaciones = (vacacionesRes.data ?? []) as Vacaciones[];
  const tareas = (tareasRes.data ?? []) as TareaOnboarding[];
  const evaluaciones = (evaluacionesRes.data ?? []) as Evaluacion[];
  const nominas = (nominasRes.data ?? []) as Nomina[];
  const perfiles = (perfilesRes.data ?? []) as Perfil[];

  const enlaces = await enlacesFirmados(supabase, [
    empleado.foto_path,
    admin ? empleado.cv_path : null,
    ...nominas.flatMap((n) => [n.pdf_path, n.pdf_firmado_path, n.firma_path]),
  ]);

  const inicioHoy = inicioHoyISO();
  const inicioSemana = inicioSemanaISO();
  const jornada = estadoJornada(fichajes);
  const minutosHoy = minutosTrabajados(fichajes, inicioHoy);
  const minutosSemana = minutosTrabajados(fichajes, inicioSemana);
  const saldo = saldoVacaciones(empleado, vacaciones);
  const festivos = ((festivosRes.data ?? []) as { fecha: string }[]).map((f) => f.fecha);
  // Días ya pedidos o aprobados por año, para la previsión del formulario.
  const ocupadosPorAnio: Record<string, number> = {};
  for (const v of vacaciones) {
    if (v.estado !== 'pendiente' && v.estado !== 'aprobada') continue;
    const anio = v.fecha_inicio.slice(0, 4);
    ocupadosPorAnio[anio] = (ocupadosPorAnio[anio] ?? 0) + v.dias;
  }
  const hechas = tareas.filter((t) => t.completada).length;
  // Tareas de la plantilla que esta ficha todavía no tiene (para «Añadir tarea»).
  const titulosSuyos = new Set(tareas.map((t) => t.titulo.toLowerCase()));
  const plantillaQueFalta = ((plantillaRes.data ?? []) as PlantillaOnboarding[])
    .filter((p) => !titulosSuyos.has(p.titulo.toLowerCase()));
  const media = evaluaciones.length
    ? evaluaciones.reduce((s, e) => s + e.puntuacion, 0) / evaluaciones.length
    : 0;
  const nombre = nombreCompleto(empleado);
  const historial = (historialRes.data ?? []) as EvaluacionHistorial[];
  const existentes = Object.fromEntries(
    evaluaciones.map((e) => [`${empleado.id}|${e.anio}-${e.trimestre}`, { puntuacion: e.puntuacion }]),
  );

  return (
    <>
      {/* --------------------------------------------------- cabecera */}
      <Tarjeta className="mb-space-lg !p-space-lg">
        <div className="flex flex-wrap items-center gap-space-lg">
          <Avatar nombre={nombre} url={empleado.foto_path ? enlaces.get(empleado.foto_path) : null} tamano="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-md text-headline-md font-bold tracking-tight text-primary">{nombre}</h1>
              <Chip tono={empleado.estado === 'activo' ? 'bg-brand-emerald-tint text-on-secondary-fixed-variant' : 'bg-error-container text-on-error-container'}>
                {empleado.estado === 'activo' ? 'Activo' : 'De baja'}
              </Chip>
              {jornada.dentro && <Chip tono="bg-secondary/10 text-secondary">Trabajando ahora</Chip>}
            </div>
            <p className="mt-0.5 font-body-md text-[15px] text-on-surface-variant">
              {empleado.puesto}{empleado.departamento ? ` · ${empleado.departamento}` : ''}
            </p>
            <dl className="mt-space-sm flex flex-wrap gap-x-space-lg gap-y-1 font-body-sm text-[13px]">
              {empleado.email_corporativo && (
                <div><dt className="sr-only">Correo</dt><dd><a className="text-secondary hover:underline" href={`mailto:${empleado.email_corporativo}`}>{empleado.email_corporativo}</a></dd></div>
              )}
              {empleado.telefono && <div><dt className="sr-only">Teléfono</dt><dd className="text-on-surface">{empleado.telefono}</dd></div>}
              <div><dt className="inline text-on-surface-variant">Alta: </dt><dd className="inline text-on-surface">{fechaCorta(empleado.fecha_alta)}</dd></div>
              {admin && empleado.cv_path && enlaces.get(empleado.cv_path) && (
                <div><dt className="sr-only">CV</dt><dd><a className="font-bold text-secondary hover:underline" href={enlaces.get(empleado.cv_path)} target="_blank" rel="noopener">Ver CV</a></dd></div>
              )}
              {admin && (
                <div><dt className="inline text-on-surface-variant">Cuenta CRM: </dt><dd className="inline text-on-surface">{empleado.perfil_id ? 'vinculada' : 'sin vincular'}</dd></div>
              )}
            </dl>
          </div>
          {admin && (
            <div className="flex flex-wrap gap-space-sm">
              {(empleado.estado === 'activo' || empleado.perfil_id) && (
                <AccesoEmpleado empleadoId={empleado.id} nombre={empleado.nombre} tieneCuenta={Boolean(empleado.perfil_id)} />
              )}
              <FormularioModal titulo="Editar ficha" etiquetaAbrir="Editar ficha" etiquetaGuardar="Guardar" accion={guardarEmpleado} variante="secundario">
              <CamposEmpleado id={empleado.id} empleado={empleado} perfiles={perfiles} />
            </FormularioModal>
            </div>
          )}
        </div>
      </Tarjeta>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        {/* ------------------------------------------------ jornada */}
        <section>
          <TituloSeccion>Jornada</TituloSeccion>
          <Tarjeta>
            {esPropia ? (
              <BotonFichar dentro={jornada.dentro} desde={jornada.desde} olvido={jornada.olvido} />
            ) : (
              <p className="font-body-md text-[14px] text-on-surface">
                {jornada.olvido
                  ? `! Entrada sin salida desde el ${fechaCorta(jornada.olvido)} a las ${hora(jornada.olvido)}`
                  : jornada.dentro ? `Trabajando desde las ${hora(jornada.desde)}` : 'Ahora mismo está fuera.'}
              </p>
            )}
            <div className="mt-space-md grid grid-cols-2 gap-space-sm">
              <div className="rounded-lg bg-surface-container-low p-space-sm">
                <p className="font-headline-sm text-[18px] font-bold text-primary">{horasYMinutos(minutosHoy)}</p>
                <p className="font-body-sm text-[11px] uppercase tracking-[0.06em] text-on-surface-variant">Hoy</p>
              </div>
              <div className="rounded-lg bg-surface-container-low p-space-sm">
                <p className="font-headline-sm text-[18px] font-bold text-primary">{horasYMinutos(minutosSemana)}</p>
                <p className="font-body-sm text-[11px] uppercase tracking-[0.06em] text-on-surface-variant">Esta semana</p>
              </div>
            </div>
            <h3 className="mt-space-md font-label-md text-[13px] font-bold text-primary">Últimas jornadas</h3>
            {fichajes.length > 0 ? (
              <ul className="mt-1 divide-y divide-surface-container-high/50">
                {fichajes.slice(0, 6).map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 py-1.5 font-body-sm text-[13px]">
                    <span className="text-on-surface">{fechaCorta(f.entrada)}</span>
                    <span className="tabular-nums text-on-surface-variant">
                      {hora(f.entrada)} – {f.salida ? hora(f.salida) : f.entrada === jornada.desde ? 'en curso' : '! sin salida'}
                      {f.salida && <span className="ml-2 font-semibold text-on-surface">{horasYMinutos(minutosTrabajados([f]))}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 font-body-sm text-[13px] text-on-surface-variant">Sin fichajes en los últimos 60 días.</p>
            )}
          </Tarjeta>
        </section>

        {/* ------------------------------------------------ vacaciones */}
        <section>
          <TituloSeccion
            accion={
              (esPropia || admin) && (
                <FormularioModal titulo="Pedir vacaciones" etiquetaAbrir={esPropia ? 'Pedir vacaciones' : 'Registrar'} etiquetaGuardar="Enviar solicitud" accion={solicitarVacaciones} variante="secundario">
                  <CamposVacaciones
                    empleadoId={esPropia ? undefined : empleado.id}
                    festivos={festivos}
                    derecho={empleado.dias_vacaciones}
                    ocupadosPorAnio={ocupadosPorAnio}
                  />
                </FormularioModal>
              )
            }
          >
            Vacaciones
          </TituloSeccion>
          <Tarjeta>
            <div className="grid grid-cols-3 gap-space-sm text-center">
              <div><p className="font-headline-sm text-[22px] font-bold text-primary">{saldo.disponibles}</p><p className="font-body-sm text-[11px] text-on-surface-variant">disponibles</p></div>
              <div><p className="font-headline-sm text-[22px] font-bold text-primary">{saldo.usados}</p><p className="font-body-sm text-[11px] text-on-surface-variant">aprobados</p></div>
              <div><p className="font-headline-sm text-[22px] font-bold text-primary">{saldo.pedidos}</p><p className="font-body-sm text-[11px] text-on-surface-variant">pendientes</p></div>
            </div>
            <p className="mt-1 text-center font-body-sm text-[11px] text-on-surface-variant">de {empleado.dias_vacaciones} días laborables este año</p>

            {vacaciones.length > 0 ? (
              <ul className="mt-space-md divide-y divide-surface-container-high/50">
                {vacaciones.slice(0, 8).map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <p className="font-body-md text-[14px] text-on-surface">
                        {fechaCorta(v.fecha_inicio)} – {fechaCorta(v.fecha_fin)}
                      </p>
                      <p className="font-body-sm text-[12px] text-on-surface-variant">
                        {v.dias} {v.dias === 1 ? 'día' : 'días'}{v.motivo ? ` · ${v.motivo}` : ''}
                      </p>
                      {v.estado === 'rechazada' && v.comentario_revision && (
                        <p className="mt-0.5 font-body-sm text-[12px] text-on-error-container">Motivo del rechazo: {v.comentario_revision}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Chip tono={TONO_VACACIONES[v.estado]}>{ETIQUETAS_VACACIONES[v.estado]}</Chip>
                      {v.estado === 'pendiente' && admin && !esPropia && (
                        <RevisarVacaciones id={v.id} descripcion={`${nombre} · ${fechaCorta(v.fecha_inicio)} – ${fechaCorta(v.fecha_fin)} · ${v.dias} días`} />
                      )}
                      {v.estado === 'pendiente' && esPropia && <CancelarVacaciones id={v.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-space-md font-body-sm text-[13px] text-on-surface-variant">Todavía no hay solicitudes.</p>
            )}
          </Tarjeta>
        </section>

        {/* ------------------------------------------------ tareas del primer día */}
        <section>
          <TituloSeccion
            accion={
              admin && (
                <FormularioModal titulo={`Añadir tarea a ${empleado.nombre}`} etiquetaAbrir="Añadir tarea" etiquetaGuardar="Añadir tarea" accion={anadirTareaEmpleado} variante="secundario">
                  <input type="hidden" name="empleado_id" value={empleado.id} />
                  <fieldset className="space-y-1">
                    <legend className="font-label-md text-[13px] font-bold text-primary">De la plantilla</legend>
                    {plantillaQueFalta.length > 0 ? (
                      plantillaQueFalta.map((p) => (
                        <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-surface-container-low">
                          <input type="checkbox" name="de_plantilla" value={p.id} className="h-5 w-5 shrink-0 accent-brand-teal" />
                          <span className="font-body-md text-[14px] text-on-surface">{p.titulo}</span>
                        </label>
                      ))
                    ) : (
                      <p className="font-body-sm text-[13px] text-on-surface-variant">Ya tiene todas las tareas de la plantilla.</p>
                    )}
                  </fieldset>
                  <Campo etiqueta="O escribe una tarea nueva" nombre="titulo">
                    <input id="titulo" name="titulo" minLength={3} maxLength={120} placeholder="Por ejemplo: recoger la llave de la oficina" className={claseInput} />
                  </Campo>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg bg-surface-container-low px-3 py-2.5">
                    <input type="checkbox" name="guardar_en_plantilla" value="si" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-teal" />
                    <span className="font-body-md text-[14px] text-on-surface">
                      Guardar la tarea nueva también en la plantilla
                      <span className="block font-body-sm text-[12px] text-on-surface-variant">
                        La tendrán las fichas que se creen a partir de ahora. A las fichas que ya existen no se les añade.
                      </span>
                    </span>
                  </label>
                </FormularioModal>
              )
            }
          >
            Tareas del primer día
          </TituloSeccion>
          <Tarjeta>
            <Progreso hechas={hechas} total={tareas.length} />
            {tareas.length > 0 ? (
              <div className="mt-space-sm">
                {tareas.map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <CasillaInicio
                        id={t.id}
                        titulo={t.titulo}
                        completada={t.completada}
                        editable={admin}
                        detalle={t.completada_en
                          ? `Marcada${t.perfiles?.nombre_completo ? ` por ${t.perfiles.nombre_completo}` : ''} el ${fechaCorta(t.completada_en)} a las ${hora(t.completada_en)}`
                          : undefined}
                      />
                    </div>
                    {admin && (t.fija
                      ? <span className="shrink-0 px-3 py-2.5 font-body-sm text-[12px] text-on-surface-variant">Obligatoria</span>
                      : <BotonQuitar nombre={t.titulo} accion={quitarTareaEmpleado.bind(null, t.id)} />)}
                  </div>
                ))}
              </div>
            ) : (
              <Vacio>Sin tareas de inicio.</Vacio>
            )}
            {!admin && hechas < tareas.length && (
              <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">Las marca el equipo de RRHH a medida que se completan.</p>
            )}
          </Tarjeta>
        </section>

        {/* ------------------------------------------------ evaluaciones */}
        <section className="xl:col-span-1">
          <TituloSeccion
            accion={
              admin && !esPropia && (
                <FormularioModal titulo={`Evaluar a ${empleado.nombre}`} etiquetaAbrir="Evaluar" etiquetaGuardar="Guardar evaluación" accion={guardarEvaluacion} variante="secundario">
                  <CamposEvaluacion empleadoId={empleado.id} existentes={existentes} />
                </FormularioModal>
              )
            }
          >
            Evaluaciones
          </TituloSeccion>
          <Tarjeta>
            {evaluaciones.length > 0 ? (
              <>
                <div className="flex items-center gap-space-sm">
                  <span className="font-headline-md text-[28px] font-bold text-primary">{media.toFixed(1).replace('.', ',')}</span>
                  <div>
                    <Estrellas valor={media} />
                    <p className="font-body-sm text-[12px] text-on-surface-variant">media de {evaluaciones.length} trimestre{evaluaciones.length > 1 ? 's' : ''}</p>
                  </div>
                </div>
                <ul className="mt-space-md space-y-space-sm">
                  {evaluaciones.map((e) => (
                    <li key={e.id} className="rounded-lg bg-surface-container-low p-space-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label-md text-[13px] font-bold text-primary">T{e.trimestre} {e.anio}</span>
                        <span className="flex items-center gap-1.5"><Estrellas valor={e.puntuacion} tamano={14} /><span className="font-body-sm text-[12px] font-bold text-on-surface">{e.puntuacion}/5</span></span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap font-body-sm text-[13px] text-on-surface-variant">{e.comentario}</p>
                      {(() => {
                        const anteriores = historial.filter((h) => h.evaluacion_id === e.id);
                        if (anteriores.length === 0) return null;
                        return (
                          <details className="mt-1">
                            <summary className="flex min-h-9 cursor-pointer items-center font-label-md text-[12px] font-bold text-secondary">
                              Versiones anteriores ({anteriores.length})
                            </summary>
                            <ul className="space-y-1">
                              {anteriores.map((h) => (
                                <li key={h.id} className="border-l-2 border-outline-variant pl-2 font-body-sm text-[12px] text-on-surface-variant">
                                  <strong className="text-on-surface">{h.puntuacion}/5</strong> · cambiada el {fechaCorta(h.cambiada_en)}
                                  <span className="block whitespace-pre-wrap">{h.comentario}</span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        );
                      })()}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="font-body-sm text-[13px] text-on-surface-variant">Todavía no tiene evaluaciones.</p>
            )}
          </Tarjeta>
        </section>

        {/* ------------------------------------------------ nóminas */}
        <section className="xl:col-span-2">
          <TituloSeccion
            accion={
              admin && (
                <FormularioModal titulo={`Subir nómina de ${empleado.nombre}`} etiquetaAbrir="Subir nómina" etiquetaGuardar="Guardar nómina" accion={subirNomina} variante="secundario">
                  <CamposNomina empleadoId={empleado.id} />
                </FormularioModal>
              )
            }
          >
            Nóminas
          </TituloSeccion>
          <Tarjeta className="!p-0">
            {nominas.length > 0 ? (
              <ul className="divide-y divide-surface-container-high/60">
                {nominas.map((n) => {
                  const periodo = `${MESES[n.mes - 1]} ${n.anio}`;
                  const pdf = enlaces.get(n.pdf_path);
                  const firmado = n.pdf_firmado_path ? enlaces.get(n.pdf_firmado_path) : null;
                  return (
                    <li key={n.id} className="flex flex-wrap items-center justify-between gap-space-sm px-space-md py-3">
                      <div className="min-w-0">
                        <p className="font-title-md text-[14px] font-bold text-on-surface">{periodo}</p>
                        <p className="font-body-sm text-[12px] text-on-surface-variant">
                          {n.importe_neto !== null ? `${euros(n.importe_neto)} netos · ` : ''}
                          {n.firmada_en ? `Firmada el ${fechaHora(n.firmada_en)}` : 'Pendiente de firma'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-space-sm">
                        <Chip tono={n.firmada_en ? 'bg-brand-emerald-tint text-on-secondary-fixed-variant' : 'bg-surface-container-highest text-on-surface-variant'}>
                          {n.firmada_en ? 'Firmada' : 'Sin firmar'}
                        </Chip>
                        {pdf && <a href={pdf} target="_blank" rel="noopener" className="font-label-md text-[13px] font-bold text-secondary hover:underline">PDF</a>}
                        {firmado && <a href={firmado} target="_blank" rel="noopener" className="font-label-md text-[13px] font-bold text-secondary hover:underline">PDF firmado</a>}
                        {esPropia && !n.firmada_en && pdf && (
                          <FirmaNomina nominaId={n.id} empleadoId={empleado.id} pdfUrl={pdf} firmante={nombre} periodo={periodo} />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="p-space-md font-body-sm text-[13px] text-on-surface-variant">Todavía no hay nóminas.</p>
            )}
          </Tarjeta>
        </section>
      </div>
    </>
  );
}
