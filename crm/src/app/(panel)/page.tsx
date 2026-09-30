import Link from 'next/link';

import { CabeceraPagina, Chip, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { euros, fechaHora, finDeHoyMadrid, tiempoRelativo } from '@/lib/formato';
import { comprobar, sesionActual } from '@/lib/sesion';
import {
  ETIQUETAS_ESTADO, ETIQUETAS_INTERACCION, FASES_ABIERTAS,
  type InteraccionConAutor, type Oportunidad, type ResumenPipeline, type TareaConRelaciones,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ResumenPage() {
  const { supabase, perfil } = await sesionActual();

  const ahora = new Date();
  const finDelDia = finDeHoyMadrid();

  // Los totales salen de la vista agregada (una fila por fase), no de
  // descargar todas las oportunidades: así no hay tope de 1000 filas.
  const [resumenRes, calientesRes, tareasRes, interaccionesRes] = await Promise.all([
    supabase.from('vista_resumen_pipeline').select('*'),
    supabase
      .from('oportunidades')
      .select('*')
      .in('estado', FASES_ABIERTAS)
      .order('valor_ponderado', { ascending: false })
      .limit(6),
    supabase
      .from('tareas')
      .select('*, perfiles:asignado_a(id,nombre_completo), oportunidades:oportunidad_id(id,titulo,empresa), contactos:contacto_id(id,nombre,email)')
      .eq('estado', 'pendiente')
      .lte('fecha_vencimiento', finDelDia)
      .order('fecha_vencimiento', { ascending: true })
      .limit(8),
    supabase
      .from('interacciones')
      .select('*, perfiles:creado_por(id,nombre_completo)')
      .order('fecha', { ascending: false })
      .limit(6),
  ]);

  const resumen = comprobar(resumenRes, 'el resumen del pipeline') as ResumenPipeline[];
  const calientes = comprobar(calientesRes, 'las oportunidades') as Oportunidad[];
  const tareas = (tareasRes.data ?? []) as unknown as TareaConRelaciones[];
  const interacciones = (interaccionesRes.data ?? []) as unknown as InteraccionConAutor[];

  const fase = (estado: string) => resumen.find((r) => r.estado === estado);
  const abiertasResumen = resumen.filter((r) => FASES_ABIERTAS.includes(r.estado));

  const numAbiertas = abiertasResumen.reduce((s, r) => s + Number(r.num_oportunidades), 0);
  const numTotal = resumen.reduce((s, r) => s + Number(r.num_oportunidades), 0);
  const numGanadas = Number(fase('cerrado_ganado')?.num_oportunidades ?? 0);
  const numCerradas = numGanadas + Number(fase('cerrado_perdido')?.num_oportunidades ?? 0);

  const prevision = abiertasResumen.reduce((s, r) => s + Number(r.valor_ponderado), 0);
  const ingresos = Number(fase('cerrado_ganado')?.valor_total ?? 0);
  const tasaConversion = numCerradas ? Math.round((numGanadas / numCerradas) * 100) : 0;

  const vencidas = tareas.filter((t) => new Date(t.fecha_vencimiento) < ahora);

  return (
    <>
      <CabeceraPagina
        sobretitulo="Panel de control"
        titulo={`Hola, ${perfil?.nombre_completo?.split(' ')[0] ?? ''}`}
      >
        <Link
          href="/pipeline"
          className="rounded-lg bg-surface-container-highest px-4 py-2.5 font-label-md text-[14px] font-bold text-primary transition-colors hover:bg-surface-container-high"
        >
          Ir al pipeline
        </Link>
      </CabeceraPagina>

      <section className="mb-space-xl grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <Metrica
          valor={String(numAbiertas)}
          etiqueta="Oportunidades abiertas"
          nota={`${numTotal} en total`}
        />
        <Metrica
          valor={euros(prevision)}
          etiqueta="Previsión ponderada"
          acento="text-brand-teal"
          nota="Valor × probabilidad"
        />
        <Metrica
          valor={euros(ingresos)}
          etiqueta="Ingresos cerrados"
          acento="text-brand-emerald"
          nota={`${numGanadas} negocios ganados`}
        />
        <Metrica
          valor={`${tasaConversion}%`}
          etiqueta="Tasa de conversión"
          acento={tasaConversion >= 50 ? 'text-brand-emerald' : 'text-primary'}
          nota={`sobre ${numCerradas} cerradas`}
        />
      </section>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-2">
        {/* ------------------------------------------------ Agenda de hoy */}
        <section>
          <TituloSeccion
            accion={
              <Link href="/agenda" className="font-label-md text-[13px] text-secondary hover:underline">
                Ver toda la agenda
              </Link>
            }
          >
            Para hoy
          </TituloSeccion>

          {vencidas.length > 0 && (
            <p className="mb-space-sm rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
              {vencidas.length} {vencidas.length === 1 ? 'tarea vencida' : 'tareas vencidas'}
            </p>
          )}

          <div className="flex flex-col gap-space-sm">
            {tareas.map((tarea) => {
              const vencida = new Date(tarea.fecha_vencimiento) < ahora;
              return (
                <Tarjeta key={tarea.id}>
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="min-w-0">
                      <p className="truncate font-title-md text-title-md font-bold text-on-surface">
                        {tarea.titulo}
                      </p>
                      <p className="mt-0.5 font-body-sm text-[12px] text-on-surface-variant">
                        {tarea.oportunidades?.empresa ?? tarea.contactos?.nombre ?? 'Sin vincular'}
                        {' · '}
                        <span className={vencida ? 'font-bold text-error' : ''}>
                          {tiempoRelativo(tarea.fecha_vencimiento)}
                        </span>
                      </p>
                    </div>
                    <Chip tono={vencida ? 'bg-error-container text-on-error-container' : 'bg-surface-container text-on-surface-variant'}>
                      {tarea.prioridad}
                    </Chip>
                  </div>
                </Tarjeta>
              );
            })}
            {tareas.length === 0 && <Vacio>No tienes nada pendiente para hoy.</Vacio>}
          </div>
        </section>

        {/* ------------------------------------------- Actividad reciente */}
        <section>
          <TituloSeccion>Última actividad</TituloSeccion>
          <div className="flex flex-col gap-space-sm">
            {interacciones.map((interaccion) => (
              <Tarjeta key={interaccion.id}>
                <div className="flex items-start justify-between gap-space-sm">
                  <div className="min-w-0">
                    <p className="truncate font-title-md text-title-md font-bold text-on-surface">
                      {interaccion.asunto}
                    </p>
                    {interaccion.descripcion && (
                      <p className="mt-0.5 line-clamp-2 font-body-sm text-[12px] text-on-surface-variant">
                        {interaccion.descripcion}
                      </p>
                    )}
                    <p className="mt-1 font-body-sm text-[11px] text-on-surface-variant">
                      {fechaHora(interaccion.fecha)}
                      {interaccion.perfiles && ` · ${interaccion.perfiles.nombre_completo}`}
                    </p>
                  </div>
                  <Chip tono="bg-secondary/10 text-secondary">
                    {ETIQUETAS_INTERACCION[interaccion.tipo]}
                  </Chip>
                </div>
              </Tarjeta>
            ))}
            {interacciones.length === 0 && <Vacio>Todavía no hay interacciones registradas.</Vacio>}
          </div>
        </section>
      </div>

      {/* ------------------------------------------- Oportunidades calientes */}
      <section className="mt-space-xl">
        <TituloSeccion>Mayor valor en juego</TituloSeccion>
        <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-3">
          {calientes.map((o) => (
              <Link key={o.id} href={`/oportunidades/${o.id}`}>
                <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
                  <div className="flex items-start justify-between gap-space-sm">
                    <p className="font-title-md text-title-md font-bold text-on-surface">
                      {o.titulo ?? o.empresa}
                    </p>
                    <Chip>{ETIQUETAS_ESTADO[o.estado]}</Chip>
                  </div>
                  <p className="mt-1 font-body-sm text-[12px] text-on-surface-variant">{o.empresa}</p>
                  <div className="mt-space-md flex items-end justify-between">
                    <span className="font-headline-sm text-headline-sm font-bold text-primary">
                      {euros(o.valor_estimado)}
                    </span>
                    <span className="font-body-sm text-[12px] text-on-surface-variant">
                      {o.probabilidad}% · {euros(o.valor_ponderado)}
                    </span>
                  </div>
                </Tarjeta>
              </Link>
            ))}
          {calientes.length === 0 && <Vacio>No hay oportunidades abiertas.</Vacio>}
        </div>
      </section>
    </>
  );
}
