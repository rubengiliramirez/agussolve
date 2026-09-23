import { Campo, claseInput } from '@/components/ui';
import { ETIQUETAS_PRIORIDAD, ETIQUETAS_TAREA, type Perfil, type Tarea } from '@/types/database';

/** Valor por defecto del input datetime-local: mañana a las 9:00. */
function mananaALasNueve(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function paraInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CamposTarea({ perfiles, tarea }: { perfiles: Perfil[]; tarea?: Tarea }) {
  return (
    <>
      {tarea && <input type="hidden" name="id" value={tarea.id} />}

      <Campo etiqueta="Título *" nombre="titulo">
        <input id="titulo" name="titulo" required defaultValue={tarea?.titulo} className={claseInput} placeholder="Llamar para cerrar la propuesta" />
      </Campo>

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Tipo" nombre="tipo">
          <select id="tipo" name="tipo" defaultValue={tarea?.tipo ?? 'seguimiento'} className={claseInput}>
            {Object.entries(ETIQUETAS_TAREA).map(([clave, etiqueta]) => (
              <option key={clave} value={clave}>{etiqueta}</option>
            ))}
          </select>
        </Campo>

        <Campo etiqueta="Prioridad" nombre="prioridad">
          <select id="prioridad" name="prioridad" defaultValue={tarea?.prioridad ?? 'media'} className={claseInput}>
            {Object.entries(ETIQUETAS_PRIORIDAD).map(([clave, etiqueta]) => (
              <option key={clave} value={clave}>{etiqueta}</option>
            ))}
          </select>
        </Campo>

        <Campo etiqueta="Vencimiento" nombre="fecha_vencimiento">
          <input
            id="fecha_vencimiento"
            name="fecha_vencimiento"
            type="datetime-local"
            defaultValue={tarea ? paraInput(tarea.fecha_vencimiento) : mananaALasNueve()}
            className={claseInput}
          />
        </Campo>

        <Campo etiqueta="Responsable" nombre="asignado_a">
          <select id="asignado_a" name="asignado_a" defaultValue={tarea?.asignado_a ?? ''} className={claseInput}>
            <option value="">Yo mismo</option>
            {perfiles.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre_completo}</option>
            ))}
          </select>
        </Campo>
      </div>

      <Campo etiqueta="Descripción" nombre="descripcion">
        <textarea id="descripcion" name="descripcion" rows={3} defaultValue={tarea?.descripcion ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
    </>
  );
}
