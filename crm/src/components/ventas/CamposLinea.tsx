'use client';

import { useState } from 'react';

import { Buscador } from '@/components/ventas/Buscador';
import { Campo, claseInput } from '@/components/ui';
import { importe } from '@/lib/formato';
import { aNumero, baseLinea } from '@/lib/ventas';
import type { LineaDocumento, TipoImpuesto, TipoLinea } from '@/types/ventas';

export interface ProductoOpcion {
  id: string;
  codigo: string | null;
  nombre: string;
  descripcion: string | null;
  precio_base: number;
  unidad: string;
  tipo_impuesto_id: string;
}

const TIPOS: Array<{ valor: TipoLinea; titulo: string; ayuda: string }> = [
  { valor: 'producto', titulo: 'Producto o servicio', ayuda: 'Una línea con precio' },
  { valor: 'seccion', titulo: 'Sección', ayuda: 'Un título para agrupar líneas' },
  { valor: 'nota', titulo: 'Nota', ayuda: 'Un texto aclaratorio sin precio' },
];

/** A qué documento pertenece la línea: presupuesto o factura. */
export interface DocumentoLinea { campo: 'presupuesto_id' | 'factura_id'; id: string }

/**
 * Campos de una línea del presupuesto o de la factura.
 * Al elegir un producto se rellenan la descripción, el precio y el IVA, y el
 * importe se calcula mientras se escribe (ficha 12). El importe definitivo
 * lo calcula la base de datos con el mismo redondeo.
 */
export function CamposLinea({
  documento, productos, impuestos, linea, permitirNegativos = false,
}: {
  documento: DocumentoLinea;
  productos: ProductoOpcion[];
  impuestos: TipoImpuesto[];
  linea?: LineaDocumento;
  /** Rectificativas y abonos: la cantidad puede ser negativa (una devolución, un descuento). */
  permitirNegativos?: boolean;
}) {
  const porDefecto = impuestos.find((i) => i.por_defecto)?.id ?? impuestos[0]?.id ?? '';
  const [tipo, setTipo] = useState<TipoLinea>(linea?.tipo_linea ?? 'producto');
  const [descripcion, setDescripcion] = useState(linea?.descripcion ?? '');
  const [cantidad, setCantidad] = useState(String(linea?.cantidad ?? 1));
  const [precio, setPrecio] = useState(linea ? String(linea.precio_unitario) : '');
  const [descuento, setDescuento] = useState(String(linea?.descuento_pct ?? 0));
  const [impuesto, setImpuesto] = useState(linea?.tipo_impuesto_id ?? porDefecto);

  const base = baseLinea(aNumero(cantidad, 0), aNumero(precio, 0), aNumero(descuento, 0));
  const pct = Number(impuestos.find((i) => i.id === impuesto)?.porcentaje ?? 0);
  const cuota = Math.round(base * pct) / 100;

  return (
    <>
      {linea && <input type="hidden" name="id" value={linea.id} />}
      <input type="hidden" name={documento.campo} value={documento.id} />

      <fieldset>
        <legend className="mb-space-sm font-label-md text-[13px] font-bold text-primary">Tipo de línea</legend>
        <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-3">
          {TIPOS.map((t) => (
            <label
              key={t.valor}
              className={[
                'flex min-h-11 cursor-pointer flex-col rounded-lg border-2 px-3 py-2',
                tipo === t.valor ? 'border-brand-teal bg-surface-container-low' : 'border-surface-container-high',
              ].join(' ')}
            >
              <span className="flex items-center gap-2 font-label-md text-[13px] font-bold text-on-surface">
                <input
                  type="radio" name="tipo_linea" value={t.valor}
                  checked={tipo === t.valor} onChange={() => setTipo(t.valor)}
                  className="accent-[theme(colors.brand-navy)]"
                />
                {t.titulo}
              </span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">{t.ayuda}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {tipo === 'producto' && (
        <Buscador
          nombre="producto_id"
          etiqueta="Producto del catálogo"
          opciones={productos.map((p) => ({ id: p.id, texto: p.nombre, detalle: p.codigo }))}
          valorInicial={linea?.producto_id}
          placeholder="Busca por nombre o código…"
          ayuda="Opcional: rellena la descripción, el precio y el IVA. Puedes cambiarlos."
          onElegir={(o) => {
            const p = productos.find((x) => x.id === o?.id);
            if (!p) return;
            setDescripcion(p.descripcion ? `${p.nombre}: ${p.descripcion}` : p.nombre);
            setPrecio(String(p.precio_base));
            setImpuesto(p.tipo_impuesto_id);
          }}
        />
      )}

      <Campo etiqueta={tipo === 'producto' ? 'Descripción *' : tipo === 'seccion' ? 'Título de la sección *' : 'Texto de la nota *'} nombre="descripcion">
        <textarea
          id="descripcion" name="descripcion" required rows={tipo === 'seccion' ? 1 : 2} maxLength={2000}
          value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
          className={`${claseInput} resize-none`}
        />
      </Campo>

      {tipo === 'producto' && (
        <>
          {permitirNegativos && (
            <p className="font-body-sm text-[12px] text-on-surface-variant">
              En una rectificativa o un abono, pon la cantidad en negativo para restar (p. ej. −1).
            </p>
          )}
          <div className="grid grid-cols-2 gap-space-md sm:grid-cols-4">
            <Campo etiqueta="Cantidad *" nombre="cantidad">
              <input id="cantidad" name="cantidad" type="number" step="0.001" min={permitirNegativos ? undefined : '0.001'} required
                value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={`${claseInput} text-right`} />
            </Campo>
            <Campo etiqueta="Precio unitario (€) *" nombre="precio_unitario">
              <input id="precio_unitario" name="precio_unitario" type="number" step="0.01" min="0" required
                value={precio} onChange={(e) => setPrecio(e.target.value)} className={`${claseInput} text-right`} />
            </Campo>
            <Campo etiqueta="Descuento (%)" nombre="descuento_pct">
              <input id="descuento_pct" name="descuento_pct" type="number" step="0.01" min="0" max="100"
                value={descuento} onChange={(e) => setDescuento(e.target.value)} className={`${claseInput} text-right`} />
            </Campo>
            <Campo etiqueta="IVA *" nombre="tipo_impuesto_id">
              <select id="tipo_impuesto_id" name="tipo_impuesto_id" value={impuesto} onChange={(e) => setImpuesto(e.target.value)} className={claseInput}>
                {impuestos.map((i) => (
                  <option key={i.id} value={i.id}>{i.nombre}</option>
                ))}
              </select>
            </Campo>
          </div>

          <p aria-live="polite" className="rounded-lg bg-surface-container-low px-space-md py-space-sm text-right font-body-sm text-[13px] text-on-surface-variant">
            Importe: <strong className="font-bold text-primary">{importe(base)}</strong>
            {' '}+ IVA {importe(cuota)} = <strong className="font-bold text-primary">{importe(base + cuota)}</strong>
          </p>
        </>
      )}
    </>
  );
}
