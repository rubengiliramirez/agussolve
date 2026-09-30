import { CabeceraPagina, Chip, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { euros } from '@/lib/formato';
import { comprobar, sesionActual } from '@/lib/sesion';
import {
  COLUMNAS_PIPELINE, FASES_ABIERTAS,
  type EvolucionMensual, type Oportunidad, type RendimientoComercial, type ResumenPipeline,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function InformesPage() {
  const { supabase } = await sesionActual();

  const [pipelineRes, rendimientoRes, evolucionRes, perdidasRes] = await Promise.all([
    supabase.from('vista_resumen_pipeline').select('*'),
    supabase.from('vista_rendimiento_comercial').select('*'),
    supabase.from('vista_evolucion_mensual').select('*'),
    supabase.from('oportunidades').select('*').eq('estado', 'cerrado_perdido'),
  ]);

  const pipeline = comprobar(pipelineRes, 'el resumen del pipeline') as ResumenPipeline[];
  const rendimiento = (rendimientoRes.data ?? []) as RendimientoComercial[];
  const evolucion = (evolucionRes.data ?? []) as EvolucionMensual[];
  const perdidas = (perdidasRes.data ?? []) as Oportunidad[];

  const porEstado = new Map(pipeline.map((p) => [p.estado, p]));

  const totalAbierto = pipeline
    .filter((p) => FASES_ABIERTAS.includes(p.estado))
    .reduce((s, p) => s + Number(p.valor_total), 0);
  const previsionTotal = pipeline
    .filter((p) => FASES_ABIERTAS.includes(p.estado))
    .reduce((s, p) => s + Number(p.valor_ponderado), 0);
  const ganado = Number(porEstado.get('cerrado_ganado')?.valor_total ?? 0);
  const numGanadas = Number(porEstado.get('cerrado_ganado')?.num_oportunidades ?? 0);
  const numPerdidas = Number(porEstado.get('cerrado_perdido')?.num_oportunidades ?? 0);
  const conversion = numGanadas + numPerdidas > 0
    ? Math.round((numGanadas / (numGanadas + numPerdidas)) * 100)
    : 0;
  const ticketMedio = numGanadas > 0 ? ganado / numGanadas : 0;

  // Escala del embudo: la fase más poblada marca el 100% de la barra.
  const maximoEmbudo = Math.max(1, ...pipeline.map((p) => Number(p.num_oportunidades)));
  const maximoIngresos = Math.max(1, ...evolucion.map((e) => Number(e.ingresos)));

  return (
    <>
      <CabeceraPagina sobretitulo="Métricas en tiempo real" titulo="Informes" />

      <section className="mb-space-xl grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <Metrica valor={euros(totalAbierto)} etiqueta="Valor en el embudo" />
        <Metrica valor={euros(previsionTotal)} etiqueta="Previsión de ingresos" acento="text-brand-teal" nota="Ponderada por probabilidad" />
        <Metrica valor={euros(ganado)} etiqueta="Ingresos cerrados" acento="text-brand-emerald" nota={`${numGanadas} negocios`} />
        <Metrica valor={`${conversion}%`} etiqueta="Tasa de conversión" nota={`Ticket medio ${euros(ticketMedio)}`} />
      </section>

      {/* ------------------------------------------------ Embudo por fases */}
      <section className="mb-space-xl">
        <TituloSeccion>Embudo por fases</TituloSeccion>
        <Tarjeta>
          <div className="space-y-space-md">
            {COLUMNAS_PIPELINE.map((columna) => {
              const fila = porEstado.get(columna.estado);
              const num = Number(fila?.num_oportunidades ?? 0);
              const valor = Number(fila?.valor_total ?? 0);
              const ancho = Math.round((num / maximoEmbudo) * 100);

              return (
                <div key={columna.estado}>
                  <div className="mb-1 flex items-baseline justify-between gap-space-sm">
                    <span className="font-label-md text-[13px] font-bold text-primary">
                      {columna.titulo}
                    </span>
                    <span className="font-body-sm text-[12px] text-on-surface-variant">
                      {num} · {euros(valor)}
                    </span>
                  </div>
                  <div
                    className="h-6 overflow-hidden rounded-full bg-surface-container"
                    role="img"
                    aria-label={`${columna.titulo}: ${num} oportunidades por ${euros(valor)}`}
                  >
                    <div
                      className={`h-full rounded-full ${columna.punto} transition-all`}
                      style={{ width: `${Math.max(ancho, num > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Tarjeta>
      </section>

      {/* -------------------------------------- Rendimiento del equipo */}
      <section className="mb-space-xl">
        <TituloSeccion>Rendimiento por comercial</TituloSeccion>
        <Tarjeta>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead>
                <tr className="border-b border-surface-container-high text-left">
                  <Th>Comercial</Th>
                  <Th alineado="center">Negocios</Th>
                  <Th alineado="center">Ganados</Th>
                  <Th alineado="center">Perdidos</Th>
                  <Th alineado="right">Facturado</Th>
                  <Th alineado="right">Previsión</Th>
                  <Th alineado="center">Tareas</Th>
                </tr>
              </thead>
              <tbody>
                {rendimiento.map((r) => {
                  const cerrados = Number(r.ganadas) + Number(r.perdidas);
                  const tasa = cerrados > 0 ? Math.round((Number(r.ganadas) / cerrados) * 100) : 0;
                  return (
                    <tr key={r.perfil_id} className="border-b border-surface-container-high/40 last:border-0">
                      <td className="py-space-sm">
                        <p className="font-title-md text-[14px] font-bold text-on-surface">
                          {r.nombre_completo}
                        </p>
                        <p className="font-body-sm text-[11px] text-on-surface-variant">
                          {cerrados > 0 ? `${tasa}% de conversión` : 'Sin cierres aún'}
                        </p>
                      </td>
                      <Td alineado="center">{r.oportunidades_totales}</Td>
                      <Td alineado="center"><span className="font-bold text-brand-emerald">{r.ganadas}</span></Td>
                      <Td alineado="center"><span className="text-error">{r.perdidas}</span></Td>
                      <Td alineado="right"><span className="font-bold text-primary">{euros(r.ingresos_cerrados)}</span></Td>
                      <Td alineado="right">{euros(r.prevision_pipeline)}</Td>
                      <Td alineado="center">{r.tareas_pendientes}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rendimiento.length === 0 && <Vacio>No hay comerciales dados de alta.</Vacio>}
        </Tarjeta>
      </section>

      {/* -------------------------------------- Evolución mensual */}
      <section className="mb-space-xl">
        <TituloSeccion>Evolución mensual</TituloSeccion>
        <Tarjeta>
          {evolucion.length === 0 ? (
            <Vacio>Sin datos suficientes todavía.</Vacio>
          ) : (
            <div className="space-y-space-sm">
              {evolucion.slice(-12).map((mes) => (
                <div key={mes.mes} className="flex items-center gap-space-md">
                  <span className="w-24 shrink-0 font-label-md text-[12px] font-bold text-on-surface-variant">
                    {new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit' })
                      .format(new Date(mes.mes))}
                  </span>
                  <div className="h-5 flex-1 overflow-hidden rounded-full bg-surface-container">
                    <div
                      className="h-full rounded-full bg-brand-emerald"
                      style={{ width: `${Math.round((Number(mes.ingresos) / maximoIngresos) * 100)}%` }}
                    />
                  </div>
                  <span className="w-28 shrink-0 text-right font-body-sm text-[12px] text-on-surface-variant">
                    {euros(mes.ingresos)}
                  </span>
                  <span className="w-20 shrink-0 text-right font-body-sm text-[11px] text-on-surface-variant/70">
                    {mes.leads_entrantes} leads
                  </span>
                </div>
              ))}
            </div>
          )}
        </Tarjeta>
      </section>

      {/* -------------------------------------- Motivos de pérdida */}
      <section>
        <TituloSeccion>Por qué se pierden los negocios</TituloSeccion>
        <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
          {perdidas.filter((p) => p.motivo_perdida).map((p) => (
            <Tarjeta key={p.id}>
              <div className="flex items-start justify-between gap-space-sm">
                <p className="font-title-md text-[14px] font-bold text-on-surface">
                  {p.titulo ?? p.empresa}
                </p>
                <Chip tono="bg-error-container text-on-error-container">
                  {euros(p.valor_estimado)}
                </Chip>
              </div>
              <p className="mt-space-sm font-body-sm text-[13px] text-on-surface-variant">
                {p.motivo_perdida}
              </p>
            </Tarjeta>
          ))}
        </div>
        {perdidas.filter((p) => p.motivo_perdida).length === 0 && (
          <Vacio>
            Ningún negocio perdido tiene motivo anotado. Rellénalo en la ficha de la
            oportunidad para que este informe sea útil.
          </Vacio>
        )}
      </section>
    </>
  );
}

/**
 * Tailwind solo genera las clases que encuentra escritas literalmente en el
 * código. `text-${alineado}` no existiría en el CSS final, así que se mapea.
 */
const ALINEACION = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const;

type Alineado = keyof typeof ALINEACION;

function Th({
  children, alineado = 'left',
}: { children: React.ReactNode; alineado?: Alineado }) {
  return (
    <th className={`pb-space-sm ${ALINEACION[alineado]} font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant`}>
      {children}
    </th>
  );
}

function Td({
  children, alineado = 'left',
}: { children: React.ReactNode; alineado?: Alineado }) {
  return (
    <td className={`py-space-sm ${ALINEACION[alineado]} font-body-sm text-[13px] text-on-surface`}>
      {children}
    </td>
  );
}
