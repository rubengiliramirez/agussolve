'use client';

import { useState, useTransition } from 'react';

import { crearProveedorLeido, type Lectura } from '@/app/actions/ocr';
import { LectorFactura } from '@/components/facturacion/LectorFactura';
import { SubidaArchivo } from '@/components/SubidaArchivo';
import { Buscador } from '@/components/ventas/Buscador';
import { Campo, claseBotonSec, claseInput } from '@/components/ui';
import { importe } from '@/lib/formato';
import { BUCKET_GASTOS, type FacturaRecibida } from '@/types/facturacion';

export interface ProveedorOpcion { id: string; nombre: string; nif: string | null; categoria_gasto: string | null }

const IVAS = [21, 10, 4, 0];
const dosDecimales = (v: number | null) => (v === null ? '' : v.toFixed(2));

interface Leido {
  numero: string; fecha: string; vencimiento: string; concepto: string;
  proveedor: string | null; archivo: string | null; datos: string;
}

/**
 * Factura de un proveedor. El total se calcula solo (base + IVA − retención,
 * igual que la regla de la base de datos) y la cuota se propone con el IVA
 * elegido. El PDF o la foto se sube directamente al almacenamiento privado.
 *
 * Fase 8: en una factura nueva, si la IA está configurada, se puede leer la
 * foto o el PDF y los campos se rellenan solos (la persona revisa y guarda).
 */
