import 'server-only';

import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';

import { cantidad as fmtCantidad, desgloseImpuestos, porcentaje } from '@/lib/ventas';
import { importe } from '@/lib/formato';
import { matrizQr } from '@/lib/qr';
import type { LineaDocumento } from '@/types/ventas';

import config from '../../../tailwind.config';

/**
 * PDF de presupuestos y facturas con pdf-lib (ya estaba en el proyecto para
 * las nóminas). Se genera al pedirlo a partir de los datos guardados: una
 * factura emitida no cambia, así que su PDF siempre sale igual.
 *
 * Los colores salen de los tokens de tailwind.config.ts: ningún color nuevo.
 */
const tokens = (config.theme?.extend?.colors ?? {}) as Record<string, string>;
function color(token: string): RGB {
  const hex = tokens[token]?.replace('#', '') ?? '000000';
  return rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255);
}
const C = {
  texto: color('on-surface'),
  suave: color('on-surface-variant'),
  marca: color('primary'),
  linea: color('outline-variant'),
  fondo: color('surface-container-low'),
  aviso: color('error'),
};

export interface Parte {
  nombre: string;
  nif?: string | null;
  lineas: Array<string | null | undefined>;
}

export interface DocumentoPdf {
  titulo: string;
  numero: string;
  /** Pares etiqueta → valor que van arriba a la derecha (fecha, vencimiento…). */
  datos: Array<[string, string]>;
  emisor: Parte;
  receptor: Parte;
  lineas: LineaDocumento[];
  /** Factura rectificada y motivo (rectificativas y abonos). */
  rectifica?: { codigo: string; motivo: string } | null;
  condiciones?: string | null;
  notas?: string | null;
  pie?: string | null;
  /** Texto del QR y su leyenda (solo facturas emitidas). */
  qr?: { texto: string; leyenda: string[] } | null;
  /** Marca de agua para borradores. */
  marcaAgua?: string | null;
}

const A4: [number, number] = [595.28, 841.89];
const M = 48; // margen

/** pdf-lib solo trae las fuentes estándar (WinAnsi): se cambian los caracteres que no tienen. */
function limpio(fuente: PDFFont, texto: string): string {
  return [...texto.replace(/[  ]/g, ' ').replace(/[−–]/g, '-').replace(/→/g, '->')]
    .map((c) => { try { fuente.encodeText(c); return c; } catch { return '?'; } })
    .join('');
}

/** Parte un texto en líneas que caben en `ancho`. */
function trocear(fuente: PDFFont, texto: string, tam: number, ancho: number): string[] {
  const salida: string[] = [];
  for (const parrafo of limpio(fuente, texto).split('\n')) {
    let linea = '';
    for (const palabra of parrafo.split(' ')) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(prueba, tam) > ancho && linea) {
        salida.push(linea);
        linea = palabra;
      } else {
        linea = prueba;
      }
    }
    salida.push(linea);
  }
  return salida;
}

