/**
 * Cálculos de los informes (fase 6) y formato CSV de las exportaciones.
 * Funciones puras: reciben filas de las vistas y devuelven lo que pinta la
 * página. Se prueban solas, sin base de datos.
 */

export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Los 12 meses de un año con la suma de lo que caiga en cada uno («AAAA-MM» → valor). */
export function porMes(anio: number, filas: Array<{ mes: string; valor: number }>) {
  return MESES_CORTOS.map((corto, i) => {
    const clave = `${anio}-${String(i + 1).padStart(2, '0')}`;
    const valor = filas.filter((f) => f.mes === clave).reduce((s, f) => s + Number(f.valor), 0);
    return { clave, etiqueta: corto, titulo: `${MESES_LARGOS[i]} de ${anio}`, valor: redondear(valor) };
  });
}

/** Suma por una clave (comercial, cliente, categoría…), de mayor a menor. */
export function agrupar<T>(filas: T[], clave: (f: T) => string, valor: (f: T) => number) {
  const mapa = new Map<string, { nombre: string; valor: number; n: number }>();
  for (const f of filas) {
    const k = clave(f);
    const actual = mapa.get(k) ?? { nombre: k, valor: 0, n: 0 };
    actual.valor += Number(valor(f));
    actual.n += 1;
    mapa.set(k, actual);
  }
  return [...mapa.values()].map((x) => ({ ...x, valor: redondear(x.valor) })).sort((a, b) => b.valor - a.valor);
}

/** Porcentaje entero (0 si no hay base): «de 10 enviados, 4 aceptados» → 40. */
export function tasa(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

export const TRAMOS_DEUDA = [
  { clave: 'al_dia', titulo: 'Aún no vence' },
  { clave: '1_30', titulo: '1 a 30 días' },
  { clave: '31_60', titulo: '31 a 60 días' },
  { clave: '61_90', titulo: '61 a 90 días' },
  { clave: 'mas_90', titulo: 'Más de 90 días' },
] as const;
export type Tramo = (typeof TRAMOS_DEUDA)[number]['clave'];

/** IVA de un trimestre: repercutido por tipo, soportado y lo que saldría a ingresar (orientativo). */
export function resumenIva(filas: Array<{ tipo: string; trimestre: number; porcentaje: number | null; base: number; cuota: number; retencion: number }>, trimestre: number) {
  const delTrimestre = filas.filter((f) => f.trimestre === trimestre);
  const repercutido = delTrimestre.filter((f) => f.tipo === 'repercutido')
    .map((f) => ({ porcentaje: Number(f.porcentaje ?? 0), base: Number(f.base), cuota: Number(f.cuota) }))
    .sort((a, b) => b.porcentaje - a.porcentaje);
  const soportado = delTrimestre.find((f) => f.tipo === 'soportado');
  const totalRepercutido = redondear(repercutido.reduce((s, f) => s + f.cuota, 0));
  const totalSoportado = redondear(Number(soportado?.cuota ?? 0));
  return {
    repercutido,
    baseRepercutida: redondear(repercutido.reduce((s, f) => s + f.base, 0)),
    totalRepercutido,
    baseSoportada: redondear(Number(soportado?.base ?? 0)),
    totalSoportado,
    retenciones: redondear(Number(soportado?.retencion ?? 0)),
    resultado: redondear(totalRepercutido - totalSoportado),
  };
}

/** Marca de orden de bytes de UTF-8, en bytes (no como carácter, que algún paso del build podía quitar). */
export const BOM_UTF8 = new Uint8Array([0xef, 0xbb, 0xbf]);

/** Qué se puede exportar en /api/exportar (fase 6). */
export const TIPOS_EXPORTACION = {
  'facturas-emitidas': 'Facturas emitidas',
  'facturas-recibidas': 'Facturas de proveedores',
  cobros: 'Cobros',
  'movimientos-banco': 'Movimientos del banco',
  deuda: 'Deuda pendiente por antigüedad',
} as const;

// ---------------------------------------------------------------------------
// CSV para Excel (configuración española)
// ---------------------------------------------------------------------------

export type ValorCsv = string | number | null | undefined;
export interface ColumnaCsv<T> {
  titulo: string;
  valor: (fila: T) => ValorCsv;
  /** «importe»: con dos decimales y coma («1234,50»); «fecha»: dd/mm/aaaa. */
  tipo?: 'texto' | 'importe' | 'fecha';
}

function celda(v: ValorCsv, tipo: ColumnaCsv<unknown>['tipo']): string {
  if (v === null || v === undefined || v === '') return '';
  let texto: string;
  if (tipo === 'importe') texto = Number(v).toFixed(2).replace('.', ',');
  else if (tipo === 'fecha') {
    const [a, m, d] = String(v).slice(0, 10).split('-');
    texto = d && m && a ? `${d}/${m}/${a}` : String(v);
  } else texto = String(v);
  // Evita que Excel interprete una celda como fórmula (inyección CSV)
  if (tipo !== 'importe' && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * CSV con «;», coma decimal y fin de línea CRLF. Al descargarlo se le pone
 * delante la marca BOM de UTF-8 (BOM_UTF8): así Excel en español lo abre
 * con las columnas y los acentos bien.
 */
export function aCsv<T>(columnas: ColumnaCsv<T>[], filas: T[]): string {
  const cabecera = columnas.map((c) => celda(c.titulo, 'texto')).join(';');
  const cuerpo = filas.map((f) => columnas.map((c) => celda(c.valor(f), c.tipo as ColumnaCsv<unknown>['tipo'])).join(';'));
  return `${[cabecera, ...cuerpo].join('\r\n')}\r\n`;
}