export function CamposGasto({ proveedores: iniciales, gasto, lectorIA = false }: {
  proveedores: ProveedorOpcion[]; gasto?: FacturaRecibida; lectorIA?: boolean;
}) {
  const [proveedores, setProveedores] = useState(iniciales);
  const [base, setBase] = useState(gasto ? String(gasto.base_imponible) : '');
  const [cuota, setCuota] = useState(gasto ? String(gasto.cuota_iva) : '');
  const [retencion, setRetencion] = useState(gasto ? String(gasto.retencion) : '0');
  const [categoria, setCategoria] = useState(gasto?.categoria_gasto ?? '');
  // Lo leído por la IA: los campos no controlados se vuelven a montar (key) con estos valores
  const [leido, setLeido] = useState<Leido | null>(null);
  const [version, setVersion] = useState(0);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [sinProveedor, setSinProveedor] = useState<{ nombre: string; nif: string | null } | null>(null);
  const [creando, startCreando] = useTransition();
  const [errorProveedor, setErrorProveedor] = useState<string | null>(null);
  const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const total = Math.round((n(base) + n(cuota) - n(retencion)) * 100) / 100;

  function alLeer(lectura: Lectura, archivo: string | null) {
    const d = lectura.datos;
    if (!d) return;
    if (d.base_imponible !== null) setBase(dosDecimales(d.base_imponible));
    if (d.cuota_iva !== null) setCuota(dosDecimales(d.cuota_iva));
    else if (d.base_imponible !== null && d.porcentaje_iva !== null) setCuota((Math.round(d.base_imponible * d.porcentaje_iva) / 100).toFixed(2));
    setRetencion(dosDecimales(d.retencion ?? 0));

    const p = lectura.proveedor ?? null;
    if (p && !proveedores.some((x) => x.id === p.id)) {
      setProveedores((l) => [...l, { id: p.id, nombre: p.nombre, nif: d.proveedor_nif, categoria_gasto: null }]);
    }
    const categoriaProveedor = p ? proveedores.find((x) => x.id === p.id)?.categoria_gasto : null;
    if (categoriaProveedor && !categoria) setCategoria(categoriaProveedor);

    setSinProveedor(!p && d.proveedor_nombre ? { nombre: d.proveedor_nombre, nif: d.proveedor_nif } : null);
    setErrorProveedor(null);
    setAvisos(lectura.avisos ?? []);
    setLeido({
      numero: d.numero ?? '', fecha: d.fecha ?? '', vencimiento: d.vencimiento ?? '', concepto: d.concepto ?? '',
      proveedor: p?.id ?? null, archivo, datos: JSON.stringify(d),
    });
    setVersion((v) => v + 1);
  }

  function crearProveedor() {
    if (!sinProveedor) return;
    startCreando(async () => {
      const r = await crearProveedorLeido(sinProveedor.nombre, sinProveedor.nif);
      if (!r.ok || !r.id) { setErrorProveedor(r.error ?? 'No se pudo crear.'); return; }
      const nuevo = { id: r.id, nombre: sinProveedor.nombre, nif: sinProveedor.nif, categoria_gasto: null };
      setProveedores((l) => [...l, nuevo]);
      setLeido((l) => (l ? { ...l, proveedor: nuevo.id } : l));
      setSinProveedor(null);
      setVersion((v) => v + 1);
    });
  }

  return (
    <>
      {gasto && <input type="hidden" name="id" value={gasto.id} />}
      {!gasto && lectorIA && <LectorFactura alLeer={alLeer} />}
      {leido && (
        <>
          <input type="hidden" name="origen" value="ocr" />
          <input type="hidden" name="datos_ocr" value={leido.datos} />
        </>
      )}
      {avisos.length > 0 && (
        <ul role="status" className="space-y-1 rounded-lg bg-error-container px-3 py-2 font-body-sm text-[13px] font-semibold text-on-error-container">
          {avisos.map((a) => <li key={a}>! {a}</li>)}
        </ul>
      )}

      <Buscador
        key={`proveedor-${version}`}
        nombre="proveedor_id" etiqueta="Proveedor" requerido valorInicial={leido ? leido.proveedor : gasto?.proveedor_id}
        opciones={proveedores.map((p) => ({ id: p.id, texto: p.nombre, detalle: p.nif }))}
        placeholder="Busca por nombre o NIF…"
        ayuda="¿No está? Créalo antes en Facturación → Proveedores."
        onElegir={(o) => {
          const p = proveedores.find((x) => x.id === o?.id);
          if (p?.categoria_gasto && !categoria) setCategoria(p.categoria_gasto);
        }}
      />
      {sinProveedor && (
        <div className="flex flex-wrap items-center gap-space-sm rounded-lg bg-surface-container-low px-3 py-2">
          <p className="flex-1 font-body-sm text-[13px] text-on-surface">
            La factura es de <strong>{sinProveedor.nombre}</strong>{sinProveedor.nif ? ` (${sinProveedor.nif})` : ''} y no está en tus proveedores.
          </p>
          <button type="button" onClick={crearProveedor} disabled={creando} className={`${claseBotonSec} min-h-11`}>
            {creando ? 'Creando…' : 'Crear proveedor'}
          </button>
          {errorProveedor && <p role="alert" className="w-full font-body-sm text-[12px] font-semibold text-error">! {errorProveedor}</p>}
        </div>
      )}

      <div key={`fechas-${version}`} className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Campo etiqueta="N.º de su factura *" nombre="numero_proveedor">
          <input id="numero_proveedor" name="numero_proveedor" required maxLength={60} defaultValue={leido?.numero ?? gasto?.numero_proveedor ?? ''} className={claseInput} placeholder="A-118" />
        </Campo>
        <Campo etiqueta="Fecha de la factura *" nombre="fecha_expedicion">
          <input id="fecha_expedicion" name="fecha_expedicion" type="date" required defaultValue={leido?.fecha ?? gasto?.fecha_expedicion ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Vence" nombre="fecha_vencimiento">
          <input id="fecha_vencimiento" name="fecha_vencimiento" type="date" defaultValue={leido?.vencimiento ?? gasto?.fecha_vencimiento ?? ''} className={claseInput} />
        </Campo>
      </div>

      <Campo key={`concepto-${version}`} etiqueta="Concepto" nombre="concepto">
        <input id="concepto" name="concepto" maxLength={300} defaultValue={leido?.concepto ?? gasto?.concepto ?? ''} className={claseInput} placeholder="Alquiler de la oficina de noviembre" />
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
          key={`archivo-${version}`}
          nombre="archivo_path" etiqueta="PDF o foto de la factura" bucket={BUCKET_GASTOS}
          carpeta="{proveedor_id}" accept="application/pdf,image/png,image/jpeg,image/webp"
          valorInicial={leido?.archivo ?? gasto?.archivo_path} ayuda="Opcional. Se guarda en privado (hasta 10 MB)."
        />
      </div>

      {!gasto && (
        <label key={`revisada-${version}`} className="flex min-h-11 items-center gap-2 font-body-sm text-[13px] text-on-surface">
          {/* Lo que ha leído la IA entra «por revisar» salvo que la persona marque que ya lo ha comprobado */}
          <input type="checkbox" name="revisada" value="si" defaultChecked={!leido} className="h-5 w-5 accent-brand-navy" />
          Ya la he revisado: queda pendiente de pago
        </label>
      )}
    </>
  );
}
