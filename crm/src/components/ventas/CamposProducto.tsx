'use client';

import { useState } from 'react';

import { Campo, claseInput } from '@/components/ui';
import type { Servicio } from '@/types/database';
import {
  ETIQUETAS_PERIODICIDAD, ETIQUETAS_TIPO_PRODUCTO, type TipoImpuesto, type TipoProducto,
} from '@/types/ventas';

/** Campos de un producto del catálogo. La periodicidad solo aparece en las suscripciones. */
export function CamposProducto({ impuestos, producto }: { impuestos: TipoImpuesto[]; producto?: Servicio }) {
  const [tipo, setTipo] = useState<TipoProducto>(producto?.tipo ?? 'servicio');
  const porDefecto = impuestos.find((i) => i.por_defecto)?.id ?? '';

  return (
    <>
      {producto && <input type="hidden" name="id" value={producto.id} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Campo etiqueta="Código" nombre="codigo">
          <input id="codigo" name="codigo" maxLength={20} defaultValue={producto?.codigo ?? ''} placeholder="SRV-006" className={`${claseInput} uppercase`} />
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Nombre *" nombre="nombre">
            <input id="nombre" name="nombre" required maxLength={120} defaultValue={producto?.nombre ?? ''} className={claseInput} />
          </Campo>
        </div>
      </div>
      <Campo etiqueta="Descripción" nombre="descripcion">
        <textarea id="descripcion" name="descripcion" rows={2} maxLength={1000} defaultValue={producto?.descripcion ?? ''} className={`${claseInput} resize-none`} />
        <span className="block font-body-sm text-[12px] text-on-surface-variant">Se copia en la línea del presupuesto al elegir el producto.</span>
      </Campo>
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Tipo *" nombre="tipo">
          <select id="tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoProducto)} className={claseInput}>
            {Object.entries(ETIQUETAS_TIPO_PRODUCTO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </Campo>
        {tipo === 'suscripcion' ? (
          <Campo etiqueta="Se cobra *" nombre="periodicidad">
            <select id="periodicidad" name="periodicidad" defaultValue={producto?.periodicidad ?? 'mensual'} className={claseInput}>
              {Object.entries(ETIQUETAS_PERIODICIDAD).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </Campo>
        ) : (
          <Campo etiqueta="Unidad" nombre="unidad">
            <input id="unidad" name="unidad" maxLength={20} defaultValue={producto?.unidad ?? 'unidad'} placeholder="hora, unidad, proyecto…" className={claseInput} />
          </Campo>
        )}
        <Campo etiqueta="Precio sin IVA (€) *" nombre="precio_base">
          <input id="precio_base" name="precio_base" type="number" step="0.01" min="0" required defaultValue={producto?.precio_base ?? ''} className={`${claseInput} text-right`} />
        </Campo>
        <Campo etiqueta="IVA *" nombre="tipo_impuesto_id">
          <select id="tipo_impuesto_id" name="tipo_impuesto_id" defaultValue={producto?.tipo_impuesto_id ?? porDefecto} className={claseInput}>
            {impuestos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
          </select>
        </Campo>
      </div>
      {tipo === 'suscripcion' && <input type="hidden" name="unidad" value={producto?.unidad ?? 'mes'} />}
      <label className="flex min-h-11 items-center gap-2 font-body-md text-[14px] text-on-surface">
        <input type="checkbox" name="activo" defaultChecked={producto?.activo ?? true} className="h-5 w-5 accent-[theme(colors.brand-navy)]" />
        Activo (se puede añadir a presupuestos)
      </label>
    </>
  );
}
