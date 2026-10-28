'use client';

import { Buscador } from '@/components/ventas/Buscador';
import { Campo, claseInput } from '@/components/ui';
import type { Factura } from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO } from '@/types/ventas';

/**
 * Campos de una factura en borrador. En el alta solo se elige el cliente;
 * el resto se completa en la ficha. Valores por defecto (ficha 12): la fecha
 * de la factura es el día en que se emite y el vencimiento sale de los días
 * de pago del cliente.
 */
export function CamposFactura({
  empresas, factura,
}: {
  empresas?: Array<{ id: string; nombre: string; cif: string | null }>;
  factura?: Factura;
}) {
  return (
    <>
      {factura && <input type="hidden" name="id" value={factura.id} />}
      {!factura && empresas && (
        <Buscador
          nombre="empresa_id"
          etiqueta="Cliente"
          requerido
          opciones={empresas.map((e) => ({ id: e.id, texto: e.nombre, detalle: e.cif ?? 'sin CIF' }))}
          placeholder="Busca por nombre o CIF…"
          ayuda="Para emitir la factura, el cliente necesita CIF y dirección."
        />
      )}

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        {factura && (
          <Campo etiqueta="Fecha de la factura" nombre="fecha_expedicion">
            <input id="fecha_expedicion" name="fecha_expedicion" type="date" defaultValue={factura.fecha_expedicion ?? ''} className={claseInput} />
            <span className="block font-body-sm text-[12px] text-on-surface-variant">Vacía: el día que la emitas.</span>
          </Campo>
        )}
        <Campo etiqueta="Fecha de la operación" nombre="fecha_operacion">
          <input id="fecha_operacion" name="fecha_operacion" type="date" defaultValue={factura?.fecha_operacion ?? ''} className={claseInput} />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">Si el servicio se hizo otro día.</span>
        </Campo>
        {factura && (
          <Campo etiqueta="Vencimiento" nombre="fecha_vencimiento">
            <input id="fecha_vencimiento" name="fecha_vencimiento" type="date" defaultValue={factura.fecha_vencimiento ?? ''} className={claseInput} />
            <span className="block font-body-sm text-[12px] text-on-surface-variant">Vacío: según los días de pago del cliente.</span>
          </Campo>
        )}
        <Campo etiqueta="Forma de pago" nombre="forma_pago">
          <select id="forma_pago" name="forma_pago" defaultValue={factura?.forma_pago ?? ''} className={claseInput}>
            {!factura && <option value="">La habitual del cliente</option>}
            {Object.entries(ETIQUETAS_FORMA_PAGO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </Campo>
      </div>

      <Campo etiqueta="Notas para el cliente" nombre="notas">
        <textarea id="notas" name="notas" rows={2} maxLength={2000} defaultValue={factura?.notas ?? ''} className={`${claseInput} resize-none`}
          placeholder="Aparecen en el PDF de la factura." />
      </Campo>
    </>
  );
}
