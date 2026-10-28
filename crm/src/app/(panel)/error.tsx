'use client';

import Link from 'next/link';
import { useEffect } from 'react';

import { claseBoton, claseBotonSec } from '@/components/ui';

/**
 * Se muestra cuando una página del panel lanza un error (por ejemplo, si
 * Supabase no responde). Sin esto, el usuario veía la página vacía y
 * pensaba que no había datos.
 */
export default function ErrorPanel({
  error, reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto mt-space-xl max-w-lg rounded-2xl bg-surface-container-lowest p-space-xl text-center shadow-tier-2">
      <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-error">Algo ha fallado</p>
      <h1 className="mt-space-sm font-headline-md text-headline-md font-bold text-primary">
        No se pudieron cargar los datos
      </h1>
      <p className="mt-space-sm font-body-md text-body-md text-on-surface-variant">
        Puede ser un corte momentáneo de conexión con la base de datos. Vuelve a intentarlo; si
        persiste, avisa al administrador{error.digest ? ` con este código: ${error.digest}` : ''}.
      </p>
      <div className="mt-space-lg flex justify-center gap-space-sm">
        <button type="button" onClick={reset} className={claseBoton}>
          Reintentar
        </button>
        <Link href="/" className={claseBotonSec}>
          Ir al resumen
        </Link>
      </div>
    </div>
  );
}
