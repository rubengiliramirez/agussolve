import Link from 'next/link';

import { Tarjeta } from '@/components/ui';

/** Tarjeta de resumen que lleva a su lista (ficha 17: lo pendiente, arriba). */
export function Indicador({ href, valor, titulo, nota, aviso = false }: {
  href: string; valor: string; titulo: string; nota: string; aviso?: boolean;
}) {
  return (
    <Link href={href} className="group rounded-xl">
      <Tarjeta className={`h-full transition-shadow group-hover:shadow-tier-2 ${aviso ? 'ring-2 ring-error/40' : ''}`}>
        <p className={`font-headline-sm text-[22px] font-bold tabular-nums ${aviso ? 'text-error' : 'text-primary'}`}>
          {aviso ? '! ' : ''}{valor}
        </p>
        <p className="mt-1 font-label-md text-[13px] font-bold text-on-surface">{titulo}</p>
        <p className="font-body-sm text-[12px] text-on-surface-variant">{nota} →</p>
      </Tarjeta>
    </Link>
  );
}

/** Pestañas de filtro como enlaces (la URL guarda el filtro: se puede compartir). */
export function Filtros({ opciones, actual, enlace, etiqueta }: {
  opciones: ReadonlyArray<{ valor: string; titulo: string; cuenta?: number }>;
  actual: string;
  enlace: (valor: string) => string;
  etiqueta: string;
}) {
  return (
    <nav aria-label={etiqueta} className="mb-space-md flex flex-wrap gap-1">
      {opciones.map((f) => (
        <Link
          key={f.valor || 'todas'}
          href={enlace(f.valor)}
          aria-current={actual === f.valor ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[13px] font-bold',
            actual === f.valor ? 'bg-surface-container-highest text-primary' : 'text-on-surface-variant hover:bg-surface-container-low',
          ].join(' ')}
        >
          {f.titulo}{f.cuenta !== undefined ? ` (${f.cuenta})` : ''}
        </Link>
      ))}
    </nav>
  );
}

/** Aviso fijo de lo que se simula o no hace el CRM (sin alarmar). */
export function AvisoSimulacion({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-space-md rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface-variant ring-1 ring-outline-variant">
      {children}
    </p>
  );
}
