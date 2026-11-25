'use client';

import { useState, useTransition, type FormEvent, type ReactNode } from 'react';

import { claseBoton } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';

/**
 * Formulario dentro de la página (sin modal): un solo botón principal con
 * «Guardando…» mientras trabaja y el resultado al lado (fichas 5 y 7).
 * Se envía con onSubmit para no vaciar los campos si hay un error (ficha 4).
 */
export function FormularioEnLinea({
  accion, etiquetaGuardar, children, deshabilitado = false,
}: {
  accion: (formData: FormData) => Promise<Resultado>;
  etiquetaGuardar: string;
  children: ReactNode;
  deshabilitado?: boolean;
}) {
  const [pendiente, startTransition] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    startTransition(async () => setResultado(await accion(datos)));
  }

  return (
    <form onSubmit={alEnviar} className="space-y-space-md">
      <fieldset disabled={deshabilitado || pendiente} className="space-y-space-md">{children}</fieldset>
      {!deshabilitado && (
        <div className="flex flex-wrap items-center gap-space-md">
          <button type="submit" disabled={pendiente} className={claseBoton}>
            {pendiente ? 'Guardando…' : etiquetaGuardar}
          </button>
          {resultado && (
            <p role={resultado.ok ? 'status' : 'alert'} className={`font-body-sm text-[13px] font-semibold ${resultado.ok ? 'text-on-secondary-fixed-variant' : 'text-error'}`}>
              {resultado.ok ? resultado.mensaje ?? '✓ Guardado.' : `! ${resultado.error}`}
            </p>
          )}
        </div>
      )}
    </form>
  );
}
