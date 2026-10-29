'use client';

import { useState } from 'react';

import { SubidaArchivo } from '@/components/SubidaArchivo';
import { Buscador } from '@/components/ventas/Buscador';
import { Campo, claseInput } from '@/components/ui';
import { importe } from '@/lib/formato';
import { BUCKET_GASTOS, type FacturaRecibida } from '@/types/facturacion';

export interface ProveedorOpcion { id: string; nombre: string; nif: string | null; categoria_gasto: string | null }

const IVAS = [21, 10, 4, 0];

/**
 * Factura de un proveedor. El total se calcula solo (base + IVA − retención,
 * igual que la regla de la base de datos) y la cuota se propone con el IVA
 * elegido. El PDF o la foto se sube directamente al almacenamiento privado.
 */
export function CamposGasto({ proveedores, gasto }: { proveedores: ProveedorOpcion[]; gasto?: FacturaRecibida }) {
  const [base, setBase] = useState(gasto ? String(gasto.base_imponible) : '');
  const [cuota, setCuota] = useState(gasto ? String(gasto.cuota_iva) : '');
  const [retencion, setRetencion] = useState(gasto ? String(gasto.retencion) : '0');
  const [categoria, setCategoria] = useState(gasto?.categoria_gasto ?? '');
  const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const total = Math.round((n(base) + n(cuota) - n(retencion)) * 100) / 100;

  return (
    <>
      {gasto && <input type="hidden" name="id" value={gasto.id} />}
      <Buscador
        nombre="proveedor_id" etiqueta="Proveedor" requerido valorInicial={gasto?.proveedor_id}
        opciones={proveedores.map((p) => ({ id: p.id, texto: p.nombre, detalle: p.nif }))}
        placeholder="Busca por nombre o NIF…"
        ayuda="¿No está? Créalo antes en Facturación → Proveedores."
        onElegir={(o) => {
          const p = proveedores.find((x) => x.id === o?.id);
          if (p?.categoria_gasto && !categoria) setCategoria(p.categoria_gasto);
        }}
      />

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Campo etiqueta="N.º de su factura *" nombre="numero_proveedor">
          <input id="numero_proveedor" name="numero_proveedor" required maxLength={60} defaultValue={gasto?.numero_proveedor ?? ''} className={claseInput} placeholder="A-118" />
        </Campo>
        <Campo etiqueta="Fecha de la factura *" nombre="fecha_expedicion">
          <input id="fecha_expedicion" name="fecha_expedicion" type="date" required defaultValue={gasto?.fecha_expedicion ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Vence" nombre="fecha_vencimiento">
          <input id="fecha_vencimiento" name="fecha_vencimiento" type="date" defaultValue={gasto?.fecha_vencimiento ?? ''} className={claseInput} />
        </Campo>
      </div>

      <Campo etiqueta="Concepto" nombre="concepto">
        <input id="concepto" name="concepto" maxLength={300} defaultValue={gasto?.concepto ?? ''} className={claseInput} placeholder="Alquiler de la oficina de noviembre" />
      </Campo>

      <div className="grid grid-cols-2 gap-space-md sm:grid-cols-4">
        <Campo etiqueta="Base (€) *" nombre="base_imponible">
          <input id="base_imponible" name="base_imponible" type="number" inputMode="decimal" step="0.01" required value={base}
            onChange={(e) => setBase(e.target.value)} className={`${claseInput} text-right tabular-nums`} />
        </Campo>
        <Campo etiqueta="IVA (€)" nombre="cuota_iva">
          <input id="cuota_iva" name="cuota_iva" type="number" inputMode="decimal" step="0.01" value={cuota}
            onChange={(e) => setCuota(e.target.value)} className={`${claseInput} text-right tabular-nums`} />
          <span className="grid grid-cols-4 gap-1 pt-1" aria-label="Calcular el IVA con un porcentaje">
            {IVAS.map((p) => (
              <button key={p} type="button" onClick={() => setCuota((Math.round(n(base) * p) / 100).toFixed(2))}
                className="min-h-8 rounded-md bg-surface-container-highest px-0 font-label-sm text-[11px] font-bold text-primary">
                {p} %
              </button>
            ))}
          </span>
        </Campo>
        <Campo etiqueta="Retención (€)" nombre="retencion">
          <input id="retencion" name="retencion" type="number" inputMode="decimal" min="0" step="0.01" value={retencion}
            onChange={(e) => setRetencion(e.target.value)} className={`${claseInput} text-right tabular-nums`} />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">IRPF de autónomos.</span>
        </Campo>
        <div className="space-y-1">
          <p className="font-label-md text-[13px] font-bold text-primary">Total</p>
          <p className="flex min-h-10 items-center justify-end rounded-lg bg-surface-container px-3 font-title-md text-[16px] font-bold tabular-nums text-primary" aria-live="polite">
            {importe(total)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Categoría" nombre="categoria_gasto">
          <input id="categoria_gasto" name="categoria_gasto" maxLength={80} value={categoria} onChange={(e) => setCategoria(e.target.value)}
            list="categorias-gasto" className={claseInput} placeholder="Alquiler, Infraestructura…" />
          <datalist id="categorias-gasto">
            {['Alquiler', 'Infraestructura', 'Material de oficina', 'Suministros', 'Software', 'Asesoría', 'Viajes', 'Formación'].map((c) => <option key={c} value={c} />)}
          </datalist>
        </Campo>
        <SubidaArchivo
          nombre="archivo_path" etiqueta="PDF o foto de la factura" bucket={BUCKET_GASTOS}
          carpeta="{proveedor_id}" accept="application/pdf,image/png,image/jpeg,image/webp"
          valorInicial={gasto?.archivo_path} ayuda="Opcional. Se guarda en privado (hasta 10 MB)."
        />
      </div>

      {!gasto && (
        <label className="flex min-h-11 items-center gap-2 font-body-sm text-[13px] text-on-surface">
          <input type="checkbox" name="revisada" value="si" defaultChecked className="h-5 w-5 accent-brand-navy" />
          Ya la he revisado: queda pendiente de pago
        </label>
      )}
    </>
  );
}
