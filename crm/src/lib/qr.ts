import QRCode from 'qrcode';

import type { Factura } from '@/types/facturacion';

/**
 * QR de la factura (SIMULADO, decisión DV10).
 *
 * En Veri*factu real el QR lleva una URL de cotejo de la AEAT. Aquí NO se
 * pone ninguna URL de la AEAT: el QR contiene los mismos datos (NIF, número,
 * fecha, importe) y la palabra SIMULACION, para que nadie lo confunda con uno
 * válido.
 */
export function textoQr(f: Pick<Factura, 'codigo' | 'fecha_expedicion' | 'total' | 'huella' | 'emisor'>): string {
  const [a, m, d] = (f.fecha_expedicion ?? '').split('-');
  return [
    'SIMULACION VERI*FACTU (no enviado a la AEAT)',
    `NIF:${f.emisor?.nif ?? ''}`,
    `NUM:${f.codigo ?? ''}`,
    `FECHA:${d}-${m}-${a}`,
    `IMPORTE:${Number(f.total).toFixed(2)}`,
    `HUELLA:${(f.huella ?? '').slice(0, 16)}`,
  ].join(' | ');
}

/** Matriz de módulos del QR: true = cuadrado oscuro. */
export function matrizQr(texto: string): boolean[][] {
  const qr = QRCode.create(texto, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => Boolean(qr.modules.get(y, x))));
}

/**
 * SVG del QR para la pantalla. Usa `currentColor`, así el color sale de la
 * clase de texto (un token) y no hay que escribir ningún color a mano.
 */
export function svgQr(texto: string): string {
  const m = matrizQr(texto);
  const n = m.length;
  const margen = 2;
  let cuadros = '';
  m.forEach((fila, y) => fila.forEach((osc, x) => {
    if (osc) cuadros += `M${x + margen} ${y + margen}h1v1h-1z`;
  }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + margen * 2} ${n + margen * 2}" shape-rendering="crispEdges"><path fill="currentColor" d="${cuadros}"/></svg>`;
}
