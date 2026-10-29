'use client';

import { useRef } from 'react';

import { Buscador } from '@/components/ventas/Buscador';
import { Campo, claseInput } from '@/components/ui';
import type { Suscripcion } from '@/types/facturacion';
import { ETIQUETAS_PERIODICIDAD, type Periodicidad, type TipoImpuesto } from '@/types/ventas';

export interface ProductoSuscripcion {
  id: string;
  nombre: string;
  codigo: string | null;
  precio_base: number;
  tipo_impuesto_id: string | null;
  periodicidad: Periodicidad | null;
}

/**
 * Campos de una suscripción. Al elegir el producto se rellenan el texto, el
 * precio, el IVA y la periodicidad del catálogo (ficha 12: valores por
 * defecto); se pueden cambiar.
 */
export function CamposSuscripcion({
  empresas, productos, impuestos, suscripcion, hoy,
}: {
  empresas?: Array<{ id: string; nombre: string; cif: string | null }>;
  productos: ProductoSuscripcion[];
  impuestos: TipoImpuesto[];
  suscripcion?: Suscripcion;
  hoy: string;
}) {
  const descripcion = useRef<HTMLInputElement>(null);
  const precio = useRef<HTMLInputElement>(null);
  const impuesto = useRef<HTMLSelectElement>(null);
  const periodo = useRef<HTMLSelectElement>(null);
  const porDefecto = impuestos.find((i) => i.por_defecto)?.id ?? impuestos[0]?.id;

  function alElegirProducto(id: string) {
    const p = productos.find((x) => x.id === id);
    if (!p) return;
    if (descripcion.current && !descripcion.current.value) descripcion.current.value = p.nombre;
    if (precio.current) precio.current.value = String(p.precio_base);
    if (impuesto.current && p.tipo_impuesto_id) impuesto.current.value = p.tipo_impuesto_id;
    if (periodo.current && p.periodicidad) periodo.current.value = p.periodicidad;
  }

  return (
    <>
      {suscripcion && <input type="hidden" name="id" value={suscripcion.id} />}
      {!suscripcion && empresas && (
        <Buscador
          nombre="empresa_id" etiqueta="Cliente" requerido
          opciones={empresas.map((e) => ({ id: e.id, texto: e.nombre, detalle: e.cif ?? 'sin CIF' }))}
          placeholder="Busca por nombre o CIF…"
        />
      )}

      <Campo etiqueta="Producto o servicio *" nombre="producto_id">
        <select id="producto_id" name="producto_id" required defaultValue={suscripcion?.producto_id ?? ''} className={claseInput}
          onChange={(e) => alElegirProducto(e.target.value)}>
          <option value="" disabled>Elige del catálogo…</option>
          {productos.map((p) => (
            <option key={p.id} value={p.id}>{p.codigo ? `${p.codigo} · ` : ''}{p.nombre}</option>
          ))}
        </select>
      </Campo>

      <Campo etiqueta="Texto en la factura *" nombre="descripcion">
        <input ref={descripcion} id="descripcion" name="descripcion" required minLength={2} maxLength={300}
          defaultValue={suscripcion?.descripcion ?? ''} className={claseInput} placeholder="Mantenimiento mensual de la plataforma" />
        <span className="block font-body-sm text-[12px] text-on-surface-variant">Cada factura le añade el periodo, p. ej. «del 01/11/2026 al 30/11/2026».</span>
      </Campo>

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-4">
        <Campo etiqueta="Cantidad *" nombre="cantidad">
          <input id="cantidad" name="cantidad" type="number" inputMode="decimal" min="0.001" step="0.001" required
            defaultValue={suscripcion?.cantidad ?? 1} className={`${claseInput} text-right tabular-nums`} />
        </Campo>
        <Campo etiqueta="Precio (€) *" nombre="precio">
          <input ref={precio} id="precio" name="precio" type="number" inputMode="decimal" min="0" step="0.01" required
            defaultValue={suscripcion?.precio ?? ''} className={`${claseInput} text-right tabular-nums`} />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">Por periodo, sin IVA.</span>
        </Campo>
        <Campo etiqueta="IVA *" nombre="tipo_impuesto_id">
          <select ref={impuesto} id="tipo_impuesto_id" name="tipo_impuesto_id" required defaultValue={suscripcion?.tipo_impuesto_id ?? porDefecto} className={claseInput}>
            {impuestos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Se factura *" nombre="periodicidad">
          <select ref={periodo} id="periodicidad" name="periodicidad" required defaultValue={suscripcion?.periodicidad ?? 'mensual'} className={claseInput}>
            {Object.entries(ETIQUETAS_PERIODICIDAD).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </Campo>
      </div>

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Campo etiqueta="Empieza *" nombre="fecha_inicio">
          <input id="fecha_inicio" name="fecha_inicio" type="date" required defaultValue={suscripcion?.fecha_inicio ?? hoy} className={claseInput} />
        </Campo>
        <Campo etiqueta="Próxima factura" nombre="proxima_facturacion">
          <input id="proxima_facturacion" name="proxima_facturacion" type="date" defaultValue={suscripcion?.proxima_facturacion ?? ''} className={claseInput} />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">Vacía: el día que empieza.</span>
        </Campo>
        <Campo etiqueta="Termina" nombre="fecha_fin">
          <input id="fecha_fin" name="fecha_fin" type="date" defaultValue={suscripcion?.fecha_fin ?? ''} className={claseInput} />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">Vacía: hasta que se cancele.</span>
        </Campo>
      </div>
    </>
  );
}
