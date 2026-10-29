'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

import {
  ContenedorGrafico, ContenidoTooltip, formatear, formatearCompacto, useAnimar,
  type ConfigGrafico, type Unidad,
} from '@/components/chart';

/**
 * Gráficos del CRM con Recharts 3. Todos son componentes de cliente que
 * reciben datos ya calculados en el servidor (solo números y textos).
 */

const TICK = { fontSize: 11 };

/** Ancho del eje de nombres según la etiqueta más larga. */
function anchoEtiquetas(nombres: string[], minimo = 72, maximo = 190): number {
  const mas = Math.max(0, ...nombres.map((n) => n.length));
  return Math.min(maximo, Math.max(minimo, Math.round(mas * 6.8 + 16)));
}

/**
 * Etiqueta del eje de nombres en una sola línea (Recharts parte el texto en
 * dos cuando roza el ancho). Si no cabe, se recorta con "…".
 */
function EtiquetaNombre(props: { x?: number | string; y?: number | string; payload?: { value?: unknown }; ancho: number }) {
  const texto = String(props.payload?.value ?? '');
  const maximo = Math.floor((props.ancho - 14) / 6.6);
  const visible = texto.length > maximo ? `${texto.slice(0, Math.max(1, maximo - 1))}…` : texto;
  return (
    <text x={Number(props.x) - 6} y={Number(props.y)} dy={4} textAnchor="end" fontSize={12} fill="#131b2e">
      <title>{texto}</title>
      {visible}
    </text>
  );
}

// ------------------------------------------------------- KPI con tendencia
/**
 * Tarjeta de cifra con variación respecto al periodo anterior y un mini
 * gráfico de tendencia. La variación lleva flecha y texto, no solo color.
 */
