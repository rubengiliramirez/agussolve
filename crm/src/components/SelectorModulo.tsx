'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentType, SVGProps } from 'react';

import { IconoModuloOportunidades, IconoModuloRrhh } from '@/components/iconos';

interface Modulo {
  href: string;
  titulo: string;
  Icono: ComponentType<SVGProps<SVGSVGElement>>;
  /** Prefijo de ruta del módulo. Oportunidades no tiene: es "todo lo demás". */
  prefijo?: string;
}

/**
 * Módulos del CRM. Para añadir uno nuevo basta con una línea aquí (y su
 * carpeta en app/(panel)/). En iconos.tsx ya hay iconos preparados:
 * IconoModuloFacturacion, IconoModuloProyectos, IconoModuloSoporte,
 * IconoModuloInventario e IconoModuloMarketing. Ejemplo:
 *
 *   { href: '/facturacion', titulo: 'Facturación', Icono: IconoModuloFacturacion, prefijo: '/facturacion' },
 */
const MODULOS: Modulo[] = [
  { href: '/', titulo: 'Oportunidades', Icono: IconoModuloOportunidades },
  { href: '/rrhh', titulo: 'RRHH', Icono: IconoModuloRrhh, prefijo: '/rrhh' },
];

function moduloActivo(ruta: string) {
  const conPrefijo = MODULOS.find((m) => m.prefijo && (ruta === m.prefijo || ruta.startsWith(`${m.prefijo}/`)));
  return conPrefijo ?? MODULOS.find((m) => !m.prefijo);
}

/**
 * Selector de módulo: solo iconos. Al pasar el ratón (o llegar con el
 * tabulador) el icono despliega su nombre y los demás se apartan, porque la
 * etiqueta crece de verdad dentro de la fila (no es un tooltip flotante).
 *
 * El ancho se anima con la técnica grid 0fr → 1fr, que mide el texto real:
 * no hace falta fijar anchos a mano para cada nombre.
 *
 * En pantallas táctiles (sin hover) el módulo activo muestra siempre su
 * nombre, para que se sepa dónde estás sin poder "pasar por encima".
 */
export function SelectorModulo() {
  const ruta = usePathname();
  const activo = moduloActivo(ruta);

  return (
    <nav
      aria-label="Módulo"
      className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest p-1 shadow-tier-1 ring-1 ring-surface-container-high"
    >
      {MODULOS.map((m) => {
        const esActivo = m === activo;
        return (
          <Link
            key={m.href}
            href={m.href}
            aria-current={esActivo ? 'page' : undefined}
            className={[
              'group relative inline-flex h-10 items-center rounded-full px-[9px] outline-none',
              'transition-colors duration-200 motion-reduce:transition-none',
              'focus-visible:ring-2 focus-visible:ring-brand-teal focus-visible:ring-offset-1',
              esActivo
                ? 'bg-primary-container text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary focus-visible:text-primary',
            ].join(' ')}
          >
            <m.Icono width={22} height={22} className="shrink-0" />

            <span
              className={[
                'grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 ease-out motion-reduce:transition-none',
                'group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr]',
                esActivo ? '[@media(hover:none)]:grid-cols-[1fr]' : '',
              ].join(' ')}
            >
              <span
                className={[
                  'min-w-0 overflow-hidden whitespace-nowrap font-label-md text-[13px] font-bold',
                  'opacity-0 transition-opacity duration-200 motion-reduce:transition-none',
                  'group-hover:opacity-100 group-focus-visible:opacity-100',
                  esActivo ? '[@media(hover:none)]:opacity-100' : '',
                ].join(' ')}
              >
                {/* El margen va dentro del recorte para que también se pliegue */}
                <span className="block pl-2 pr-1.5">{m.titulo}</span>
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