export async function generarPdf(doc: DocumentoPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${doc.titulo} ${doc.numero}`);
  pdf.setAuthor(doc.emisor.nombre);
  pdf.setCreator('AgusSolve CRM');
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  let pagina: PDFPage = pdf.addPage(A4);
  let y = A4[1] - M;
  const ancho = A4[0] - M * 2;

  const escribir = (texto: string, x: number, yy: number, tam = 9, fuente = normal, c = C.texto) =>
    pagina.drawText(limpio(fuente, texto), { x, y: yy, size: tam, font: fuente, color: c });
  const derecha = (texto: string, xDer: number, yy: number, tam = 9, fuente = normal, c = C.texto) => {
    const t = limpio(fuente, texto);
    pagina.drawText(t, { x: xDer - fuente.widthOfTextAtSize(t, tam), y: yy, size: tam, font: fuente, color: c });
  };
  const marcaAgua = () => {
    if (!doc.marcaAgua) return;
    pagina.drawText(limpio(negrita, doc.marcaAgua), {
      x: 95, y: 250, size: 44, font: negrita, color: C.linea, opacity: 0.35,
      rotate: degrees(35),
    });
  };
  marcaAgua();

  // ---------------------------------------------------------- cabecera
  escribir(doc.emisor.nombre, M, y, 14, negrita, C.marca);
  let yEmisor = y - 14;
  for (const l of [doc.emisor.nif ? `NIF ${doc.emisor.nif}` : null, ...doc.emisor.lineas]) {
    if (!l) continue;
    escribir(l, M, yEmisor, 8.5, normal, C.suave);
    yEmisor -= 11;
  }
  derecha(doc.titulo, A4[0] - M, y, 14, negrita, C.marca);
  derecha(doc.numero, A4[0] - M, y - 18, 12, negrita);
  let yDatos = y - 34;
  for (const [etiqueta, valor] of doc.datos) {
    derecha(`${etiqueta}: ${valor}`, A4[0] - M, yDatos, 9, normal, C.suave);
    yDatos -= 12;
  }
  y = Math.min(yEmisor, yDatos) - 14;

  // ---------------------------------------------------------- cliente
  const lineasCliente = [doc.receptor.nif ? `NIF ${doc.receptor.nif}` : null, ...doc.receptor.lineas].filter(Boolean) as string[];
  const altoCliente = 36 + lineasCliente.length * 11;
  pagina.drawRectangle({ x: M, y: y - altoCliente + 6, width: ancho, height: altoCliente, color: C.fondo });
  escribir('CLIENTE', M + 10, y - 8, 7.5, negrita, C.suave);
  escribir(doc.receptor.nombre, M + 10, y - 22, 11, negrita);
  let yRec = y - 35;
  for (const l of lineasCliente) {
    escribir(l, M + 10, yRec, 8.5, normal, C.suave);
    yRec -= 11;
  }
  y -= altoCliente + 14;

  if (doc.rectifica) {
    escribir(`Rectifica la factura ${doc.rectifica.codigo}. Motivo:`, M, y, 9, negrita);
    y -= 12;
    for (const l of trocear(normal, doc.rectifica.motivo, 9, ancho)) { escribir(l, M, y, 9); y -= 12; }
    y -= 6;
  }

  // ---------------------------------------------------------- líneas
  const col = { desc: M, cant: M + 290, precio: M + 355, dto: M + 400, iva: M + 440, imp: A4[0] - M };
  const cabeceraTabla = () => {
    escribir('CONCEPTO', col.desc, y, 7.5, negrita, C.suave);
    derecha('CANT.', col.cant, y, 7.5, negrita, C.suave);
    derecha('PRECIO', col.precio, y, 7.5, negrita, C.suave);
    derecha('DTO.', col.dto, y, 7.5, negrita, C.suave);
    derecha('IVA', col.iva, y, 7.5, negrita, C.suave);
    derecha('IMPORTE', col.imp, y, 7.5, negrita, C.suave);
    y -= 6;
    pagina.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.6, color: C.linea });
    y -= 13;
  };
  const nuevaPaginaSiHaceFalta = (alto: number) => {
    if (y - alto > 150) return;
    pagina = pdf.addPage(A4);
    marcaAgua();
    y = A4[1] - M;
    escribir(`${doc.titulo} ${doc.numero} (continuación)`, M, y, 9, negrita, C.suave);
    y -= 22;
    cabeceraTabla();
  };
  cabeceraTabla();

  for (const l of doc.lineas) {
    if (l.tipo_linea === 'seccion') {
      nuevaPaginaSiHaceFalta(24);
      y -= 4;
      for (const t of trocear(negrita, l.descripcion, 10, ancho)) { escribir(t, col.desc, y, 10, negrita, C.marca); y -= 13; }
      continue;
    }
    if (l.tipo_linea === 'nota') {
      const trozos = trocear(normal, l.descripcion, 8.5, ancho);
      nuevaPaginaSiHaceFalta(trozos.length * 11);
      for (const t of trozos) { escribir(t, col.desc, y, 8.5, normal, C.suave); y -= 11; }
      y -= 3;
      continue;
    }
    const trozos = trocear(normal, l.descripcion, 9, 250);
    nuevaPaginaSiHaceFalta(trozos.length * 12 + 6);
    derecha(fmtCantidad(l.cantidad), col.cant, y, 9);
    derecha(importe(l.precio_unitario), col.precio, y, 9);
    derecha(Number(l.descuento_pct) ? porcentaje(l.descuento_pct) : '-', col.dto, y, 9);
    derecha(porcentaje(l.porcentaje_impuesto), col.iva, y, 9);
    derecha(importe(l.base), col.imp, y, 9, negrita);
    for (const t of trozos) { escribir(t, col.desc, y, 9); y -= 12; }
    y -= 4;
  }

  // ---------------------------------------------------------- totales
  nuevaPaginaSiHaceFalta(90);
  y -= 2;
  pagina.drawLine({ start: { x: M + 260, y }, end: { x: A4[0] - M, y }, thickness: 0.6, color: C.linea });
  y -= 14;
  const desglose = desgloseImpuestos(doc.lineas);
  const base = desglose.reduce((s, d) => s + d.base, 0);
  const cuota = desglose.reduce((s, d) => s + d.cuota, 0);
  const fila = (etiqueta: string, valor: string, fuerte = false) => {
    escribir(etiqueta, M + 260, y, fuerte ? 11 : 9, fuerte ? negrita : normal, fuerte ? C.marca : C.suave);
    derecha(valor, A4[0] - M, y, fuerte ? 12 : 9, fuerte ? negrita : normal, fuerte ? C.marca : C.texto);
    y -= fuerte ? 18 : 13;
  };
  fila('Base imponible', importe(base));
  for (const d of desglose) fila(`IVA ${porcentaje(d.porcentaje)} sobre ${importe(d.base)}`, importe(d.cuota));
  fila('TOTAL', importe(base + cuota), true);

  // Causas de exención (obligatorias si alguna línea va exenta)
  for (const causa of [...new Set(doc.lineas.map((l) => (l as LineaDocumento & { causa_exencion?: string | null }).causa_exencion).filter(Boolean))]) {
    for (const t of trocear(normal, `Exento: ${causa}`, 8, ancho)) { escribir(t, M, y, 8, normal, C.suave); y -= 10; }
  }

  // ---------------------------------------------------------- textos
  for (const [titulo, texto] of [['Condiciones', doc.condiciones], ['Notas', doc.notas]] as const) {
    if (!texto) continue;
    const trozos = trocear(normal, texto, 8.5, ancho);
    nuevaPaginaSiHaceFalta(trozos.length * 11 + 20);
    y -= 6;
    escribir(titulo, M, y, 9, negrita);
    y -= 12;
    for (const t of trozos) { escribir(t, M, y, 8.5, normal, C.suave); y -= 11; }
  }

  // ---------------------------------------------------------- QR y pie (en la última página)
  if (doc.qr) {
    const matriz = matrizQr(doc.qr.texto);
    const lado = 78;
    const celda = lado / matriz.length;
    const x0 = M;
    const y0 = 62;
    matriz.forEach((filaQr, j) => filaQr.forEach((osc, i) => {
      if (osc) pagina.drawRectangle({ x: x0 + i * celda, y: y0 + lado - (j + 1) * celda, width: celda, height: celda, color: C.texto });
    }));
    let yl = y0 + lado - 8;
    for (const l of doc.qr.leyenda) {
      for (const t of trocear(normal, l, 7.5, ancho - lado - 14)) { escribir(t, x0 + lado + 12, yl, 7.5, normal, C.suave); yl -= 10; }
    }
  }
  if (doc.pie) {
    for (const [i, t] of trocear(normal, doc.pie, 7, ancho).entries()) escribir(t, M, 40 - i * 9, 7, normal, C.suave);
  }

  return pdf.save();
}
