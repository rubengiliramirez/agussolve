import Link from 'next/link';

import {
  BarraParteDelTodo, BarrasHorizontales, ColumnasApiladas, Leyenda, TarjetaGrafico,
} from '@/components/graficos';
import { CabeceraPagina, Chip, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { COLORES_GRAFICO } from '@/lib/colores-grafico';
import { ingresosPorMes, leadsPorSemana, mesesRecientes, semanasRecientes } from '@/lib/estadisticas';
import { euros, fechaHora, finDeHoyMadrid, horaMadridAISO, tiempoRelativo } from '@/lib/formato';
import { comprobar, sesionActual } from '@/lib/sesion';
import {
  COLUMNAS_PIPELINE, ETIQUETAS_ESTADO, ETIQUETAS_INTERACCION, FASES_ABIERTAS,
  type InteraccionConAutor, type Oportunidad, type ResumenPipeline, type TareaConRelaciones,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ResumenPage() {
  const { supabase, perfil } = await sesionActual();

  const ahora = new Date();
  const finDelDia = finDeHoyMadrid();
  const semanas = semanasRecientes(12);
  const meses = mesesRecientes(6);

  // Los totales salen de la vista agregada (una fila por fase), no de
  // descargar todas las oportunidades: así no hay tope de 1000 filas.
  const [
    resumenRes, calientesRes, tareasRes, interaccionesRes, leadsRes, ganadasRes, cargaRes,
  ] = await Promise.all([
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
    // Para los gráficos: solo las columnas necesarias, nunca filas enteras.
    supabase
      .from('oportunidades')
      .select('fecha_creacion, origen')
      .gte('fecha_creacion', horaMadridAISO(`${semanas[0]}T00:00`)!)
      .limit(5000),
    supabase
      .from('oportunidades')
      .select('fecha_cierre_real, valor_estimado')
      .eq('estado', 'cerrado_ganado')
      .gte('fecha_cierre_real', meses[0])
      .limit(5000),
    supabase
      .from('oportunidades')
      .select('asignado_a, prioridad, perfiles:asignado_a(nombre_completo)')
      .in('estado', FASES_ABIERTAS)
      .limit(5000),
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

  // ---------------------------------------------------------------- gráficos
  const porSemana = leadsPorSemana(
    (leadsRes.data ?? []) as Array<{ fecha_creacion: string; origen?: string | null }>,
    semanas,
  );
  const estaSemana = porSemana[porSemana.length - 1];
  const semanaPasada = porSemana[porSemana.length - 2];
  const leadsEstaSemana = estaSemana.web + estaSemana.crm;
  const diferencia = leadsEstaSemana - (semanaPasada.web + semanaPasada.crm);
  const totalWeb = porSemana.reduce((s, w) => s + w.web, 0);
  const totalCrm = porSemana.reduce((s, w) => s + w.crm, 0);

  const ingresosMes = ingresosPorMes(
    (ganadasRes.data ?? []) as Array<{ fecha_cierre_real: string | null; valor_estimado: number }>,
    meses,
  );
  const hayIngresos = ingresosMes.some((m) => m.importe > 0);

  const embudo = COLUMNAS_PIPELINE
    .filter((c) => c.estado !== 'cerrado_perdido')
    .map((c, i) => {
      const f = fase(c.estado);
      return {
        etiqueta: c.titulo,
        valor: Number(f?.num_oportunidades ?? 0),
        color: COLORES_GRAFICO.rampa[i],
        detalle: euros(Number(f?.valor_total ?? 0)),
        href: '/pipeline',
        tooltip: [
          { nombre: 'Oportunidades', valor: String(Number(f?.num_oportunidades ?? 0)) },
          { nombre: 'Valor', valor: euros(Number(f?.valor_total ?? 0)) },
          { nombre: 'Ponderado', valor: euros(Number(f?.valor_ponderado ?? 0)) },
        ],
      };
    });

  const carga = new Map<string, number>();
  const prioridades = { alta: 0, media: 0, baja: 0 };
  let sinAsignar = 0;
  for (const o of (cargaRes.data ?? []) as unknown as Array<{
    asignado_a: string | null; prioridad: 'alta' | 'media' | 'baja'; perfiles: { nombre_completo: string } | null;
  }>) {
    if (o.prioridad in prioridades) prioridades[o.prioridad] += 1;
    if (!o.asignado_a) sinAsignar += 1;
    else {
      const nombre = o.perfiles?.nombre_completo ?? 'Sin nombre';
      carga.set(nombre, (carga.get(nombre) ?? 0) + 1);
    }
  }
  const filasCarga = [
    // Lo que nadie atiende va primero y resaltado: es lo que hay que repartir.
    ...(sinAsignar > 0
      ? [{ etiqueta: 'Sin asignar', valor: sinAsignar, color: COLORES_GRAFICO.resaltado, href: '/pipeline' }]
      : []),
    ...[...carga.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([nombre, valor]) => ({ etiqueta: nombre, valor, color: COLORES_GRAFICO.apagado })),
  ];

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

      {/* --------------------------------------------------- Gráficos */}
      <section aria-label="Gráficos de leads y oportunidades" className="mb-space-xl grid grid-cols-1 gap-space-md xl:grid-cols-3">
        <TarjetaGrafico
          className="xl:col-span-2"
          titulo="Leads nuevos por semana"
          subtitulo={`${leadsEstaSemana} esta semana · ${diferencia === 0 ? 'igual que' : `${diferencia > 0 ? '+' : '−'}${Math.abs(diferencia)} respecto a`} la anterior`}
          extra={
            <Leyenda
              series={[
                { nombre: 'Formulario web', color: COLORES_GRAFICO.web, detalle: String(totalWeb) },
                { nombre: 'Alta en el CRM', color: COLORES_GRAFICO.crm, detalle: String(totalCrm) },
              ]}
            />
          }
        >
          <ColumnasApiladas
            resumenTabla="Leads nuevos por semana en las últimas 12 semanas, por origen"
            series={[
              { nombre: 'Formulario web', color: COLORES_GRAFICO.web },
              { nombre: 'Alta en el CRM', color: COLORES_GRAFICO.crm },
            ]}
            grupos={porSemana.map((w) => ({ etiqueta: w.etiqueta, titulo: w.titulo, valores: [w.web, w.crm] }))}
            etiquetaCada={2}
            alto={220}
          />
        </TarjetaGrafico>

        <TarjetaGrafico titulo="Estado de las oportunidades" subtitulo={`${numTotal} en total`}>
          <BarraParteDelTodo
            resumenTabla="Oportunidades abiertas, ganadas y perdidas"
            partes={[
              { nombre: 'Abiertas', valor: numAbiertas, color: COLORES_GRAFICO.crm },
              { nombre: 'Ganadas', valor: numGanadas, color: COLORES_GRAFICO.web },
              { nombre: 'Perdidas', valor: numCerradas - numGanadas, color: COLORES_GRAFICO.perdida },
            ]}
          />
          <p className="mt-space-md font-body-sm text-[13px] text-on-surface-variant">
            {numCerradas > 0 ? (
              <>
                Se gana <strong className="text-primary">{tasaConversion} %</strong> de lo que se cierra
                ({numGanadas} de {numCerradas}).
              </>
            ) : (
              'Aún no hay oportunidades cerradas para calcular la conversión.'
            )}
          </p>

          <div className="mt-auto border-t border-surface-container-high/60 pt-space-md">
            <h3 className="mb-space-sm font-label-md text-[13px] font-bold text-primary">Prioridad de las abiertas</h3>
            <BarraParteDelTodo
              resumenTabla="Oportunidades abiertas por prioridad"
              partes={[
                { nombre: 'Alta', valor: prioridades.alta, color: COLORES_GRAFICO.resaltado },
                { nombre: 'Media', valor: prioridades.media, color: COLORES_GRAFICO.crm },
                { nombre: 'Baja', valor: prioridades.baja, color: COLORES_GRAFICO.apagado },
              ]}
            />
          </div>
        </TarjetaGrafico>

        <TarjetaGrafico titulo="Embudo de ventas" subtitulo="Oportunidades por fase y su valor">
          <BarrasHorizontales resumenTabla="Oportunidades y valor por fase del embudo" filas={embudo} />
        </TarjetaGrafico>

        <TarjetaGrafico titulo="Carga por responsable" subtitulo="Oportunidades abiertas de cada persona">
          {filasCarga.length > 0 ? (
            <BarrasHorizontales resumenTabla="Oportunidades abiertas por responsable" filas={filasCarga} />
          ) : (
            <Vacio>No hay oportunidades abiertas.</Vacio>
          )}
          {sinAsignar > 0 && (
            <p className="mt-auto pt-space-md font-body-sm text-[12px] text-on-surface-variant">
              Asigna un responsable desde la ficha de cada oportunidad.
            </p>
          )}
        </TarjetaGrafico>

        <TarjetaGrafico titulo="Ingresos cerrados por mes" subtitulo="Últimos 6 meses, por fecha de cierre">
          {hayIngresos ? (
            <ColumnasApiladas
              resumenTabla="Ingresos cerrados por mes en los últimos 6 meses"
              unidad="euros"
              alto={150}
              series={[{ nombre: 'Ingresos', color: COLORES_GRAFICO.web }]}
              grupos={ingresosMes.map((m) => ({ etiqueta: m.etiqueta, titulo: `${m.titulo} · ${m.negocios} negocios`, valores: [m.importe] }))}
            />
          ) : (
            <Vacio>
              Aún no hay negocios ganados con importe. El importe sale de los servicios que
              añades en la ficha de cada oportunidad.
            </Vacio>
          )}
        </TarjetaGrafico>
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
