'use client';

import { createContext, useEffect, useRef, type ReactNode } from 'react';

/** Avisa a los botones de dentro de que van en el menú (ocupan todo el ancho). */
export const EnMenuAcciones = createContext(false);

/**
 * «Más acciones ▾»: las acciones secundarias y peligrosas, separadas de la
 * principal (ficha 5). Se cierra al pulsar fuera o con Escape, y los modales
 * que se abren desde aquí lo cierran para no quedar detrás.
 */
export function MenuAcciones({ children, etiqueta = 'Más acciones' }: { children: ReactNode; etiqueta?: string }) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function alPulsarFuera(e: MouseEvent) {
      const nodo = menu.current;
      if (nodo?.open && e.target instanceof Node && !nodo.contains(e.target)) nodo.open = false;
    }
    function alPulsarTecla(e: KeyboardEvent) {
      const nodo = menu.current;
      if (e.key === 'Escape' && nodo?.open) {
        nodo.open = false;
        nodo.querySelector('summary')?.focus();
      }
    }
    document.addEventListener('mousedown', alPulsarFuera);
    document.addEventListener('keydown', alPulsarTecla);
    return () => {
      document.removeEventListener('mousedown', alPulsarFuera);
      document.removeEventListener('keydown', alPulsarTecla);
    };
  }, []);

  return (
    <details ref={menu} className="relative">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
        {etiqueta} ▾
      </summary>
      <div className="absolute right-0 z-20 mt-1 flex w-80 max-w-[calc(100vw-2rem)] flex-col items-stretch gap-space-sm rounded-xl bg-surface-container-lowest p-space-md shadow-flyout">
        <EnMenuAcciones.Provider value={true}>{children}</EnMenuAcciones.Provider>
      </div>
    </details>
  );
}
