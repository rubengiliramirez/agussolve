'use client';

import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart, Tooltip, XAxis, YAxis,
} from 'recharts';

import {
  ContenedorGrafico, ContenidoTooltip, formatear, formatearCompacto, useAnimar, type ConfigGrafico,
} from '@/components/chart';

/**
 * Gráficos de la pantalla de Informes (Recharts 3, misma base que el
 * dashboard). Reciben los datos ya agregados en el servidor.
 */

const TICK = { fontSize: 11 };
const CURSOR = { fill: '#f2f3ff' };

type PropsTick = { x?: number | string; y?: number | string; width?: number | string; payload?: { value?: unknown; index?: number } };

/** Nombre del eje vertical en una sola línea; si no cabe, se recorta con "…". */
function TickNombre({ ancho, ...p }: PropsTick & { ancho: number }) {
  const texto = String(p.payload?.value ?? '');
  const max = Math.floor((ancho - 12) / 6.1);
  const visible = texto.length > max ? `${texto.slice(0, Math.max(1, max - 1))}…` : texto;
  return (
    <text x={Number(p.x) - 6} y={Number(p.y)} dy={4} textAnchor="end" fontSize={12} fill="#131b2e">
      <title>{texto}</title>
      {visible}
    </text>
  );
}

/** Ancho del eje de nombres según la etiqueta más larga (con tope). */
const anchoNombres = (nombres: string[], min = 64, max = 200) =>
  Math.min(max, Math.max(min, Math.round(Math.max(0, ...nombres.map((n) => n.length)) * 6.2 + 18)));

// ------------------------------------------------- evolución de 12 meses
const CONFIG_EVOLUCION: ConfigGrafico = {
  ingresos: { etiqueta: 'Ingresos cerrados', color: '#0d9c7f' },
  leads: { etiqueta: 'Leads entrantes', color: '#256abf' },
};

/**
 * Barras de ingresos (eje izquierdo, €) con la línea de leads entrantes
 * (eje derecho, nº). Dos escalas distintas, cada una con su eje rotulado.
 */