export function MetricaTendencia({
  etiqueta, valor, nota, variacion, serie, color = '#256abf', mejorSiSube = true, children,
}: {
  etiqueta: string;
  valor: string;
  nota?: string;
  /** Diferencia en % respecto al periodo anterior (null si no hay base). */
  variacion?: { porcentaje: number | null; periodo: string };
  serie?: number[];
  color?: string;
  mejorSiSube?: boolean;
  /** Contenido extra al pie de la tarjeta (p. ej. una barra de reparto). */
  children?: React.ReactNode;
}) {
  const id = useId().replace(/:/g, '');
  const animar = useAnimar();
  const datos = (serie ?? []).map((v, i) => ({ i, v }));

  let pastilla: React.ReactNode = null;
  if (variacion && variacion.porcentaje !== null) {
    const p = variacion.porcentaje;
    const bueno = p === 0 ? null : (p > 0) === mejorSiSube;
    pastilla = (
      <span
        className={[
          'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-label-sm text-[11px] font-bold',
          bueno === null ? 'bg-surface-container text-on-surface-variant'
            : bueno ? 'bg-brand-emerald-tint text-on-secondary-fixed-variant'
              : 'bg-error-container text-on-error-container',
        ].join(' ')}
      >
        <span aria-hidden>{p > 0 ? '▲' : p < 0 ? '▼' : '■'}</span>
        {p > 0 ? '+' : p < 0 ? '−' : ''}{Math.abs(p)} %
        <span className="sr-only"> respecto a {variacion.periodo}</span>
      </span>
    );
  }

  return (
    <div className="relative flex flex-col overflow-hidden rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1">
      <p className="font-label-sm text-label-sm font-semibold uppercase tracking-[0.08em] text-on-surface-variant">{etiqueta}</p>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
        <p className="font-headline-md text-headline-md font-bold tracking-tight text-primary">{valor}</p>
        {pastilla}
      </div>
      <p className="mt-0.5 min-h-[18px] font-body-sm text-[12px] text-on-surface-variant">
        {nota}{variacion && variacion.porcentaje !== null ? `${nota ? ' · ' : ''}vs ${variacion.periodo}` : ''}
      </p>

      {children && <div className="mt-auto pt-space-sm">{children}</div>}

      {datos.length > 1 && (
        <div className="-mx-space-md -mb-space-md mt-space-sm h-12" aria-hidden>
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 240, height: 48 }}>
          <AreaChart data={datos} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis hide domain={[0, 'dataMax']} />
            <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#spark-${id})`}
              isAnimationActive={animar} dot={false} activeDot={false} />
          </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------- leads por semana
const CONFIG_LEADS: ConfigGrafico = {
  web: { etiqueta: 'Formulario web', color: '#0d9c7f' },
  crm: { etiqueta: 'Alta en el CRM', color: '#256abf' },
};

export function AreaLeads({ datos }: { datos: Array<{ etiqueta: string; titulo: string; web: number; crm: number }> }) {
  const id = useId().replace(/:/g, '');
  const animar = useAnimar();

  return (
    <ContenedorGrafico config={CONFIG_LEADS} className="h-[260px] xl:h-[330px]" etiqueta="Leads nuevos por semana, por origen">
      <AreaChart data={datos} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
        <defs>
          {Object.keys(CONFIG_LEADS).map((k) => (
            <linearGradient key={k} id={`area-${k}-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={`var(--color-${k})`} stopOpacity={0.32} />
              <stop offset="100%" stopColor={`var(--color-${k})`} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tickMargin={10} minTickGap={28} tick={TICK} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tickMargin={6} width={44} tick={TICK} />
        <Tooltip
          cursor={{ stroke: '#c3c6ce', strokeWidth: 1 }}
          content={(p) => <ContenidoTooltip {...p} config={CONFIG_LEADS} mostrarTotal claveTitulo="titulo" />}
        />
        <Area type="monotone" dataKey="web" stackId="leads" stroke="var(--color-web)" strokeWidth={2}
          fill={`url(#area-web-${id})`} isAnimationActive={animar}
          activeDot={{ r: 4, strokeWidth: 2, stroke: '#ffffff' }} />
        <Area type="monotone" dataKey="crm" stackId="leads" stroke="var(--color-crm)" strokeWidth={2}
          fill={`url(#area-crm-${id})`} isAnimationActive={animar}
          activeDot={{ r: 4, strokeWidth: 2, stroke: '#ffffff' }} />
      </AreaChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------------- donut de estado
const CONFIG_ESTADO: ConfigGrafico = {
  abiertas: { etiqueta: 'Abiertas', color: '#256abf' },
  ganadas: { etiqueta: 'Ganadas', color: '#0d9c7f' },
  perdidas: { etiqueta: 'Perdidas', color: '#e34948' },
};

export function DonutEstado({
  abiertas, ganadas, perdidas,
}: { abiertas: number; ganadas: number; perdidas: number }) {
  const animar = useAnimar();
  const total = abiertas + ganadas + perdidas;
  const cerradas = ganadas + perdidas;
  const conversion = cerradas ? Math.round((ganadas / cerradas) * 100) : null;
  const datos = [
    { clave: 'abiertas', valor: abiertas },
    { clave: 'ganadas', valor: ganadas },
    { clave: 'perdidas', valor: perdidas },
  ].filter((d) => d.valor > 0);
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);

  return (
    <div className="flex flex-col items-center gap-space-md sm:flex-row xl:flex-col 2xl:flex-row">
      <div className="relative h-[190px] w-[190px] shrink-0">
      <ContenedorGrafico
        config={CONFIG_ESTADO}
        className="h-full w-full"
        etiqueta={`Oportunidades: ${abiertas} abiertas, ${ganadas} ganadas, ${perdidas} perdidas`}
      >
        <PieChart>
          <Tooltip
            content={(p) => <ContenidoTooltip {...p} config={CONFIG_ESTADO} />}
          />
          {total === 0 ? (
            <Pie data={[{ valor: 1 }]} dataKey="valor" innerRadius={62} outerRadius={86} fill="#e2e7ff" stroke="none" isAnimationActive={false} />
          ) : (
            <Pie data={datos} dataKey="valor" nameKey="clave" innerRadius={62} outerRadius={86}
              paddingAngle={datos.length > 1 ? 3 : 0} cornerRadius={6} stroke="none" isAnimationActive={animar}>
              {datos.map((d) => <Cell key={d.clave} fill={`var(--color-${d.clave})`} />)}
            </Pie>
          )}
        </PieChart>
      </ContenedorGrafico>
      {/* Centro del donut: la conversión (ganadas / cerradas) */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="font-headline-md text-[26px] font-bold leading-none text-primary">
          {conversion === null ? '—' : `${conversion} %`}
        </span>
        <span className="mt-1 font-body-sm text-[11px] text-on-surface-variant">conversión</span>
      </div>
      </div>

      <ul className="grid w-full flex-1 grid-cols-3 gap-2 sm:grid-cols-1 xl:grid-cols-3 2xl:grid-cols-1">
        {Object.entries(CONFIG_ESTADO).map(([clave, c]) => {
          const v = clave === 'abiertas' ? abiertas : clave === 'ganadas' ? ganadas : perdidas;
          return (
            <li key={clave} className="flex items-start gap-2">
              <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: c.color }} aria-hidden />
              <span>
                <span className="block font-headline-sm text-[18px] font-bold leading-tight text-primary">{v}</span>
                <span className="font-body-sm text-[12px] text-on-surface-variant">
                  {c.etiqueta} <span className="whitespace-nowrap">· {pct(v)} %</span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------- embudo de ventas
/**
 * Embudo centrado: cada fase es una barra cuyo ancho es proporcional al
 * número de oportunidades, centrada con un hueco invisible a cada lado.
 * Así se lee como un embudo de verdad y sigue siendo exacto (no trapecios
 * deformados como en los gráficos de embudo clásicos).
 */
export function EmbudoVentas({
  fases, href = '/pipeline', etiquetaSerie = 'Oportunidades', mostrarImporte = true,
}: {
  fases: Array<{ nombre: string; valor: number; importe?: number; color: string }>;
  href?: string;
  etiquetaSerie?: string;
  mostrarImporte?: boolean;
}) {
  const animar = useAnimar();
  const router = useRouter();
  const maximo = Math.max(1, ...fases.map((f) => f.valor));
  const datos = fases.map((f) => ({ ...f, hueco: (maximo - f.valor) / 2 }));
  const anchoEje = anchoEtiquetas(fases.map((f) => f.nombre));
  const config: ConfigGrafico = { valor: { etiqueta: etiquetaSerie, color: '#256abf' } };

  return (
    <ContenedorGrafico config={config} alto={fases.length * 46 + 20} etiqueta={`Embudo: ${etiquetaSerie.toLowerCase()} por fase`}>
      <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 0 }} barCategoryGap={6}
        onClick={() => router.push(href)} style={{ cursor: 'pointer' }}>
        <XAxis type="number" hide domain={[0, maximo]} />
        <YAxis type="category" dataKey="nombre" tickLine={false} axisLine={false} width={anchoEje}
          tick={(p) => <EtiquetaNombre {...p} ancho={anchoEje} />} />
        <Tooltip
          cursor={{ fill: '#f2f3ff' }}
          content={(p) => (
            <ContenidoTooltip
              {...p}
              config={config}
              ocultar={['hueco']}
              extra={(d) => (mostrarImporte ? [{ nombre: 'Valor', valor: formatear(Number(d.importe ?? 0), 'euros') }] : [])}
            />
          )}
        />
        <Bar dataKey="hueco" stackId="e" fill="transparent" isAnimationActive={false} />
        <Bar dataKey="valor" stackId="e" radius={6} isAnimationActive={animar} minPointSize={3}>
          {datos.map((d) => <Cell key={d.nombre} fill={d.color} />)}
          <LabelList
            dataKey="valor"
            position="center"
            className="fill-white text-[12px] font-bold"
            formatter={(v: unknown) => (Number(v) > 0 ? String(v) : '')}
          />
        </Bar>
      </BarChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------------- barras por mes
export function BarrasMensuales({
  datos, unidad = 'euros', color = '#0d9c7f', etiquetaSerie,
}: {
  datos: Array<{ etiqueta: string; titulo: string; valor: number; detalle?: string }>;
  unidad?: Unidad;
  color?: string;
  etiquetaSerie: string;
}) {
  const animar = useAnimar();
  const config: ConfigGrafico = { valor: { etiqueta: etiquetaSerie, color } };

  return (
    <ContenedorGrafico config={config} className="h-[220px]" etiqueta={`${etiquetaSerie} por mes`}>
      <BarChart data={datos} margin={{ top: 8, right: 8, bottom: 0, left: unidad === 'euros' ? -6 : -18 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tickMargin={10} tick={TICK} />
        <YAxis tickLine={false} axisLine={false} width={unidad === 'euros' ? 56 : 44} tick={TICK}
          tickFormatter={(v: number) => formatearCompacto(v, unidad)} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: '#f2f3ff' }}
          content={(p) => (
            <ContenidoTooltip {...p} config={config} unidad={unidad} claveTitulo="titulo"
              extra={(d) => (d.detalle ? [{ nombre: 'Negocios', valor: String(d.detalle) }] : [])} />
          )}
        />
        <Bar dataKey="valor" fill="var(--color-valor)" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={animar} />
      </BarChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------------- barras horizontales
/**
 * Ranking horizontal (carga por responsable, horas por persona…). Una fila
 * se puede resaltar en naranja; el resto va en el color base.
 */
export function RankingHorizontal({
  filas, unidad = 'numero', etiquetaSerie, color = '#256abf',
}: {
  filas: Array<{ nombre: string; valor: number; resaltado?: boolean; href?: string }>;
  unidad?: Unidad;
  etiquetaSerie: string;
  color?: string;
}) {
  const animar = useAnimar();
  const router = useRouter();
  const config: ConfigGrafico = { valor: { etiqueta: etiquetaSerie, color } };
  const alto = Math.max(120, filas.length * 40 + 16);
  const anchoEje = anchoEtiquetas(filas.map((f) => f.nombre));

  return (
    <ContenedorGrafico config={config} className="w-full" alto={alto} etiqueta={`${etiquetaSerie} por persona`}>
      <BarChart data={filas} layout="vertical" margin={{ top: 4, right: unidad === 'euros' ? 84 : 44, bottom: 4, left: 0 }} barCategoryGap={10}
        onClick={(e) => {
          const fila = filas[Number(e?.activeTooltipIndex ?? -1)];
          if (fila?.href) router.push(fila.href);
        }}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="nombre" tickLine={false} axisLine={false} width={anchoEje}
          tick={(p) => <EtiquetaNombre {...p} ancho={anchoEje} />} />
        <Tooltip cursor={{ fill: '#f2f3ff' }} content={(p) => <ContenidoTooltip {...p} config={config} unidad={unidad} />} />
        <Bar dataKey="valor" radius={[0, 6, 6, 0]} maxBarSize={18} isAnimationActive={animar} minPointSize={3}
          style={{ cursor: filas.some((f) => f.href) ? 'pointer' : 'default' }}>
          {filas.map((f) => <Cell key={f.nombre} fill={f.resaltado ? '#eb6834' : 'var(--color-valor)'} />)}
          <LabelList dataKey="valor" position="right" className="fill-on-surface text-[12px] font-bold"
            formatter={(v: unknown) => formatear(Number(v), unidad)} />
        </Bar>
      </BarChart>
    </ContenedorGrafico>
  );
}
