'use client';

import { useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

import { claseBoton, claseBotonSec } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';

function BotonGuardar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={claseBoton}>
      {pending ? 'Guardando…' : texto}
    </button>
  );
}

interface Props {
  titulo: string;
  etiquetaAbrir: string;
  etiquetaGuardar?: string;
  accion: (formData: FormData) => Promise<Resultado>;
  children: ReactNode;
  variante?: 'principal' | 'secundario';
}

/**
 * Modal genérico con formulario. Reutilizado por contactos, empresas y
 * tareas para no repetir el mismo esqueleto cuatro veces.
 *
 * Los campos llegan como `children` desde el Server Component que lo usa,
 * así el modal no necesita saber nada del modelo de datos.
 */
export function FormularioModal({
  titulo, etiquetaAbrir, etiquetaGuardar = 'Guardar',
  accion, children, variante = 'principal',
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(formData: FormData) {
    const resultado = await accion(formData);
    if (resultado.ok) {
      setAbierto(false);
      setAviso(null);
    } else {
      setAviso(resultado.error ?? 'No se pudo guardar.');
    }
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={variante === 'principal' ? claseBoton : claseBotonSec}
      >
        {etiquetaAbrir}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inverse-surface/40 p-space-md">
      <div className="my-space-xl w-full max-w-2xl rounded-2xl bg-surface-container-lowest p-space-lg shadow-flyout">
        <h2 className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">
          {titulo}
        </h2>

        <form action={enviar} className="space-y-space-md">
          {children}

          {aviso && (
            <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
              {aviso}
            </p>
          )}

          <div className="flex justify-end gap-space-sm">
            <button type="button" onClick={() => setAbierto(false)} className={claseBotonSec}>
              Cancelar
            </button>
            <BotonGuardar texto={etiquetaGuardar} />
          </div>
        </form>
      </div>
    </div>
  );
}
