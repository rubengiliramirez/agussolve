'use client';

import { useCallback, useState, type ReactNode } from 'react';

import { euros } from '@/lib/formato';


/**
 * Gráficos del panel, dibujados con HTML y CSS (sin librería de gráficos).
 *
 * Reglas que siguen todos (para que se lean igual):
 *  - Marcas finas: columnas de 24px como máximo, barras de 14px, extremo de
 *    datos redondeado 4px y base recta.
 *  - 2px de hueco del color del fondo entre segmentos que se tocan.
 *  - Leyenda siempre que hay 2 series o más; etiquetas directas solo en lo
 *    importante (el resto, en el tooltip y en la tabla oculta).
 *  - El texto nunca va del color de la serie: la identidad la da la muestra
 *    de color de al lado.
 *  - Cada gráfico lleva una tabla para lectores de pantalla.
 *
 * La paleta validada vive en lib/colores-grafico.ts (no puede estar aquí:
 * un Server Component no puede leer constantes de un archivo 'use client').
 */

const NUMERO = new Intl.NumberFormat('es-ES', { useGrouping: 'always' } as Intl.NumberFormatOptions);
export const numero = (n: number) => NUMERO.format(n);

/**
 * Los Server Components no pueden pasar funciones a un componente de
 * cliente, así que el formato se elige por nombre.
 */
export type Unidad = 'numero' | 'euros' | 'horas';
const FORMATOS: Record<Unidad, (n: number) => string> = { numero, euros, horas: (n) => `${numero(n)} h` };

// ------------------------------------------------------------------ tooltip
interface EstadoTooltip {
  x: number;
  y: number;
  titulo: string;
  filas: Array<{ nombre: string; valor: string; color?: string }>;
}

