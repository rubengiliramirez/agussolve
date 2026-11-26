'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, type ComponentType, type ReactNode, type SVGProps } from 'react';

import {
  IconoModuloAsistente, IconoModuloFacturacion, IconoModuloOportunidades, IconoModuloRrhh, IconoModuloVentas, IconoModuloWeb,
} from '@/components/iconos';
import { moduloDeRuta, puedeAbrirModulo, type Modulo as ClaveModulo } from '@/lib/roles';
import type { RolUsuario } from '@/types/database';

interface Modulo {
  clave: ClaveModulo;
  href: string;
  titulo: string;
  Icono: ComponentType<SVGProps<SVGSVGElement>>;
}

/**
 * Módulos del CRM. Para añadir uno nuevo basta con una línea aquí (y su
 * carpeta en app/(panel)/). En iconos.tsx ya hay iconos preparados:
 * IconoModuloFacturacion, IconoModuloProyectos, IconoModuloSoporte,
 * IconoModuloInventario e IconoModuloMarketing. Ejemplo:
 *
 *   { clave: 'facturacion', href: '/facturacion', titulo: 'Facturación', Icono: IconoModuloFacturacion },
 *
 * Qué roles ven cada módulo y a qué módulo pertenece cada ruta está en
 * lib/roles.ts (la misma matriz que aplica RLS).
 */
const MODULOS: Modulo[] = [
  { clave: 'oportunidades', href: '/', titulo: 'Oportunidades', Icono: IconoModuloOportunidades },
  { clave: 'ventas', href: '/ventas', titulo: 'Ventas', Icono: IconoModuloVentas },
  { clave: 'facturacion', href: '/facturacion', titulo: 'Facturación', Icono: IconoModuloFacturacion },
  { clave: 'web', href: '/web', titulo: 'Web', Icono: IconoModuloWeb },
  { clave: 'rrhh', href: '/rrhh', titulo: 'RRHH', Icono: IconoModuloRrhh },
  { clave: 'asistente', href: '/asistente', titulo: 'Asistente IA', Icono: IconoModuloAsistente },
];

const RolContexto = createContext<RolUsuario | null>(null);

/**
 * El layout del panel conoce el rol; las cabeceras de cada página (que es
 * donde se pinta el selector) lo leen de aquí sin tener que recibirlo.
 */
export function ProveedorRol({ rol, children }: { rol: RolUsuario; children: ReactNode }) {
  return <RolContexto.Provider value={rol}>{children}</RolContexto.Provider>;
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
  const rol = useContext(RolContexto);
  const ruta = usePathname();
  const visibles = rol ? MODULOS.filter((m) => puedeAbrirModulo(rol, m.clave)) : [];
  const activo = visibles.find((m) => m.clave === moduloDeRuta(ruta));

  // Con un solo módulo (p. ej. un empleado) no hay nada que elegir
  if (visibles.length < 2) return null;

  return (
    <nav
      aria-label="Módulo"
      className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-container-lowest p-1 shadow-tier-1 ring-1 ring-surface-container-high"
    >
      {visibles.map((m) => {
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
