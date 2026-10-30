import type { ReactNode } from 'react';

import { imagenOptimizada, srcSetOptimizado } from '@/lib/imagen';

/*
 * Componente de servidor (sin 'use client'): la tarjeta de acceso no tiene
 * interacción, así que no envía JavaScript al navegador.
 *
 * El logo pasa por el optimizador de imágenes de Next (/_next/image, el mismo
 * que usa <Image>): se sirve a su tamaño real y en WebP, unos 14 KB en vez de
 * los 37 KB del PNG original. Se escribe el <img> a mano porque importar
 * next/image en esta página añadiría ~5 KB de JavaScript solo para el logo.
 */

/** Tarjeta centrada común a login, recuperación y nueva contraseña. */
export function PantallaAcceso({
  titulo, subtitulo, children,
}: { titulo: string; subtitulo: string; children: ReactNode }) {
  return (
    // El body tiene overflow:hidden (lo necesita el panel), así que esta
    // pantalla lleva su propio scroll para no cortarse en móviles pequeños.
    <main className="h-screen overflow-y-auto bg-gradient-to-b from-surface to-surface-container-low px-margin-mobile">
      <div className="flex min-h-full items-center justify-center py-space-xl">
      <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest p-space-xl shadow-flyout">
        <div className="mb-space-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagenOptimizada('/marca/logo.png', 384)}
            srcSet={srcSetOptimizado('/marca/logo.png', 256, 384)}
            alt="AgusSolve" width={175} height={36} fetchPriority="high" decoding="async"
            className="h-9 w-auto"
          />
          <h1 className="mt-space-md font-headline-md text-headline-md font-bold tracking-tight text-primary">
            {titulo}
          </h1>
          <p className="mt-1 font-body-md text-body-md text-on-surface-variant">{subtitulo}</p>
        </div>
        {children}
      </div>
      </div>
    </main>
  );
}
