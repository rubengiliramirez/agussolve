import { Campo, claseInput } from '@/components/ui';
import { ETIQUETAS_INTERACCION } from '@/types/database';

/** Campos para registrar una interacción en el historial. */
export function CamposInteraccion() {
  return (
    <>
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Tipo" nombre="tipo">
          <select id="tipo" name="tipo" defaultValue="llamada" className={claseInput}>
            {Object.entries(ETIQUETAS_INTERACCION)
              .filter(([clave]) => clave !== 'formulario_web')
              .map(([clave, etiqueta]) => (
                <option key={clave} value={clave}>{etiqueta}</option>
              ))}
          </select>
        </Campo>
        <Campo etiqueta="Duración (minutos)" nombre="duracion_minutos">
          <input id="duracion_minutos" name="duracion_minutos" type="number" min="0" className={claseInput} />
        </Campo>
      </div>

      <Campo etiqueta="Asunto *" nombre="asunto">
        <input id="asunto" name="asunto" required className={claseInput} placeholder="Llamada de seguimiento" />
      </Campo>

      <Campo etiqueta="Detalle" nombre="descripcion">
        <textarea
          id="descripcion"
          name="descripcion"
          rows={4}
          className={`${claseInput} resize-none`}
          placeholder="Qué se habló, acuerdos alcanzados, próximos pasos…"
        />
      </Campo>
    </>
  );
}
