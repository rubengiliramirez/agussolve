'use client';

import { useState } from 'react';

import { Campo, claseInput } from '@/components/ui';
import { euros } from '@/lib/formato';
import type { Servicio } from '@/types/database';

/**
 * Campos para añadir un servicio a una oportunidad.
 *
 * El precio unitario se rellena con el precio base del catálogo al elegir el
 * servicio, y se puede ajustar a mano (descuentos, extras). Antes salía a 0
 * y era fácil guardar una línea sin valor.
 */
export function CamposLineaServicio({ servicios }: { servicios: Servicio[] }) {
  const [precio, setPrecio] = useState(String(servicios[0]?.precio_base ?? 0));
  const [cantidad, setCantidad] = useState('1');

  if (servicios.length === 0) {
    return (
      <p className="font-body-sm text-[13px] text-on-surface-variant">
        No hay servicios activos en el catálogo. Un administrador puede crearlos en Catálogo.
      </p>
    );
  }

  const subtotal = Number(precio || 0) * Number(cantidad || 0);

  return (
    <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
      <div className="sm:col-span-3">
        <Campo etiqueta="Servicio" nombre="servicio_id">
          <select
            id="servicio_id"
            name="servicio_id"
            required
            className={claseInput}
            onChange={(e) => {
              const elegido = servicios.find((s) => s.id === e.target.value);
              if (elegido) setPrecio(String(elegido.precio_base));
            }}
          >
            {servicios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre} — {euros(s.precio_base)}
              </option>
            ))}
          </select>
        </Campo>
      </div>

      <Campo etiqueta="Cantidad" nombre="cantidad">
        <input
          id="cantidad" name="cantidad" type="number" min="1" required
          value={cantidad} onChange={(e) => setCantidad(e.target.value)}
          className={claseInput}
        />
      </Campo>

      <div className="sm:col-span-2">
        <Campo etiqueta="Precio unitario (€)" nombre="precio_unitario">
          <input
            id="precio_unitario" name="precio_unitario" type="number" min="0" step="1" required
            value={precio} onChange={(e) => setPrecio(e.target.value)}
            className={claseInput}
          />
        </Campo>
      </div>

      <p className="font-body-sm text-[12px] text-on-surface-variant sm:col-span-3">
        Subtotal: <strong className="text-primary">{euros(subtotal)}</strong>. El valor total de la
        oportunidad lo recalcula un trigger de Postgres, no la aplicación.
      </p>
    </div>
  );
}
