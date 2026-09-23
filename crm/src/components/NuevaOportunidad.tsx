'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';

import { crearOportunidad } from '@/app/actions/oportunidades';
import { Campo, claseBoton, claseBotonSec, claseInput } from '@/components/ui';
import type { Perfil } from '@/types/database';

function BotonGuardar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={claseBoton}>
      {pending ? 'Guardando…' : texto}
    </button>
  );
}

export function NuevaOportunidad({ perfiles }: { perfiles: Perfil[] }) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(formData: FormData) {
    const resultado = await crearOportunidad(formData);
    if (resultado.ok) {
      setAbierto(false);
      setAviso(null);
    } else {
      setAviso(resultado.error ?? 'No se pudo crear.');
    }
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className={claseBoton}>
        Nueva oportunidad
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inverse-surface/40 p-space-md">
      <div className="mt-space-xl w-full max-w-2xl rounded-2xl bg-surface-container-lowest p-space-lg shadow-flyout">
        <h2 className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">
          Nueva oportunidad
        </h2>

        <form action={enviar} className="space-y-space-md">
          <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
            <Campo etiqueta="Nombre del contacto *" nombre="nombre">
              <input id="nombre" name="nombre" required className={claseInput} placeholder="Alejandro Gómez" />
            </Campo>
            <Campo etiqueta="Empresa *" nombre="empresa">
              <input id="empresa" name="empresa" required className={claseInput} placeholder="Nexus Logistics" />
            </Campo>
            <Campo etiqueta="Email *" nombre="email">
              <input id="email" name="email" type="email" required className={claseInput} placeholder="a.gomez@nexus.com" />
            </Campo>
            <Campo etiqueta="Teléfono" nombre="telefono">
              <input id="telefono" name="telefono" className={claseInput} placeholder="+34 600 123 456" />
            </Campo>
            <Campo etiqueta="Título del negocio" nombre="titulo">
              <input id="titulo" name="titulo" className={claseInput} placeholder="Migración cloud Q4" />
            </Campo>
            <Campo etiqueta="Valor estimado (€)" nombre="valor_estimado">
              <input id="valor_estimado" name="valor_estimado" type="number" min="0" step="100" defaultValue={0} className={claseInput} />
            </Campo>
            <Campo etiqueta="Responsable" nombre="asignado_a">
              <select id="asignado_a" name="asignado_a" className={claseInput} defaultValue="">
                <option value="">Yo mismo</option>
                {perfiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre_completo}</option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Prioridad" nombre="prioridad">
              <select id="prioridad" name="prioridad" className={claseInput} defaultValue="media">
                <option value="baja">Baja</option>
                <option value="media">Media</option>
                <option value="alta">Alta</option>
              </select>
            </Campo>
          </div>

          <Campo etiqueta="Necesidad detectada" nombre="mensaje">
            <textarea id="mensaje" name="mensaje" rows={3} className={`${claseInput} resize-none`} />
          </Campo>

          {aviso && (
            <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
              {aviso}
            </p>
          )}

          <div className="flex justify-end gap-space-sm">
            <button type="button" onClick={() => setAbierto(false)} className={claseBotonSec}>
              Cancelar
            </button>
            <BotonGuardar texto="Crear oportunidad" />
          </div>
        </form>
      </div>
    </div>
  );
}
