'use client';

import { claseBotonSec } from '@/components/ui';

/** Imprimir o guardar como PDF desde el navegador (la página trae estilos de impresión). */
export function BotonImprimir() {
  return (
    <button type="button" onClick={() => window.print()} className={claseBotonSec}>
      Imprimir o guardar en PDF
    </button>
  );
}
