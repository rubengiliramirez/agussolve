import type { FacturaRecibida, MovimientoBanco, Suscripcion } from '@/types/facturacion';
import type { Periodicidad } from '@/types/ventas';

/**
 * Cálculos de Cobros, Banco, Suscripciones y Gastos (fase 5).
 * Funciones puras: no tocan la base de datos, así se prueban solas.
 */

// ---------------------------------------------------------------------------
// Extracto del banco (CSV)
// ---------------------------------------------------------------------------

export interface FilaExtracto {
  fecha: string;       // AAAA-MM-DD
  concepto: string;
  importe: number;
  referencia: string | null;
}

export interface LecturaExtracto {
  filas: FilaExtracto[];
  /** Líneas que no se han podido leer, con el motivo (n.º de línea del archivo). */
  errores: Array<{ linea: number; motivo: string }>;
}

/** «1.234,56», «-1234.56», «1 234,56 €» → número. */
export function leerImporte(valor: string): number | null {
  let v = valor.replace(/[€\s]/g, '').replace(/^\+/, '');
  if (!v) return null;
  const negativo = /^-|^\(.*\)$/.test(v);
  v = v.replace(/^-|[()]/g, '');
  const coma = v.lastIndexOf(',');
  const punto = v.lastIndexOf('.');
  if (coma > punto) v = v.replace(/\./g, '').replace(',', '.');      // 1.234,56
  else if (punto > coma && coma !== -1) v = v.replace(/,/g, '');     // 1,234.56
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round((negativo ? -n : n) * 100) / 100;
}

