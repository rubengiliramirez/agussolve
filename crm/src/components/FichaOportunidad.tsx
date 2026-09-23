'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';

import { guardarOportunidad } from '@/app/actions/oportunidades';
import { Campo, claseBoton, claseInput, Tarjeta } from '@/components/ui';
import { ETIQUETAS_PRIORIDAD, type Oportunidad, type Perfil } from '@/types/database';

function BotonGuardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${claseBoton} w-full`}>
      {pending ? 'Guardando…' : 'Guardar cambios'}
    </button>
  );
}

/** Panel editable con los datos comerciales del negocio. */
export function FichaOportunidad({
  oportunidad, perfiles,
}: {
  oportunidad: Oportunidad;
  perfiles: Perfil[];
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const perdida = oportunidad.estado === 'cerrado_perdido';

  async function enviar(formData: FormData) {
    const resultado = await guardarOportunidad(formData);
    setAviso(resultado.ok ? (resultado.mensaje ?? 'Guardado.') : (resultado.error ?? 'Error.'));
  }

  return (
    <Tarjeta>
      <p className="mb-space-md font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
        Datos del negocio
      </p>

      <form action={enviar} className="space-y-space-md">
        <input type="hidden" name="id" value={oportunidad.id} />

        <Campo etiqueta="Título" nombre="titulo">
          <input id="titulo" name="titulo" defaultValue={oportunidad.titulo ?? ''} className={claseInput} />
        </Campo>

        <Campo etiqueta={`Probabilidad: ${oportunidad.probabilidad}%`} nombre="probabilidad">
          <input
            id="probabilidad"
            name="probabilidad"
            type="number"
            min="0"
            max="100"
            step="5"
            defaultValue={oportunidad.probabilidad}
            className={claseInput}
          />
        </Campo>

        <Campo etiqueta="Responsable" nombre="asignado_a">
          <select id="asignado_a" name="asignado_a" defaultValue={oportunidad.asignado_a ?? ''} className={claseInput}>
            <option value="">Sin asignar</option>
            {perfiles.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre_completo}</option>
            ))}
          </select>
        </Campo>

        <Campo etiqueta="Prioridad" nombre="prioridad">
          <select id="prioridad" name="prioridad" defaultValue={oportunidad.prioridad} className={claseInput}>
            {Object.entries(ETIQUETAS_PRIORIDAD).map(([clave, etiqueta]) => (
              <option key={clave} value={clave}>{etiqueta}</option>
            ))}
          </select>
        </Campo>

        <Campo etiqueta="Cierre previsto" nombre="fecha_cierre_prevista">
          <input
            id="fecha_cierre_prevista"
            name="fecha_cierre_prevista"
            type="date"
            defaultValue={oportunidad.fecha_cierre_prevista ?? ''}
            className={claseInput}
          />
        </Campo>

        {perdida && (
          <Campo etiqueta="Motivo de la pérdida" nombre="motivo_perdida">
            <textarea
              id="motivo_perdida"
              name="motivo_perdida"
              rows={3}
              defaultValue={oportunidad.motivo_perdida ?? ''}
              className={`${claseInput} resize-none`}
              placeholder="Precio, competencia, timing…"
            />
          </Campo>
        )}

        {aviso && (
          <p role="status" className="rounded-lg bg-surface-container px-space-sm py-2 font-body-sm text-[12px] font-semibold text-on-surface">
            {aviso}
          </p>
        )}

        <BotonGuardar />
      </form>

      <p className="mt-space-md font-body-sm text-[11px] text-on-surface-variant/70">
        El valor total no se edita aquí: se calcula sumando las líneas de servicio.
      </p>
    </Tarjeta>
  );
}