function useTooltip() {
  const [tip, setTip] = useState<EstadoTooltip | null>(null);

  const mostrar = useCallback(
    (e: React.PointerEvent | React.FocusEvent, contenido: Omit<EstadoTooltip, 'x' | 'y'>) => {
      let x: number;
      let y: number;
      if ('clientX' in e) {
        x = e.clientX;
        y = e.clientY;
      } else {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top;
      }
      setTip({ x, y, ...contenido });
    },
    [],
  );

  const ocultar = useCallback(() => setTip(null), []);

  const nodo = tip ? (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-50 min-w-[9rem] -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-lg bg-inverse-surface px-3 py-2 text-inverse-on-surface shadow-flyout"
      style={{ left: tip.x, top: tip.y }}
    >
      <p className="font-label-sm text-[11px] font-semibold uppercase tracking-[0.06em] opacity-80">{tip.titulo}</p>
      <ul className="mt-1 space-y-0.5">
        {tip.filas.map((f) => (
          <li key={f.nombre} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex items-center gap-1.5 opacity-90">
              {f.color && <span className="h-0.5 w-3 rounded-full" style={{ background: f.color }} aria-hidden />}
              {f.nombre}
            </span>
            <strong className="font-bold tabular-nums">{f.valor}</strong>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

  return { mostrar, ocultar, nodo };
}

// -------------------------------------------------------------- utilidades
/** Máximo "redondo" para el eje: 7 → 8, 23 → 25, 140 → 150… */
function maximoRedondo(valor: number): number {
  if (valor <= 0) return 4;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  for (const paso of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (paso * potencia >= valor) return paso * potencia;
  }
  return 10 * potencia;
}

export function Leyenda({ series }: { series: Array<{ nombre: string; color: string; detalle?: string }> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {series.map((s) => (
        <li key={s.nombre} className="flex items-center gap-1.5 font-body-sm text-[12px] text-on-surface-variant">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.nombre}
          {s.detalle && <span className="font-semibold text-on-surface">{s.detalle}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Tarjeta contenedora con título, subtítulo y hueco para leyenda/acciones. */
export function TarjetaGrafico({
  titulo, subtitulo, extra, children, className = '',
}: {
  titulo: string;
  subtitulo?: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1 lg:p-space-lg ${className}`}>
      <header className="mb-space-md flex flex-wrap items-start justify-between gap-space-sm">
        <div>
          <h2 className="font-title-md text-[16px] font-bold text-primary">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 font-body-sm text-[12px] text-on-surface-variant">{subtitulo}</p>}
        </div>
        {extra}
      </header>
      {children}
    </section>
  );
}

// ------------------------------------------------------ columnas apiladas
export interface SerieColumnas {
  nombre: string;
  color: string;
}

export interface GrupoColumna {
  etiqueta: string; // eje X (corta)
  titulo: string; // tooltip (larga)
  valores: number[]; // uno por serie, en el mismo orden
}

/**
 * Columnas (apiladas si hay varias series). Sirve para "leads por semana"
 * con web/CRM y para "ingresos por mes" con una sola serie.
 */
export function ColumnasApiladas({
  grupos, series, unidad = 'numero', alto = 176, etiquetaCada = 1, resumenTabla,
}: {
  grupos: GrupoColumna[];
  series: SerieColumnas[];
  unidad?: Unidad;
  alto?: number;
  etiquetaCada?: number;
  resumenTabla: string;
}) {
  const { mostrar, ocultar, nodo } = useTooltip();
  const formato = FORMATOS[unidad];
  const totales = grupos.map((g) => g.valores.reduce((s, v) => s + v, 0));
  const maximo = maximoRedondo(Math.max(0, ...totales));
  const marcas = [0, 0.5, 1].map((f) => f * maximo);

  return (
    <div>
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className={`relative shrink-0 ${unidad === 'euros' ? 'w-16' : 'w-8'}`} style={{ height: alto }} aria-hidden>
          {marcas.map((m) => (
            <span
              key={m}
              className="absolute right-0 translate-y-1/2 font-body-sm text-[11px] tabular-nums text-on-surface-variant"
              style={{ bottom: `${(m / maximo) * 100}%` }}
            >
              {formato(m)}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* Rejilla: líneas finas, continuas y discretas */}
          <div className="absolute inset-0" style={{ height: alto }} aria-hidden>
            {marcas.map((m) => (
              <div
                key={m}
                className={`absolute inset-x-0 h-px ${m === 0 ? 'bg-outline-variant' : 'bg-surface-container-high'}`}
                style={{ bottom: `${(m / maximo) * 100}%` }}
              />
            ))}
          </div>

          {/* Columnas */}
          <div className="relative flex items-end justify-around gap-1" style={{ height: alto }}>
            {grupos.map((g, i) => {
              const total = totales[i];
              const contenido = {
                titulo: g.titulo,
                filas: [
                  ...series.map((s, k) => ({ nombre: s.nombre, valor: formato(g.valores[k] ?? 0), color: s.color })),
                  ...(series.length > 1 ? [{ nombre: 'Total', valor: formato(total) }] : []),
                ],
              };
              return (
                <div
                  key={g.titulo}
                  tabIndex={0}
                  aria-label={`${g.titulo}: ${contenido.filas.map((f) => `${f.nombre} ${f.valor}`).join(', ')}`}
                  onPointerMove={(e) => mostrar(e, contenido)}
                  onPointerLeave={ocultar}
                  onFocus={(e) => mostrar(e, contenido)}
                  onBlur={ocultar}
                  className="group flex h-full flex-1 cursor-default flex-col items-center justify-end rounded-md outline-none hover:bg-surface-container-low/70 focus-visible:bg-surface-container-low"
                >
                  {/* De abajo a arriba: la primera serie pegada a la base */}
                  <div className="flex w-full max-w-[24px] flex-col-reverse gap-[2px]" style={{ height: `${(total / maximo) * 100}%` }}>
                    {series.map((s, k) => {
                      const v = g.valores[k] ?? 0;
                      if (v <= 0) return null;
                      const esUltimo = series.slice(k + 1).every((_, j) => (g.valores[k + 1 + j] ?? 0) <= 0);
                      return (
                        <div
                          key={s.nombre}
                          className={`w-full transition-opacity group-hover:opacity-85 ${esUltimo ? 'rounded-t-[4px]' : ''}`}
                          style={{ background: s.color, flexGrow: v, flexBasis: 0, minHeight: 2 }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Eje X */}
          <div className="mt-2 flex justify-around gap-1" aria-hidden>
            {grupos.map((g, i) => (
              <span key={g.titulo} className="flex min-w-0 flex-1 justify-center whitespace-nowrap font-body-sm text-[11px] text-on-surface-variant">
                {/* Se etiqueta contando desde la última columna (la más reciente).
                    En móvil, la mitad de etiquetas para que no se pisen. */}
                {(grupos.length - 1 - i) % etiquetaCada === 0 && (
                  <span className={(grupos.length - 1 - i) % (etiquetaCada * 2) === 0 ? '' : 'hidden sm:inline'}>
                    {g.etiqueta}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>{resumenTabla}</caption>
        <thead>
          <tr>
            <th scope="col">Periodo</th>
            {series.map((s) => <th key={s.nombre} scope="col">{s.nombre}</th>)}
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <tr key={g.titulo}>
              <th scope="row">{g.titulo}</th>
              {g.valores.map((v, k) => <td key={series[k]?.nombre ?? k}>{formato(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {nodo}
    </div>
  );
}

// ------------------------------------------------------ barras horizontales
export interface FilaBarra {
  etiqueta: string;
  valor: number;
  color: string;
  detalle?: string; // texto a la derecha del valor, p. ej. "48.000 €"
  tooltip?: Array<{ nombre: string; valor: string }>;
  href?: string;
}

/** Barras horizontales: embudo por fase, carga por responsable… */
export function BarrasHorizontales({
  filas, unidad = 'numero', resumenTabla,
}: {
  filas: FilaBarra[];
  unidad?: Unidad;
  resumenTabla: string;
}) {
  const { mostrar, ocultar, nodo } = useTooltip();
  const formato = FORMATOS[unidad];
  const maximo = Math.max(1, ...filas.map((f) => f.valor));

  return (
    <div>
      <ul className="space-y-2.5">
        {filas.map((f) => {
          const contenido = {
            titulo: f.etiqueta,
            filas: f.tooltip ?? [{ nombre: 'Total', valor: formato(f.valor) }],
          };
          const Envoltorio = f.href ? 'a' : 'div';
          return (
            <li key={f.etiqueta}>
              <Envoltorio
                {...(f.href ? { href: f.href } : { tabIndex: 0 })}
                aria-label={`${f.etiqueta}: ${formato(f.valor)}${f.detalle ? `, ${f.detalle}` : ''}`}
                onPointerMove={(e: React.PointerEvent) => mostrar(e, contenido)}
                onPointerLeave={ocultar}
                onFocus={(e: React.FocusEvent) => mostrar(e, contenido)}
                onBlur={ocultar}
                className="group grid grid-cols-1 items-center gap-1 rounded-md px-1 py-0.5 outline-none hover:bg-surface-container-low/70 focus-visible:bg-surface-container-low sm:grid-cols-[minmax(0,9rem)_1fr] sm:gap-3"
              >
                <span className="truncate font-body-sm text-[13px] text-on-surface">{f.etiqueta}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3.5 shrink-0 rounded-r-[4px] transition-opacity group-hover:opacity-85"
                    style={{
                      background: f.color,
                      width: f.valor > 0 ? `max(3px, calc((100% - 6.5rem) * ${f.valor / maximo}))` : 0,
                    }}
                  />
                  <span className="whitespace-nowrap font-body-sm text-[12px] tabular-nums text-on-surface-variant">
                    <strong className="font-bold text-on-surface">{formato(f.valor)}</strong>
                    {f.detalle && <> · {f.detalle}</>}
                  </span>
                </span>
              </Envoltorio>
            </li>
          );
        })}
      </ul>

      <table className="sr-only">
        <caption>{resumenTabla}</caption>
        <tbody>
          {filas.map((f) => (
            <tr key={f.etiqueta}>
              <th scope="row">{f.etiqueta}</th>
              <td>{formato(f.valor)}</td>
              {f.detalle && <td>{f.detalle}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {nodo}
    </div>
  );
}

// ------------------------------------------------------ parte del total
export interface Parte {
  nombre: string;
  valor: number;
  color: string;
}

/** Una barra al 100 % dividida en partes (≤ 4), con leyenda que lleva los números. */
export function BarraParteDelTodo({ partes, resumenTabla }: { partes: Parte[]; resumenTabla: string }) {
  const { mostrar, ocultar, nodo } = useTooltip();
  const total = partes.reduce((s, p) => s + p.valor, 0);
  const visibles = partes.filter((p) => p.valor > 0);
  const pct = (v: number) => (total ? Math.round((v / total) * 100) : 0);

  return (
    <div>
      <div className="flex h-5 w-full gap-[2px] overflow-hidden rounded-[4px] bg-surface-container">
        {visibles.map((p) => {
          const contenido = {
            titulo: p.nombre,
            filas: [
              { nombre: 'Oportunidades', valor: numero(p.valor) },
              { nombre: 'Del total', valor: `${pct(p.valor)} %` },
            ],
          };
          return (
            <div
              key={p.nombre}
              tabIndex={0}
              aria-label={`${p.nombre}: ${p.valor} (${pct(p.valor)} %)`}
              onPointerMove={(e) => mostrar(e, contenido)}
              onPointerLeave={ocultar}
              onFocus={(e) => mostrar(e, contenido)}
              onBlur={ocultar}
              className="h-full outline-none transition-opacity hover:opacity-85 focus-visible:opacity-85"
              style={{ background: p.color, flexGrow: p.valor, flexBasis: 0, minWidth: 4 }}
            />
          );
        })}
      </div>

      <ul className="mt-space-md grid grid-cols-3 gap-2">
        {partes.map((p) => (
          <li key={p.nombre} className="flex items-start gap-2">
            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden />
            <span>
              <span className="block font-headline-sm text-[20px] font-bold leading-tight text-primary">{numero(p.valor)}</span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">
                {p.nombre} <span className="whitespace-nowrap">· {pct(p.valor)} %</span>
              </span>
            </span>
          </li>
        ))}
      </ul>

      <table className="sr-only">
        <caption>{resumenTabla}</caption>
        <tbody>
          {partes.map((p) => (
            <tr key={p.nombre}>
              <th scope="row">{p.nombre}</th>
              <td>{p.valor}</td>
              <td>{pct(p.valor)} %</td>
            </tr>
          ))}
        </tbody>
      </table>
      {nodo}
    </div>
  );
}
