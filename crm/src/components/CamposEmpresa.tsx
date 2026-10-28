import { Campo, claseInput } from '@/components/ui';
import type { Empresa } from '@/types/database';
import { ETIQUETAS_FORMA_PAGO } from '@/types/ventas';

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

      {/* Lo que se imprime en presupuestos y facturas */}
      <fieldset className="space-y-space-md rounded-xl border border-surface-container-high p-space-md">
        <legend className="px-1 font-label-md text-[13px] font-bold text-primary">Datos de facturación</legend>
        <p className="font-body-sm text-[12px] text-on-surface-variant">
          Para emitir una factura hacen falta el CIF y la dirección.
        </p>
        <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
          <Campo etiqueta="Código postal" nombre="codigo_postal">
            <input id="codigo_postal" name="codigo_postal" inputMode="numeric" maxLength={10} defaultValue={empresa?.codigo_postal ?? ''} className={claseInput} placeholder="50001" />
          </Campo>
          <Campo etiqueta="Provincia" nombre="provincia">
            <input id="provincia" name="provincia" defaultValue={empresa?.provincia ?? ''} className={claseInput} placeholder="Zaragoza" />
          </Campo>
          <Campo etiqueta="Correo de facturación" nombre="email_facturacion">
            <input id="email_facturacion" name="email_facturacion" type="email" defaultValue={empresa?.email_facturacion ?? ''} className={claseInput} placeholder="facturas@empresa.es" />
          </Campo>
          <Campo etiqueta="Días para pagar" nombre="dias_pago">
            <input id="dias_pago" name="dias_pago" type="number" min="0" max="365" defaultValue={empresa?.dias_pago ?? 30} className={claseInput} />
          </Campo>
          <Campo etiqueta="Forma de pago habitual" nombre="forma_pago_habitual">
            <select id="forma_pago_habitual" name="forma_pago_habitual" defaultValue={empresa?.forma_pago_habitual ?? 'transferencia'} className={claseInput}>
              {Object.entries(ETIQUETAS_FORMA_PAGO).map(([clave, etiqueta]) => (
                <option key={clave} value={clave}>{etiqueta}</option>
              ))}
            </select>
          </Campo>
        </div>
      </fieldset>

      <Campo etiqueta="Notas" nombre="notas">
        <textarea id="notas" name="notas" rows={3} defaultValue={empresa?.notas ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
    </>
  );
}
