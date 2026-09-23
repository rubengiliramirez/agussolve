import type { ReactNode } from 'react';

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
    <div className="mb-space-md flex flex-wrap items-center justify-between gap-space-sm">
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
      {children}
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
      <label htmlFor={nombre} className="font-label-md text-[13px] font-bold text-primary">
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

/** Tonos de los chips de prioridad, compartidos por tareas y oportunidades. */
export const TONO_PRIORIDAD: Record<string, string> = {
  alta: 'bg-error-container text-on-error-container',
  media: 'bg-surface-container-highest text-on-surface-variant',
  baja: 'bg-surface-container text-on-surface-variant',
};