/** «14/10/2026», «14-10-2026» o «2026-10-14» → «2026-10-14». */
export function leerFecha(valor: string): string | null {
  const v = valor.trim();
  let a: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
  const es = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(v);
  if (iso) [a, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (es) [d, m, a] = [Number(es[1]), Number(es[2]), Number(es[3].length === 2 ? `20${es[3]}` : es[3])];
  else return null;
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Separa una línea CSV respetando las comillas. */
function partir(linea: string, separador: string): string[] {
  const celdas: string[] = [];
  let actual = '';
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      if (comillas && linea[i + 1] === '"') { actual += '"'; i++; } else comillas = !comillas;
    } else if (c === separador && !comillas) {
      celdas.push(actual.trim());
      actual = '';
    } else actual += c;
  }
  celdas.push(actual.trim());
  return celdas;
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Lee el extracto exportado del banco. Columnas por nombre (en cualquier
 * orden): fecha, concepto, importe y, si la hay, referencia. Separador «;»
 * o «,». Lo que no se entiende se devuelve como error con su número de línea.
 */
export function leerExtracto(contenido: string): LecturaExtracto {
  const lineas = contenido.replace(/^\uFEFF/, '').split(/\r?\n/);
  const primera = lineas.findIndex((l) => l.trim() !== '');
  if (primera === -1) return { filas: [], errores: [{ linea: 1, motivo: 'El archivo está vacío.' }] };

  const separador = (lineas[primera].match(/;/g)?.length ?? 0) >= (lineas[primera].match(/,/g)?.length ?? 0) ? ';' : ',';
  const cabecera = partir(lineas[primera], separador).map(sinAcentos);
  const col = (...nombres: string[]) => cabecera.findIndex((c) => nombres.some((n) => c.includes(n)));
  const iFecha = col('fecha');
  const iConcepto = col('concepto', 'descripcion');
  const iImporte = col('importe', 'cantidad');
  const iReferencia = col('referencia', 'ref');

  if (iFecha === -1 || iConcepto === -1 || iImporte === -1) {
    return { filas: [], errores: [{ linea: primera + 1, motivo: 'La primera línea tiene que ser la cabecera: fecha; concepto; importe; referencia.' }] };
  }

  const filas: FilaExtracto[] = [];
  const errores: LecturaExtracto['errores'] = [];
  for (let i = primera + 1; i < lineas.length; i++) {
    if (lineas[i].trim() === '') continue;
    const celdas = partir(lineas[i], separador);
    const fecha = leerFecha(celdas[iFecha] ?? '');
    const importe = leerImporte(celdas[iImporte] ?? '');
    const concepto = (celdas[iConcepto] ?? '').slice(0, 500);
    if (!fecha) { errores.push({ linea: i + 1, motivo: `fecha no válida («${celdas[iFecha] ?? ''}»)` }); continue; }
    if (importe === null || importe === 0) { errores.push({ linea: i + 1, motivo: `importe no válido («${celdas[iImporte] ?? ''}»)` }); continue; }
    if (!concepto) { errores.push({ linea: i + 1, motivo: 'sin concepto' }); continue; }
    const referencia = iReferencia === -1 ? null : (celdas[iReferencia] || null)?.slice(0, 200) ?? null;
    filas.push({ fecha, concepto, importe, referencia });
  }
  return { filas, errores };
}

/**
 * Texto con el que se calcula la huella de cada fila. Si el mismo archivo se
 * importa dos veces, salen las mismas huellas y la base de datos no duplica
 * nada. Dos filas idénticas en el mismo extracto se distinguen por su orden.
 */
export function claveFila(fila: FilaExtracto, repeticion: number): string {
  return [fila.fecha, fila.importe.toFixed(2), fila.concepto.trim().toUpperCase(), fila.referencia ?? '', repeticion].join('|');
}

// ---------------------------------------------------------------------------
// Recobro (recordatorios de facturas vencidas)
// ---------------------------------------------------------------------------

/** Nivel que toca según los días de retraso: 1 amable, 2 firme, 3 último aviso. */
export function nivelRecordatorio(diasVencida: number): 1 | 2 | 3 | null {
  if (diasVencida >= 30) return 3;
  if (diasVencida >= 15) return 2;
  if (diasVencida >= 1) return 1;
  return null;
}

export const NIVELES_RECORDATORIO: Record<1 | 2 | 3, { titulo: string; desde: string }> = {
  1: { titulo: 'Recordatorio amable', desde: 'desde el día 1' },
  2: { titulo: 'Segundo aviso', desde: 'desde el día 15' },
  3: { titulo: 'Último aviso', desde: 'desde el día 30' },
};

export function textoRecordatorio(datos: {
  nivel: 1 | 2 | 3;
  codigo: string;
  saludo: string;              // «Pilar» o el nombre de la empresa
  pendiente: string;           // ya formateado: «968,00 €»
  vencimiento: string;         // «18/10/2026»
  dias: number;
  emisor: string;
  iban: string | null;
}): { asunto: string; cuerpo: string } {
  const pago = datos.iban
    ? `Puedes hacer la transferencia a ${datos.iban} indicando «${datos.codigo}».`
    : `Si necesitas los datos para pagarla, responde a este correo.`;
  if (datos.nivel === 1) {
    return {
      asunto: `Recordatorio: factura ${datos.codigo} pendiente`,
      cuerpo: `Hola, ${datos.saludo}:\n\nTe recordamos que la factura ${datos.codigo}, de ${datos.pendiente}, venció el ${datos.vencimiento}. Seguramente se ha pasado; si ya la has pagado, ignora este mensaje.\n\n${pago}\n\nGracias,\n${datos.emisor}`,
    };
  }
  if (datos.nivel === 2) {
    return {
      asunto: `Segundo aviso: factura ${datos.codigo} vencida hace ${datos.dias} días`,
      cuerpo: `Hola, ${datos.saludo}:\n\nLa factura ${datos.codigo}, de ${datos.pendiente}, sigue pendiente desde el ${datos.vencimiento} (${datos.dias} días). ¿Nos puedes confirmar cuándo se pagará? Si hay algún problema con la factura, dínoslo y lo revisamos.\n\n${pago}\n\nUn saludo,\n${datos.emisor}`,
    };
  }
  return {
    asunto: `Último aviso: factura ${datos.codigo} pendiente de pago`,
    cuerpo: `Hola, ${datos.saludo}:\n\nLa factura ${datos.codigo}, de ${datos.pendiente}, lleva ${datos.dias} días vencida (desde el ${datos.vencimiento}) y no nos consta el pago pese a los avisos anteriores. Te pedimos que la abones en los próximos 7 días o que nos llames para buscar una solución.\n\n${pago}\n\nUn saludo,\n${datos.emisor}`,
  };
}

/** Enlace que abre el programa de correo con el recordatorio escrito (el CRM no envía). */
export function enlaceCorreo(para: string | null, asunto: string, cuerpo: string): string {
  return `mailto:${para ?? ''}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}

// ---------------------------------------------------------------------------
// Suscripciones
// ---------------------------------------------------------------------------

const MESES: Record<Periodicidad, number> = { mensual: 1, trimestral: 3, anual: 12 };

/** Lo que aporta al mes (sin IVA): para el ingreso recurrente. */
export function cuotaMensual(s: Pick<Suscripcion, 'precio' | 'cantidad' | 'periodicidad'>): number {
  return Math.round((Number(s.precio) * Number(s.cantidad) / MESES[s.periodicidad]) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Gastos y banco
// ---------------------------------------------------------------------------

export type EstadoGasto = 'revisar' | 'pendiente' | 'vencido' | 'pagado';

export function estadoGasto(g: Pick<FacturaRecibida, 'estado' | 'fecha_vencimiento'>, hoy: string): EstadoGasto {
  if (g.estado === 'pagada') return 'pagado';
  if (g.estado === 'pendiente_revision') return 'revisar';
  if (g.fecha_vencimiento && g.fecha_vencimiento < hoy) return 'vencido';
  return 'pendiente';
}

export const ESTADO_GASTO: Record<EstadoGasto, { titulo: string; tono: string; simbolo: string }> = {
  revisar:   { titulo: 'Por revisar', simbolo: '?', tono: 'bg-surface-container text-on-surface-variant' },
  pendiente: { titulo: 'Por pagar', simbolo: '○',   tono: 'bg-primary-fixed text-on-primary-fixed' },
  vencido:   { titulo: 'Vencida', simbolo: '!',     tono: 'bg-error-container text-on-error-container' },
  pagado:    { titulo: 'Pagada', simbolo: '✓',      tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
};

export const ESTADO_MOVIMIENTO: Record<MovimientoBanco['estado'], { titulo: string; tono: string; simbolo: string }> = {
  pendiente:  { titulo: 'Por conciliar', simbolo: '○', tono: 'bg-primary-fixed text-on-primary-fixed' },
  conciliado: { titulo: 'Conciliado', simbolo: '✓',    tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  ignorado:   { titulo: 'Ignorado', simbolo: '–',      tono: 'bg-surface-container-highest text-on-surface-variant' },
};

export const ESTADO_SUSCRIPCION: Record<Suscripcion['estado'], { titulo: string; tono: string; simbolo: string }> = {
  activa:    { titulo: 'Activa', simbolo: '●',    tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  pausada:   { titulo: 'Pausada', simbolo: '‖',   tono: 'bg-surface-container text-on-surface-variant' },
  cancelada: { titulo: 'Cancelada', simbolo: '–', tono: 'bg-surface-container-highest text-on-surface-variant' },
};

/** Texto fijo de lo simulado (sin alarmar). */
export const AVISO_BANCO =
  'El CRM no se conecta al banco: el extracto se importa a mano desde un archivo CSV que descargas de tu banca online.';
export const AVISO_CORREO =
  'El CRM no envía correos: «Preparar correo» abre tu programa de correo con el texto escrito, y después lo marcas como enviado.';
