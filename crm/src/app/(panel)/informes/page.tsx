import Link from 'next/link';

import { LeyendaGrafico } from '@/components/chart';
import { TarjetaGrafico } from '@/components/graficos';
import { MetricaTendencia } from '@/components/graficos-crm';
import {
  EvolucionMensualGrafico, FacturacionComerciales, MotivosPerdida, ResultadoCierres, ValorPorFase,
} from '@/components/graficos-informes';
import { CabeceraPagina } from '@/components/ui';
import { COLORES_GRAFICO } from '@/lib/colores-grafico';
import { ingresosPorMes, mesesRecientes } from '@/lib/estadisticas';
import { euros } from '@/lib/formato';
import { clienteSupabase, comprobar } from '@/lib/sesion';
import {
  COLUMNAS_PIPELINE, FASES_ABIERTAS,
  type EvolucionMensual, type RendimientoComercial, type ResumenPipeline,
} from '@/types/database';

export const dynamic = 'force-dynamic';

const DIA = 86400000;

export default async function InformesPage() {
  const supabase = await clienteSupabase();
  const meses = mesesRecientes(12);

  const [pipelineRes, rendimientoRes, evolucionRes, cerradasRes] = await Promise.all([
    supabase.from('vista_resumen_pipeline').select('*'),
    supabase.from('vista_rendimiento_comercial').select('*'),
    supabase.from('vista_evolucion_mensual').select('*').gte('mes', meses[0]),
    // Solo las columnas que hacen falta de los negocios cerrados
    supabase
      .from('oportunidades')
      .select('estado, valor_estimado, fecha_creacion, fecha_cierre_real, motivo_perdida')
      .in('estado', ['cerrado_ganado', 'cerrado_perdido'])
      .limit(5000),
  ]);

  const pipeline = comprobar(pipelineRes, 'el resumen del pipeline') as ResumenPipeline[];
  const rendimiento = (rendimientoRes.data ?? []) as RendimientoComercial[];
  const evolucion = (evolucionRes.data ?? []) as EvolucionMensual[];
  const cerradas = (cerradasRes.data ?? []) as Array<{
    estado: string; valor_estimado: number | null; fecha_creacion: string;
    fecha_cierre_real: string | null; motivo_perdida: string | null;
  }>;

  // ------------------------------------------------------------- cifras
  const fase = (estado: string) => pipeline.find((p) => p.estado === estado);
  const abiertas = pipeline.filter((p) => FASES_ABIERTAS.includes(p.estado));
  const totalAbierto = abiertas.reduce((s, p) => s + Number(p.valor_total), 0);
  const numAbiertas = abiertas.reduce((s, p) => s + Number(p.num_oportunidades), 0);
  const previsionTotal = abiertas.reduce((s, p) => s + Number(p.valor_ponderado), 0);
  const ganado = Number(fase('cerrado_ganado')?.valor_total ?? 0);
  const perdido = Number(fase('cerrado_perdido')?.valor_total ?? 0);
  const numGanadas = Number(fase('cerrado_ganado')?.num_oportunidades ?? 0);
  const numPerdidas = Number(fase('cerrado_perdido')?.num_oportunidades ?? 0);
  const conversion = numGanadas + numPerdidas > 0 ? Math.round((numGanadas / (numGanadas + numPerdidas)) * 100) : 0;
  const ticketMedio = numGanadas > 0 ? ganado / numGanadas : 0;

  const ganadas = cerradas.filter((o) => o.estado === 'cerrado_ganado');
  const ciclos = ganadas
    .filter((o) => o.fecha_cierre_real)
    .map((o) => (Date.parse(o.fecha_cierre_real!) - Date.parse(o.fecha_creacion.slice(0, 10))) / DIA)
    .filter((d) => d >= 0);
  const cicloMedio = ciclos.length ? Math.round(ciclos.reduce((s, d) => s + d, 0) / ciclos.length) : null;

  // ------------------------------------------------- evolución 12 meses
  // Ingresos por mes de CIERRE; leads por mes de ENTRADA (la vista).
  const ingresosMes = ingresosPorMes(
    ganadas.map((o) => ({ fecha_cierre_real: o.fecha_cierre_real, valor_estimado: Number(o.valor_estimado ?? 0) })),
    meses,
  );
  const leadsMes = new Map(evolucion.map((e) => [String(e.mes).slice(0, 7), Number(e.leads_entrantes)]));
  const datosEvolucion = ingresosMes.map((m) => ({
    etiqueta: m.etiqueta,
    titulo: m.titulo,
    ingresos: m.importe,
    ganadas: m.negocios,
    leads: leadsMes.get(m.inicio.slice(0, 7)) ?? 0,
  }));
  const ingresos12 = datosEvolucion.reduce((s, m) => s + m.ingresos, 0);
  const leads12 = datosEvolucion.reduce((s, m) => s + m.leads, 0);
  const variacion = (actual: number, anterior: number) =>
    anterior > 0 ? Math.round(((actual - anterior) / anterior) * 100) : null;
  const [mesPasado, mesActual] = datosEvolucion.slice(-2);

  // ------------------------------------------------- fases abiertas
  const datosFases = COLUMNAS_PIPELINE
    .filter((c) => FASES_ABIERTAS.includes(c.estado))
    .map((c) => {
      const f = fase(c.estado);
      return {
        nombre: c.titulo,
        total: Number(f?.valor_total ?? 0),
        ponderado: Number(f?.valor_ponderado ?? 0),
        num: Number(f?.num_oportunidades ?? 0),
        probabilidad: Number(f?.probabilidad_media ?? 0),
      };
    });

  // ------------------------------------------------- motivos de pérdida
  // Se agrupan los textos iguales (sin distinguir mayúsculas ni el punto final).
  const motivos = new Map<string, { motivo: string; veces: number; importe: number }>();
  let perdidasSinMotivo = 0;
  for (const o of cerradas) {
    if (o.estado !== 'cerrado_perdido') continue;
    const texto = o.motivo_perdida?.trim().replace(/\.+$/, '');
    if (!texto) { perdidasSinMotivo += 1; continue; }
    const clave = texto.toLocaleLowerCase('es');
    const m = motivos.get(clave) ?? { motivo: texto, veces: 0, importe: 0 };
    m.veces += 1;
    m.importe += Number(o.valor_estimado ?? 0);
    motivos.set(clave, m);
  }
  const filasMotivos = [...motivos.values()].sort((a, b) => b.veces - a.veces || b.importe - a.importe).slice(0, 6);

  // ------------------------------------------------- comerciales
  const comerciales = [...rendimiento]
    .sort((a, b) => Number(b.ingresos_cerrados) - Number(a.ingresos_cerrados) || Number(b.prevision_pipeline) - Number(a.prevision_pipeline));
  const filasComerciales = comerciales.slice(0, 8).map((r) => ({
    nombre: r.nombre_completo,
    facturado: Number(r.ingresos_cerrados),
    prevision: Number(r.prevision_pipeline),
  }));

  return (
    <>
      <CabeceraPagina sobretitulo="Métricas en tiempo real" titulo="Informes" />

      {/* ------------------------------------------------------ KPIs */}
      <section className="mb-space-md grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <MetricaTendencia
          etiqueta="Valor en el embudo"
          valor={euros(totalAbierto)}
          nota={`${numAbiertas} ${numAbiertas === 1 ? 'oportunidad abierta' : 'oportunidades abiertas'}`}
          color={COLORES_GRAFICO.crm}
        >
          <BarraReparto
            etiqueta="Reparto del valor por fase"
            partes={datosFases.map((f, i) => ({ nombre: f.nombre, valor: f.total, color: COLORES_GRAFICO.rampa[i + 1] }))}
          />
        </MetricaTendencia>
        <MetricaTendencia
          etiqueta="Previsión de ingresos"
          valor={euros(previsionTotal)}
          nota="Ponderada por probabilidad"
          color={COLORES_GRAFICO.crm}
        >
          <BarraReparto
            etiqueta="Previsión sobre el valor del embudo"
            partes={[
              { nombre: 'Previsión', valor: previsionTotal, color: '#1c5cab' },
              { nombre: 'Resto del embudo', valor: Math.max(0, totalAbierto - previsionTotal), color: '#dfe3ee' },
            ]}
            leyenda={totalAbierto > 0 ? `${Math.round((previsionTotal / totalAbierto) * 100)} % del valor en el embudo` : undefined}
          />
        </MetricaTendencia>
        <MetricaTendencia
          etiqueta="Ingresos cerrados"
          valor={euros(ganado)}
          nota={`${numGanadas} ${numGanadas === 1 ? 'negocio' : 'negocios'}`}
          variacion={{ porcentaje: variacion(mesActual.ingresos, mesPasado.ingresos), periodo: 'el mes pasado' }}
          serie={datosEvolucion.map((m) => m.ingresos)}
          color={COLORES_GRAFICO.web}
        />
        <MetricaTendencia
          etiqueta="Tasa de conversión"
          valor={`${conversion} %`}
          nota={`Ticket medio ${euros(ticketMedio)}${cicloMedio !== null ? ` · ciclo ${cicloMedio} ${cicloMedio === 1 ? 'día' : 'días'}` : ''}`}
        >
          <BarraReparto
            etiqueta="Negocios ganados y perdidos"
            partes={[
              { nombre: 'Ganados', valor: numGanadas, color: COLORES_GRAFICO.web },
              { nombre: 'Perdidos', valor: numPerdidas, color: COLORES_GRAFICO.perdida },
            ]}
            leyenda={`${numGanadas} ganados · ${numPerdidas} perdidos`}
          />
        </MetricaTendencia>
      </section>

      {/* ------------------------------------- evolución + cierres */}
      <section className="mb-space-md grid grid-cols-1 gap-space-md xl:grid-cols-12">
        <TarjetaGrafico
          className="xl:col-span-8"
          titulo="Evolución de los últimos 12 meses"
          subtitulo={`${euros(ingresos12)} cerrados · ${leads12} leads entrantes`}
          extra={<LeyendaGrafico config={{
            ingresos: { etiqueta: 'Ingresos (€)', color: COLORES_GRAFICO.web },
            leads: { etiqueta: 'Leads (nº)', color: COLORES_GRAFICO.crm },
          }} />}
        >
          <EvolucionMensualGrafico datos={datosEvolucion} />
        </TarjetaGrafico>

        <TarjetaGrafico className="xl:col-span-4" titulo="Resultado de los cierres" subtitulo="Negocios ganados frente a perdidos">
          <ResultadoCierres ganadas={numGanadas} perdidas={numPerdidas} importeGanado={ganado} importePerdido={perdido} />
        </TarjetaGrafico>
      </section>

      {/* ------------------------------------- fases + motivos */}
      <section className="mb-space-md grid grid-cols-1 gap-space-md xl:grid-cols-12">
        <TarjetaGrafico
          className="xl:col-span-7"
          titulo="Valor por fase"
          subtitulo="Importe total y lo que se espera cobrar según la probabilidad"
          extra={<LeyendaGrafico config={{
            total: { etiqueta: 'Valor total', color: '#86b6ef' },
            ponderado: { etiqueta: 'Previsión', color: '#1c5cab' },
          }} />}
        >
          <ValorPorFase fases={datosFases} />
        </TarjetaGrafico>

        <TarjetaGrafico
          className="xl:col-span-5"
          titulo="Por qué se pierden los negocios"
          subtitulo={numPerdidas > 0 ? `${numPerdidas} perdidos · ${euros(perdido)}` : 'Sin negocios perdidos'}
        >
          {filasMotivos.length > 0 ? (
            <>
              <MotivosPerdida filas={filasMotivos} />
              {perdidasSinMotivo > 0 && (
                <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
                  {perdidasSinMotivo} {perdidasSinMotivo === 1 ? 'negocio perdido' : 'negocios perdidos'} sin motivo anotado.
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg bg-surface-container-low/60 px-space-md py-space-lg text-center">
              <p className="font-title-md text-[14px] font-bold text-primary">Aún no hay motivos anotados</p>
              <p className="mt-1 max-w-xs font-body-sm text-[12px] text-on-surface-variant">
                Al marcar una oportunidad como perdida, rellena el motivo en su ficha y aquí verás los más repetidos.
              </p>
              {numPerdidas > 0 && (
                <Link href="/pipeline" className="mt-space-sm font-label-md text-[12px] font-bold text-secondary hover:underline">
                  Ir al pipeline
                </Link>
              )}
            </div>
          )}
        </TarjetaGrafico>
      </section>

      {/* ------------------------------------- comerciales */}
      <TarjetaGrafico
        titulo="Rendimiento por comercial"
        subtitulo="Ordenado por facturación"
        extra={<LeyendaGrafico config={{
          facturado: { etiqueta: 'Facturado', color: COLORES_GRAFICO.web },
          prevision: { etiqueta: 'Previsión', color: COLORES_GRAFICO.crm },
        }} />}
      >
        {comerciales.length === 0 ? (
          <p className="py-space-md text-center font-body-sm text-[13px] text-on-surface-variant">No hay comerciales dados de alta.</p>
        ) : (
          <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-5">
              <FacturacionComerciales filas={filasComerciales} />
            </div>

            <div className="min-w-0 overflow-x-auto xl:col-span-7">
              <table className="w-full min-w-[560px]">
                <thead>
                  <tr className="border-b border-surface-container-high text-left">
                    <Th>Comercial</Th>
                    <Th alineado="center">Negocios</Th>
                    <Th alineado="center">G / P</Th>
                    <Th>Conversión</Th>
                    <Th alineado="right">Facturado</Th>
                    <Th alineado="center">Tareas</Th>
                  </tr>
                </thead>
                <tbody>
                  {comerciales.map((r) => {
                    const cerrados = Number(r.ganadas) + Number(r.perdidas);
                    const tasa = cerrados > 0 ? Math.round((Number(r.ganadas) / cerrados) * 100) : null;
                    return (
                      <tr key={r.perfil_id} className="border-b border-surface-container-high/50 last:border-0">
                        <td className="py-2.5 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container font-label-sm text-[11px] font-bold uppercase text-on-primary" aria-hidden>
                              {r.nombre_completo.trim().charAt(0)}
                            </span>
                            <span className="truncate font-title-md text-[13px] font-bold text-on-surface">{r.nombre_completo}</span>
                          </div>
                        </td>
                        <Td alineado="center">{r.oportunidades_totales}</Td>
                        <Td alineado="center">
                          <span className="font-bold text-brand-emerald">{r.ganadas}</span>
                          <span className="text-on-surface-variant"> / </span>
                          <span className="text-error">{r.perdidas}</span>
                        </Td>
                        <Td>
                          {tasa === null ? (
                            <span className="text-[12px] text-on-surface-variant">Sin cierres</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-container-high" aria-hidden>
                                <div className="h-full rounded-full bg-brand-emerald" style={{ width: `${tasa}%` }} />
                              </div>
                              <span className="tabular-nums">{tasa} %</span>
                            </div>
                          )}
                        </Td>
                        <Td alineado="right"><span className="font-bold tabular-nums text-primary">{euros(r.ingresos_cerrados)}</span></Td>
                        <Td alineado="center">{r.tareas_pendientes}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </TarjetaGrafico>
    </>
  );
}

/**
 * Barra horizontal fina dividida en tramos proporcionales (reparto de un
 * total). Debajo, una leyenda corta; por defecto, el tramo con más peso.
 */
function BarraReparto({
  partes, etiqueta, leyenda,
}: { partes: Array<{ nombre: string; valor: number; color: string }>; etiqueta: string; leyenda?: string }) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const mayor = [...partes].sort((a, b) => b.valor - a.valor)[0];
  const texto = leyenda ?? (total > 0 && mayor ? `Mayor peso: ${mayor.nombre} (${Math.round(pct(mayor.valor))} %)` : 'Sin datos todavía');

  return (
    <div>
      <div
        role="img"
        aria-label={`${etiqueta}: ${partes.map((p) => `${p.nombre} ${Math.round(pct(p.valor))} %`).join(', ')}`}
        className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-container-high"
      >
        {total > 0 && partes.filter((p) => p.valor > 0).map((p) => (
          <span key={p.nombre} title={`${p.nombre}: ${Math.round(pct(p.valor))} %`} className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${pct(p.valor)}%`, background: p.color }} />
        ))}
      </div>
      <p className="mt-1.5 truncate font-body-sm text-[11px] text-on-surface-variant">{texto}</p>
    </div>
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

function Th({ children, alineado = 'left' }: { children: React.ReactNode; alineado?: Alineado }) {
  return (
    <th className={`pb-2 ${ALINEACION[alineado]} font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant`}>
      {children}
    </th>
  );
}

function Td({ children, alineado = 'left' }: { children: React.ReactNode; alineado?: Alineado }) {
  return (
    <td className={`py-2.5 ${ALINEACION[alineado]} font-body-sm text-[13px] text-on-surface`}>
      {children}
    </td>
  );
}
