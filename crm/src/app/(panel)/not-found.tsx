import Link from 'next/link';

import { claseBoton } from '@/components/ui';

export default function NoEncontrado() {
  return (
    <div className="mx-auto mt-space-xl max-w-lg rounded-2xl bg-surface-container-lowest p-space-xl text-center shadow-tier-2">
      <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">Error 404</p>
      <h1 className="mt-space-sm font-headline-md text-headline-md font-bold text-primary">
        Esta ficha no existe
      </h1>
      <p className="mt-space-sm font-body-md text-body-md text-on-surface-variant">
        Puede que el enlace esté mal copiado o que el registro ya no esté disponible.
      </p>
      <Link href="/" className={`${claseBoton} mt-space-lg`}>
        Volver al resumen
      </Link>
    </div>
  );
}
