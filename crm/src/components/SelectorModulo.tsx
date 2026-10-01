'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Interruptor de módulo, arriba a la derecha: Oportunidades | RRHH.
 *
 * Son dos enlaces normales (no un estado guardado): el módulo activo sale de
 * la URL, así que al recargar o compartir un enlace se ve el módulo correcto.
 */
const MODULOS = [
  { href: '/', titulo: 'Oportunidades', esActivo: (r: string) => !r.startsWith('/rrhh') },
  { href: '/rrhh', titulo: 'RRHH', esActivo: (r: string) => r.startsWith('/rrhh') },
];

export function SelectorModulo() {
  const ruta = usePathname();

  return (
    <nav
      aria-label="Módulo"
      className="inline-flex rounded-full bg-surface-container-lowest p-1 shadow-tier-1 ring-1 ring-surface-container-high"
    >
      {MODULOS.map((m) => {
        const activo = m.esActivo(ruta);
        return (
          <Link
            key={m.href}
            href={m.href}
            aria-current={activo ? 'page' : undefined}
            className={[
              'rounded-full px-4 py-1.5 font-label-md text-[13px] font-bold transition-colors',
              activo
                ? 'bg-primary-container text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary',
            ].join(' ')}
          >
            {m.titulo}
          </Link>
        );
      })}
    </nav>
  );
}
