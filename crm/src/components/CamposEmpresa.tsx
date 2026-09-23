import { Campo, claseInput } from '@/components/ui';
import type { Empresa } from '@/types/database';

/** Campos del formulario de empresa, para alta y edición. */
export function CamposEmpresa({ empresa }: { empresa?: Empresa }) {
  return (
    <>
      {empresa && <input type="hidden" name="id" value={empresa.id} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Nombre *" nombre="nombre">
          <input id="nombre" name="nombre" required defaultValue={empresa?.nombre} className={claseInput} />
        </Campo>
        <Campo etiqueta="CIF" nombre="cif">
          <input id="cif" name="cif" defaultValue={empresa?.cif ?? ''} className={claseInput} placeholder="B12345678" />
        </Campo>
        <Campo etiqueta="Sector" nombre="sector">
          <input id="sector" name="sector" defaultValue={empresa?.sector ?? ''} className={claseInput} placeholder="Logística" />
        </Campo>
        <Campo etiqueta="Sitio web" nombre="sitio_web">
          <input id="sitio_web" name="sitio_web" defaultValue={empresa?.sitio_web ?? ''} className={claseInput} placeholder="https://…" />
        </Campo>
        <Campo etiqueta="Teléfono" nombre="telefono">
          <input id="telefono" name="telefono" defaultValue={empresa?.telefono ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Nº de empleados" nombre="num_empleados">
          <input id="num_empleados" name="num_empleados" type="number" min="0" defaultValue={empresa?.num_empleados ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Ciudad" nombre="ciudad">
          <input id="ciudad" name="ciudad" defaultValue={empresa?.ciudad ?? ''} className={claseInput} placeholder="Zaragoza" />
        </Campo>
        <Campo etiqueta="País" nombre="pais">
          <input id="pais" name="pais" defaultValue={empresa?.pais ?? 'España'} className={claseInput} />
        </Campo>
      </div>

      <Campo etiqueta="Dirección" nombre="direccion">
        <input id="direccion" name="direccion" defaultValue={empresa?.direccion ?? ''} className={claseInput} />
      </Campo>

      <Campo etiqueta="Notas" nombre="notas">
        <textarea id="notas" name="notas" rows={3} defaultValue={empresa?.notas ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
    </>
  );
}
