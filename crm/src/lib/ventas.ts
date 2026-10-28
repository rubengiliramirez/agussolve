/**
 * Utilidades del módulo de Ventas que comparten las pantallas y las acciones.
 * Sin dependencias de servidor: se pueden usar también en componentes cliente.
 */
import type { LineaDocumento } from '@/types/ventas';

/** Número escrito en un formulario («12,5» o «12.5») o el valor por defecto. */
export function aNumero(valor: FormDataEntryValue | string | null | undefined, porDefecto: number): number {
  if (typeof valor !== 'string' || valor.trim() === '') return porDefecto;
  const n = Number(valor.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : porDefecto;
}

/** Base de una línea con el mismo redondeo que la base de datos. */
export function baseLinea(cantidad: number, precio: number, descuentoPct: number): number {
  return Math.round(cantidad * precio * (1 - descuentoPct / 100) * 100) / 100;
}

/**
 * Totales con el IVA desglosado por tipo (21 %, 10 %…), como se imprimen en
 * un presupuesto o una factura. Los totales «de verdad» los calcula la base
 * de datos; esto solo agrupa lo que ya viene calculado por línea.
 */
export function desgloseImpuestos(lineas: Pick<LineaDocumento, 'tipo_linea' | 'porcentaje_impuesto' | 'base' | 'cuota'>[]) {
  const porTipo = new Map<number, { base: number; cuota: number }>();
  for (const l of lineas) {
    if (l.tipo_linea !== 'producto') continue;
    const pct = Number(l.porcentaje_impuesto);
    const actual = porTipo.get(pct) ?? { base: 0, cuota: 0 };
    actual.base += Number(l.base);
    actual.cuota += Number(l.cuota);
    porTipo.set(pct, actual);
  }
  return [...porTipo.entries()]
    .sort(([a], [b]) => b - a)
    .map(([porcentaje, v]) => ({ porcentaje, base: v.base, cuota: v.cuota }));
}

/** Porcentaje sin decimales sobrantes: 21 → «21 %», 10,5 → «10,5 %». */
export function porcentaje(valor: number | string): string {
  return `${Number(valor).toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`;
}

/** Cantidad sin ceros de relleno: 1,000 → «1»; 2,5 → «2,5». */
export function cantidad(valor: number | string): string {
  return Number(valor).toLocaleString('es-ES', { maximumFractionDigits: 3 });
}
