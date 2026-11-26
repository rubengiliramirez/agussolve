import Link from 'next/link';
import type { ReactNode } from 'react';

import { SelectorModulo } from '@/components/SelectorModulo';

/** Primitivas visuales compartidas, derivadas de DESIGN.md. */

export function Tarjeta({
  children, className = '',
}: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1 ${className}`}>
      {children}
    </div>
  );
}

export function TituloSeccion({
  children, accion,
}: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-space-md flex min-h-11 flex-wrap items-center justify-between gap-space-sm">
      <h2 className="font-headline-sm text-headline-sm font-bold text-primary">{children}</h2>
      {accion}
    </div>
  );
}

export function CabeceraPagina({
  titulo, sobretitulo, children,
}: { titulo: string; sobretitulo: string; children?: ReactNode }) {
  return (
    <header className="mb-space-lg flex flex-wrap items-end justify-between gap-space-md">
      <div>
        <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
          {sobretitulo}
        </p>
        <h1 className="mt-1 font-headline-lg text-headline-lg-mobile font-bold tracking-tight text-primary lg:text-headline-lg">
          {titulo}
        </h1>
      </div>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-space-sm">
        {children}
        <SelectorModulo />
      </div>
    </header>
  );
}

export function Metrica({
  valor, etiqueta, acento = 'text-primary', nota,
}: { valor: string; etiqueta: string; acento?: string; nota?: string }) {
  return (
    <Tarjeta>
      <p className={`font-headline-md text-headline-md font-bold tracking-tight ${acento}`}>
        {valor}
      </p>
      <p className="mt-1 font-label-sm text-label-sm font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
        {etiqueta}
      </p>
      {nota && <p className="mt-1 font-body-sm text-[12px] text-on-surface-variant">{nota}</p>}
    </Tarjeta>
  );
}

export function Chip({
  children, tono = 'bg-surface-container text-on-surface',
}: { children: ReactNode; tono?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-label-sm text-[11px] font-bold tracking-wide ${tono}`}>
      {children}
    </span>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border-2 border-dashed border-outline-variant/50 py-8 text-center font-body-sm text-[13px] text-on-surface-variant/70">
      {children}
    </p>
  );
}

export function Campo({
  etiqueta, nombre, children,
}: { etiqueta: string; nombre: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={nombre} className="block font-label-md text-[13px] font-bold text-primary">
        {etiqueta}
      </label>
      {children}
    </div>
  );
}

export const claseInput =
  'w-full rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none transition-all placeholder:text-outline focus:bg-surface-container-lowest focus:ring-[3px] focus:ring-brand-teal/15';

export const claseBoton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-brand-navy px-4 py-2.5 font-label-md text-[14px] font-bold text-on-primary transition-all hover:-translate-y-px hover:bg-brand-navy-hover disabled:translate-y-0 disabled:opacity-60';

export const claseBotonSec =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-surface-container-highest px-4 py-2.5 font-label-md text-[14px] font-bold text-primary transition-colors hover:bg-surface-container-high';

/**
 * Tarjetas que se eligen (radios, listas con un elemento abierto). La elegida
 * se marca con el verde de marca: un borde navy sobre blanco se lee como negro.
 */
export const claseElegible =
  'bg-surface-container-lowest ring-1 ring-surface-container-high transition-colors hover:bg-surface-container-low hover:ring-outline-variant';
export const claseElegida = 'bg-brand-emerald-tint ring-2 ring-brand-teal';

/** Tonos de los chips de prioridad, compartidos por tareas y oportunidades. */
export const TONO_PRIORIDAD: Record<string, string> = {
  alta: 'bg-error-container text-on-error-container',
  media: 'bg-surface-container-highest text-on-surface-variant',
  baja: 'bg-surface-container text-on-surface-variant',
};

/** Tamaño de página de los listados. Supabase devuelve 1000 filas como máximo por consulta. */
export const POR_PAGINA = 48;

/** Página pedida en la URL, saneada (1, 2, 3…). */
export function paginaDe(valor: string | undefined): number {
  const n = Number.parseInt(valor ?? '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Controles "Anterior / Siguiente" que conservan el resto de la búsqueda. */
export function Paginacion({
  ruta, pagina, total, extra = {},
}: {
  ruta: string;
  pagina: number;
  total: number;
  extra?: Record<string, string | undefined>;
}) {
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  if (paginas <= 1) return null;

  const enlace = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(extra)) if (v) params.set(k, v);
    if (p > 1) params.set('pagina', String(p));
    const qs = params.toString();
    return qs ? `${ruta}?${qs}` : ruta;
  };

  const base = 'rounded-lg px-4 py-2 font-label-md text-[13px] font-bold transition-colors';
  const activo = `${base} bg-surface-container-highest text-primary hover:bg-surface-container-high`;
  const inactivo = `${base} pointer-events-none bg-surface-container text-on-surface-variant/50`;

  return (
    <nav aria-label="Paginación" className="mt-space-lg flex items-center justify-center gap-space-sm">
      <a href={enlace(pagina - 1)} className={pagina > 1 ? activo : inactivo} aria-disabled={pagina <= 1}>
        ← Anterior
      </a>
      <span className="px-2 font-body-sm text-[13px] text-on-surface-variant">
        Página {pagina} de {paginas}
      </span>
      <a href={enlace(pagina + 1)} className={pagina < paginas ? activo : inactivo} aria-disabled={pagina >= paginas}>
        Siguiente →
      </a>
    </nav>
  );
}

/**
 * Migas de pan (ficha 14): dónde estoy y cómo volver.
 * El último elemento es la página actual y no lleva enlace.
 */
export function MigasPan({ items }: { items: Array<{ texto: string; href?: string }> }) {
  return (
    <nav aria-label="Migas de pan" className="mb-space-sm">
      <ol className="flex flex-wrap items-center gap-1 font-body-sm text-[13px] text-on-surface-variant">
        {items.map((item, i) => (
          <li key={`${item.texto}-${i}`} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden>›</span>}
            {item.href ? (
              <Link href={item.href} className="rounded px-1 font-semibold text-secondary hover:underline">
                {item.texto}
              </Link>
            ) : (
              <span aria-current="page" className="px-1 font-semibold text-on-surface">{item.texto}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * Estado con texto, símbolo y color (ficha 10): se entiende impreso en
 * blanco y negro o sin distinguir colores.
 */
export function ChipEstado({ estado }: { estado: { titulo: string; tono: string; simbolo: string } }) {
  return (
    <Chip tono={estado.tono}>
      <span aria-hidden className="mr-1">{estado.simbolo}</span>
      {estado.titulo}
    </Chip>
  );
}

/** Cabecera de columna de las tablas de documentos. */
export const claseTh =
  'whitespace-nowrap pb-space-sm pr-space-md font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant last:pr-0';