export function EvolucionMensualGrafico({
  datos,
}: { datos: Array<{ etiqueta: string; titulo: string; ingresos: number; leads: number; ganadas: number }> }) {
  const animar = useAnimar();
  return (
    <ContenedorGrafico config={CONFIG_EVOLUCION} className="h-[250px] xl:h-auto xl:min-h-[250px] xl:flex-1" etiqueta="Ingresos cerrados y leads entrantes de los últimos 12 meses">
      <ComposedChart data={datos} margin={{ top: 8, right: 0, bottom: 0, left: -6 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tickMargin={10} tick={TICK} minTickGap={8} />
        <YAxis yAxisId="eur" tickLine={false} axisLine={false} width={56} tick={TICK}
          tickFormatter={(v: number) => formatearCompacto(v, 'euros')} />
        <YAxis yAxisId="num" orientation="right" tickLine={false} axisLine={false} width={32} tick={TICK} allowDecimals={false} />
        <Tooltip
          cursor={CURSOR}
          content={(p) => (
            <ContenidoTooltip {...p} config={CONFIG_EVOLUCION} unidades={{ ingresos: 'euros', leads: 'numero' }} claveTitulo="titulo"
              extra={(d) => [{ nombre: 'Negocios ganados', valor: String(d.ganadas ?? 0) }]} />
          )}
        />
        <Bar yAxisId="eur" dataKey="ingresos" fill="var(--color-ingresos)" radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={animar} />
        <Line yAxisId="num" dataKey="leads" type="monotone" stroke="var(--color-leads)" strokeWidth={2.25}
          dot={{ r: 2.5, fill: '#ffffff', strokeWidth: 2 }} activeDot={{ r: 4.5, strokeWidth: 2, stroke: '#ffffff' }}
          isAnimationActive={animar} />
      </ComposedChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------- resultado de los cierres
const CONFIG_CIERRES: ConfigGrafico = {
  ganadas: { etiqueta: 'Ganadas', color: '#0d9c7f' },
  perdidas: { etiqueta: 'Perdidas', color: '#e34948' },
};

export function ResultadoCierres({
  ganadas, perdidas, importeGanado, importePerdido,
}: { ganadas: number; perdidas: number; importeGanado: number; importePerdido: number }) {
  const animar = useAnimar();
  const total = ganadas + perdidas;
  const tasa = total ? Math.round((ganadas / total) * 100) : null;
  const datos = [
    { clave: 'ganadas', valor: ganadas },
    { clave: 'perdidas', valor: perdidas },
  ].filter((d) => d.valor > 0);

  const filas = [
    { clave: 'ganadas', n: ganadas, importe: importeGanado },
    { clave: 'perdidas', n: perdidas, importe: importePerdido },
  ];

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-space-md sm:flex-row xl:flex-col 2xl:flex-row">
      <div className="relative h-[170px] w-[170px] shrink-0">
        <ContenedorGrafico config={CONFIG_CIERRES} className="h-full w-full"
          etiqueta={`Cierres: ${ganadas} ganados y ${perdidas} perdidos`}>
          <PieChart>
            <Tooltip content={(p) => <ContenidoTooltip {...p} config={CONFIG_CIERRES} />} />
            {total === 0 ? (
              <Pie data={[{ valor: 1 }]} dataKey="valor" innerRadius={56} outerRadius={78} fill="#e2e7ff" stroke="none" isAnimationActive={false} />
            ) : (
              <Pie data={datos} dataKey="valor" nameKey="clave" innerRadius={56} outerRadius={78} startAngle={90} endAngle={-270}
                paddingAngle={datos.length > 1 ? 3 : 0} cornerRadius={6} stroke="none" isAnimationActive={animar}>
                {datos.map((d) => <Cell key={d.clave} fill={`var(--color-${d.clave})`} />)}
              </Pie>
            )}
          </PieChart>
        </ContenedorGrafico>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
          <span className="font-headline-md text-[24px] font-bold leading-none text-primary">{tasa === null ? '—' : `${tasa} %`}</span>
          <span className="mt-1 font-body-sm text-[11px] text-on-surface-variant">de éxito</span>
        </div>
      </div>

      <ul className="w-full flex-1 space-y-space-sm">
        {filas.map((f) => {
          const c = CONFIG_CIERRES[f.clave];
          return (
            <li key={f.clave} className="rounded-lg bg-surface-container-low/60 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-body-sm text-[12px] text-on-surface-variant">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c.color }} aria-hidden />
                  {c.etiqueta}
                </span>
                <span className="font-title-md text-[15px] font-bold tabular-nums text-primary">{f.n}</span>
              </div>
              <p className="mt-0.5 text-right font-body-sm text-[12px] tabular-nums text-on-surface-variant">{formatear(f.importe, 'euros')}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------- valor por fase
const CONFIG_FASES: ConfigGrafico = {
  total: { etiqueta: 'Valor total', color: '#86b6ef' },
  ponderado: { etiqueta: 'Previsión ponderada', color: '#1c5cab' },
};

/** Valor total frente a lo que se espera cobrar (× probabilidad) en cada fase abierta. */
export function ValorPorFase({
  fases,
}: { fases: Array<{ nombre: string; total: number; ponderado: number; num: number; probabilidad: number }> }) {
  const animar = useAnimar();
  return (
    <ContenedorGrafico config={CONFIG_FASES} className="h-[240px]" etiqueta="Valor total y previsión ponderada por fase abierta">
      <BarChart data={fases} margin={{ top: 8, right: 4, bottom: 0, left: -6 }} barGap={4} barCategoryGap="22%">
        <CartesianGrid vertical={false} />
        <XAxis dataKey="nombre" tickLine={false} axisLine={false} tickMargin={8} interval={0} height={40}
          tick={(p: PropsTick) => {
            const f = fases[Number(p.payload?.index ?? -1)];
            const nombre = String(p.payload?.value ?? '');
            // En pantallas estrechas cada fase tiene poco hueco: nombre corto
            // ("En Contacto" → "Contacto") y solo el número.
            const hueco = Number(p.width ?? 999) / Math.max(1, fases.length);
            const estrecho = hueco < 120;
            const palabra = nombre.replace(/^En\s+/i, '').split(' ')[0];
            const cabe = Math.max(3, Math.floor((hueco - 8) / 6.3));
            const corto = palabra.length > cabe ? `${palabra.slice(0, cabe - 1)}.` : palabra;
            const n = f?.num ?? 0;
            return (
              <text x={Number(p.x)} y={Number(p.y)} textAnchor="middle" fontSize={11}>
                <title>{nombre}</title>
                <tspan x={Number(p.x)} dy={8} fill="#131b2e" fontWeight={estrecho ? 500 : 600}>{estrecho ? corto : nombre}</tspan>
                <tspan x={Number(p.x)} dy={15} fill="#44474e">{estrecho ? String(n) : `${n} ${n === 1 ? 'oportunidad' : 'oportunidades'}`}</tspan>
              </text>
            );
          }} />
        <YAxis tickLine={false} axisLine={false} width={56} tick={TICK} tickFormatter={(v: number) => formatearCompacto(v, 'euros')} />
        <Tooltip
          cursor={CURSOR}
          content={(p) => (
            <ContenidoTooltip {...p} config={CONFIG_FASES} unidad="euros"
              extra={(d) => [
                { nombre: 'Oportunidades', valor: String(d.num ?? 0) },
                { nombre: 'Probabilidad media', valor: `${Math.round(Number(d.probabilidad ?? 0))} %` },
              ]} />
          )}
        />
        <Bar dataKey="total" fill="var(--color-total)" radius={[5, 5, 0, 0]} maxBarSize={34} isAnimationActive={animar} />
        <Bar dataKey="ponderado" fill="var(--color-ponderado)" radius={[5, 5, 0, 0]} maxBarSize={34} isAnimationActive={animar} />
      </BarChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------- facturado por comercial
const CONFIG_COMERCIAL: ConfigGrafico = {
  facturado: { etiqueta: 'Facturado', color: '#0d9c7f' },
  prevision: { etiqueta: 'Previsión', color: '#256abf' },
};

export function FacturacionComerciales({
  filas,
}: { filas: Array<{ nombre: string; facturado: number; prevision: number }> }) {
  const animar = useAnimar();
  const anchoEje = anchoNombres(filas.map((f) => f.nombre), 64, 150);
  const alto = Math.max(140, filas.length * 56 + 24);

  return (
    <ContenedorGrafico config={CONFIG_COMERCIAL} alto={alto} etiqueta="Facturado y previsión por comercial">
      <BarChart data={filas} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barGap={3} barCategoryGap="24%">
        <CartesianGrid horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} tickFormatter={(v: number) => formatearCompacto(v, 'euros')} />
        <YAxis type="category" dataKey="nombre" tickLine={false} axisLine={false} width={anchoEje}
          tick={(p: PropsTick) => <TickNombre {...p} ancho={anchoEje} />} />
        <Tooltip cursor={CURSOR} content={(p) => <ContenidoTooltip {...p} config={CONFIG_COMERCIAL} unidad="euros" />} />
        {(['facturado', 'prevision'] as const).map((k) => (
          <Bar key={k} dataKey={k} fill={`var(--color-${k})`} radius={[0, 5, 5, 0]} maxBarSize={16} minPointSize={2} isAnimationActive={animar}>
            <LabelList dataKey={k} position="right" className="fill-on-surface text-[11px] font-bold"
              formatter={(v: unknown) => formatearCompacto(Number(v), 'euros')} />
          </Bar>
        ))}
      </BarChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------- motivos de pérdida
export function MotivosPerdida({ filas }: { filas: Array<{ motivo: string; veces: number; importe: number }> }) {
  const animar = useAnimar();
  const config: ConfigGrafico = { veces: { etiqueta: 'Negocios perdidos', color: '#e34948' } };
  const alto = Math.max(110, filas.length * 46 + 8);

  // El motivo va ENCIMA de su barra (no en un eje lateral): así la barra
  // usa todo el ancho y en el móvil no se queda sin sitio.
  const etiquetaMotivo = (p: { x?: unknown; y?: unknown; value?: unknown }) => {
    const texto = String(p.value ?? '');
    return (
      <text x={Number(p.x)} y={Number(p.y) - 6} fontSize={12} fill="#131b2e">
        <title>{texto}</title>
        {texto.length > 46 ? `${texto.slice(0, 45)}…` : texto}
      </text>
    );
  };

  return (
    <ContenedorGrafico config={config} alto={alto} etiqueta="Motivos de pérdida más frecuentes">
      <BarChart data={filas} layout="vertical" margin={{ top: 16, right: 28, bottom: 0, left: 0 }} barCategoryGap={18}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="motivo" hide />
        <Tooltip
          cursor={CURSOR}
          content={(p) => (
            <ContenidoTooltip {...p} config={config} claveTitulo="motivo"
              extra={(d) => [{ nombre: 'Importe perdido', valor: formatear(Number(d.importe ?? 0), 'euros') }]} />
          )}
        />
        <Bar dataKey="veces" fill="var(--color-veces)" radius={5} maxBarSize={12} minPointSize={3} isAnimationActive={animar}>
          <LabelList dataKey="motivo" content={etiquetaMotivo} />
          <LabelList dataKey="veces" position="right" className="fill-on-surface text-[12px] font-bold" />
        </Bar>
      </BarChart>
    </ContenedorGrafico>
  );
}

// ------------------------------------------------- ingresos y gastos por mes (fase 6)
const CONFIG_RESULTADO: ConfigGrafico = {
  ingresos: { etiqueta: 'Ventas', color: '#0d9c7f' },
  gastos: { etiqueta: 'Gastos', color: '#256abf' },
};

/** Ventas y gastos de cada mes (base imponible, sin IVA), en barras agrupadas. */
export function IngresosGastos({
  datos,
}: { datos: Array<{ etiqueta: string; titulo: string; ingresos: number; gastos: number }> }) {
  const animar = useAnimar();
  return (
    <ContenedorGrafico config={CONFIG_RESULTADO} className="h-[240px]" etiqueta="Ventas y gastos de cada mes, sin IVA">
      <BarChart data={datos} margin={{ top: 8, right: 8, bottom: 0, left: -6 }} barGap={2}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tickMargin={10} tick={TICK} />
        <YAxis tickLine={false} axisLine={false} width={56} tick={TICK} tickFormatter={(v: number) => formatearCompacto(v, 'euros')} />
        <Tooltip
          cursor={CURSOR}
          content={(p) => (
            <ContenidoTooltip {...p} config={CONFIG_RESULTADO} unidad="euros" claveTitulo="titulo"
              extra={(d) => [{ nombre: 'Resultado', valor: formatear(Number(d.ingresos ?? 0) - Number(d.gastos ?? 0), 'euros') }]} />
          )}
        />
        {(['ingresos', 'gastos'] as const).map((k) => (
          <Bar key={k} dataKey={k} fill={`var(--color-${k})`} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={animar} />
        ))}
      </BarChart>
    </ContenedorGrafico>
  );
}

/** Leyenda de los gráficos de dos series (con el mismo color que las barras). */
export function LeyendaSeries({ series }: { series: Array<{ etiqueta: string; color: string }> }) {
  return (
    <ul className="flex flex-wrap gap-space-md font-body-sm text-[12px] text-on-surface-variant">
      {series.map((s) => (
        <li key={s.etiqueta} className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          {s.etiqueta}
        </li>
      ))}
    </ul>
  );
}

/** Leyenda de «Ventas y gastos» (componente, no constante: este archivo es de cliente). */
export function LeyendaResultado() {
  return <LeyendaSeries series={Object.values(CONFIG_RESULTADO).map(({ etiqueta, color }) => ({ etiqueta, color }))} />;
}
