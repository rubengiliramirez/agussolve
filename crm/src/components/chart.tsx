'use client';

import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { ResponsiveContainer } from 'recharts';

import { euros } from '@/lib/formato';

/**
 * Base de los gráficos del CRM, al estilo del componente Chart de shadcn/ui
 * (adaptado a Tailwind 3 y a la paleta de AgusSolve, sin dependencias extra).
 *
 * - <ContenedorGrafico> fija la altura (para que no "salte" la página al
 *   cargar), hace el gráfico responsivo y expone cada color de la
 *   configuración como variable CSS: var(--color-web), var(--color-crm)…
 * - <ContenidoTooltip> es el tooltip común: valor en negrita, nombre de la
 *   serie con su línea de color, y total si se pide.
 * - Los ejes y la rejilla se estilizan aquí con selectores, para que todos
 *   los gráficos tengan exactamente la misma tinta.
 */

export type ConfigGrafico = Record<string, { etiqueta: string; color: string }>;
export type Unidad = 'numero' | 'euros' | 'horas';

const NUMERO = new Intl.NumberFormat('es-ES', { useGrouping: 'always' } as Intl.NumberFormatOptions);
const NUMERO_DECIMAL = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

export function formatear(valor: number, unidad: Unidad = 'numero'): string {
  if (unidad === 'euros') return euros(valor);
  if (unidad === 'horas') return `${NUMERO_DECIMAL.format(valor)} h`;
  return NUMERO.format(valor);
}

/** Para los ejes: 24.000 € → "24 k€". */
export function formatearCompacto(valor: number, unidad: Unidad = 'numero'): string {
  if (unidad === 'euros') {
    if (Math.abs(valor) >= 1_000_000) return `${NUMERO_DECIMAL.format(valor / 1_000_000)} M€`;
    if (Math.abs(valor) >= 1000) return `${NUMERO_DECIMAL.format(valor / 1000)} k€`;
    return `${valor} €`;
  }
  return formatear(valor, unidad);
}

/** Respeta "reducir movimiento" del sistema: sin animaciones de entrada. */
export function useAnimar(): boolean {
  const [animar, setAnimar] = useState(true);
  useEffect(() => {
    const consulta = window.matchMedia('(prefers-reduced-motion: reduce)');
    setAnimar(!consulta.matches);
    const cambio = () => setAnimar(!consulta.matches);
    consulta.addEventListener('change', cambio);
    return () => consulta.removeEventListener('change', cambio);
  }, []);
  return animar;
}

export function ContenedorGrafico({
  config, children, className = 'h-64', etiqueta, alto,
}: {
  config: ConfigGrafico;
  children: ReactElement;
  className?: string;
  /** Altura en px cuando depende de los datos (p. ej. nº de filas). */
  alto?: number;
  /** Descripción para lectores de pantalla. */
  etiqueta: string;
}) {
  const variables = Object.fromEntries(
    Object.entries(config).map(([clave, { color }]) => [`--color-${clave}`, color]),
  ) as CSSProperties;
  if (alto) variables.height = alto;

  return (
    <div
      role="img"
      aria-label={etiqueta}
      style={variables}
      className={[
        'w-full select-none font-body-sm text-[11px]',
        // Ejes y rejilla: tinta discreta, líneas finas continuas
        '[&_.recharts-cartesian-axis-tick_text]:fill-on-surface-variant',
        '[&_.recharts-cartesian-grid_line]:stroke-surface-container-high',
        '[&_.recharts-reference-line_line]:stroke-outline-variant',
        // Sin el recuadro de foco que dibuja el navegador sobre el SVG
        '[&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none',
        '[&_.recharts-sector]:outline-none [&_.recharts-rectangle]:outline-none',
        className,
      ].join(' ')}
    >
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

interface ElementoTooltip {
  dataKey?: unknown;
  name?: unknown;
  value?: unknown;
  color?: string;
  payload?: unknown;
}

/**
 * Tooltip común. Recharts le pasa `active`, `payload` y `label`.
 * - `claveTitulo`: campo del dato que se usa como título (si no, `label`).
 * - `ocultar`: claves de series que no se muestran (p. ej. el hueco
 *   invisible del embudo).
 */
export function ContenidoTooltip({
  active, payload, label, config, unidad = 'numero', unidades = {}, mostrarTotal = false, claveTitulo, ocultar = [], extra,
}: {
  active?: boolean;
  payload?: ReadonlyArray<ElementoTooltip>;
  label?: unknown;
  config: ConfigGrafico;
  unidad?: Unidad;
  /** Unidad por serie, cuando se mezclan (p. ej. euros y número de leads). */
  unidades?: Record<string, Unidad>;
  mostrarTotal?: boolean;
  claveTitulo?: string;
  ocultar?: string[];
  extra?: (dato: Record<string, unknown>) => Array<{ nombre: string; valor: string }>;
}) {
  if (!active || !payload?.length) return null;

  const filas = payload.filter((p) => !ocultar.includes(String(p.dataKey)));
  if (!filas.length) return null;

  const dato = (filas[0].payload ?? {}) as Record<string, unknown>;
  const titulo = claveTitulo ? String(dato[claveTitulo] ?? label ?? '') : String(label ?? '');
  const total = filas.reduce((s, p) => s + Number(p.value ?? 0), 0);

  return (
    <div className="min-w-[10rem] rounded-lg border border-surface-container-high bg-surface-container-lowest px-3 py-2 font-body-sm text-[12px] shadow-flyout">
      {titulo && <p className="mb-1 font-bold text-primary">{titulo}</p>}
      <ul className="space-y-1">
        {filas.map((p) => {
          const clave = String(p.dataKey ?? p.name);
          const conf = config[clave] ?? config[String(p.name)];
          return (
            <li key={clave} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-on-surface-variant">
                <span className="h-2.5 w-1 rounded-full" style={{ background: conf?.color ?? p.color }} aria-hidden />
                {conf?.etiqueta ?? p.name}
              </span>
              <span className="font-bold tabular-nums text-on-surface">{formatear(Number(p.value ?? 0), unidades[clave] ?? unidad)}</span>
            </li>
          );
        })}
        {mostrarTotal && filas.length > 1 && (
          <li className="flex items-center justify-between gap-4 border-t border-surface-container-high pt-1">
            <span className="text-on-surface-variant">Total</span>
            <span className="font-bold tabular-nums text-on-surface">{formatear(total, unidad)}</span>
          </li>
        )}
        {extra?.(dato).map((e) => (
          <li key={e.nombre} className="flex items-center justify-between gap-4">
            <span className="text-on-surface-variant">{e.nombre}</span>
            <span className="font-bold tabular-nums text-on-surface">{e.valor}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Leyenda en HTML (fuera del SVG): siempre legible y con los totales. */
export function LeyendaGrafico({
  config, valores,
}: { config: ConfigGrafico; valores?: Record<string, string> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {Object.entries(config).map(([clave, c]) => (
        <li key={clave} className="flex items-center gap-1.5 font-body-sm text-[12px] text-on-surface-variant">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c.color }} aria-hidden />
          {c.etiqueta}
          {valores?.[clave] && <span className="font-semibold text-on-surface">{valores[clave]}</span>}
        </li>
      ))}
    </ul>
  );
}
