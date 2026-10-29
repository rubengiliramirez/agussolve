/** Utilidades de presentación compartidas por todo el CRM. */

/**
 * Zona horaria del negocio.
 *
 * Las funciones de Vercel corren en UTC. Sin fijar la zona, una tarea a las
 * 9:00 se mostraba a las 7:00 (o las 8:00 en invierno) y "hoy" terminaba a
 * las 2 de la madrugada. Todo lo que muestra o interpreta fechas pasa por
 * aquí con Europe/Madrid.
 */
export const ZONA = 'Europe/Madrid';

const EUR = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  // En español, por defecto 9500 no lleva punto (solo a partir de 10.000).
  // En un CRM las cifras se comparan en columna: siempre con separador.
  useGrouping: 'always',
} as Intl.NumberFormatOptions);

export function euros(valor: number | null | undefined): string {
  return EUR.format(Number(valor ?? 0));
}

const EUR_EXACTO = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always',
} as Intl.NumberFormatOptions);

/**
 * Importe con céntimos: «1.850,00 €». Es el que usan presupuestos, facturas
 * y cobros (euros() redondea a euros enteros y vale para paneles y gráficos).
 */
export function importe(valor: number | string | null | undefined): string {
  return EUR_EXACTO.format(Number(valor ?? 0));
}

/** Fecha y hora en números: «14/10/2026, 09:05». */
export function fechaYHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return `${fecha(iso)}, ${hora(iso)}`;
}

/** Fecha en números, como en un documento: «14/10/2026». */
export function fecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  const valor = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: ZONA,
  }).format(valor);
}

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '—';
  // Una fecha sin hora ("2026-10-01") se interpreta como mediodía para que
  // ninguna zona horaria la mueva al día anterior.
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: ZONA,
  }).format(fecha);
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: ZONA,
  }).format(new Date(iso));
}

/** Solo la hora, en Madrid: "09:05". */
export function hora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: ZONA }).format(new Date(iso));
}

/** Partes de una fecha tal y como se ven en Madrid. */
function partesMadrid(fecha: Date) {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(fecha);
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value);
  return { anio: v('year'), mes: v('month'), dia: v('day'), hora: v('hour'), minuto: v('minute'), segundo: v('second') };
}

/** Diferencia en ms entre la hora de Madrid y UTC en ese instante (+1h o +2h). */
function desfaseMadrid(fecha: Date): number {
  const p = partesMadrid(fecha);
  const comoUtc = Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  return comoUtc - Math.floor(fecha.getTime() / 1000) * 1000;
}

/**
 * Convierte lo que devuelve un <input type="datetime-local"> ("2026-10-01T09:00",
 * hora de Madrid) al instante UTC correcto en ISO.
 */
export function horaMadridAISO(valor: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(valor);
  if (!m) return null;
  const [, a, me, d, h, mi] = m.map(Number);
  const comoUtc = Date.UTC(a, me - 1, d, h, mi);
  // Se corrige dos veces por si el cambio de hora cae justo en medio.
  let instante = comoUtc - desfaseMadrid(new Date(comoUtc));
  instante = comoUtc - desfaseMadrid(new Date(instante));
  return new Date(instante).toISOString();
}

/** Lo contrario: un instante ISO al formato que espera datetime-local, en hora de Madrid. */
export function isoAHoraMadrid(iso: string | Date): string {
  const p = partesMadrid(typeof iso === 'string' ? new Date(iso) : iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${p.anio}-${pad(p.mes)}-${pad(p.dia)}T${pad(p.hora)}:${pad(p.minuto)}`;
}

/** Fecha de hoy en Madrid como "AAAA-MM-DD" (para columnas `date`). */
export function hoyMadrid(): string {
  return isoAHoraMadrid(new Date()).slice(0, 10);
}

/** Último instante del día de hoy en Madrid, en ISO (23:59:59.999). */
export function finDeHoyMadrid(): string {
  const manana = new Date(Date.now() + 86400000);
  const inicioManana = horaMadridAISO(`${isoAHoraMadrid(manana).slice(0, 10)}T00:00`)!;
  return new Date(new Date(inicioManana).getTime() - 1).toISOString();
}

/** Mañana a las 9:00 (Madrid), en formato datetime-local. */
export function mananaALasNueveMadrid(): string {
  return `${isoAHoraMadrid(new Date(Date.now() + 86400000)).slice(0, 10)}T09:00`;
}

/** "hace 3 días", "en 2 horas". Útil en la agenda y en el historial. */
export function tiempoRelativo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const rtf = new Intl.RelativeTimeFormat('es-ES', { numeric: 'auto' });
  const diffMs = new Date(iso).getTime() - Date.now();
  const unidades: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31536000000], ['month', 2592000000], ['day', 86400000],
    ['hour', 3600000], ['minute', 60000],
  ];
  for (const [unidad, ms] of unidades) {
    if (Math.abs(diffMs) >= ms || unidad === 'minute') {
      return rtf.format(Math.round(diffMs / ms), unidad);
    }
  }
  return 'ahora';
}

export function iniciales(nombre: string | null | undefined): string {
  if (!nombre) return '??';
  return nombre.trim().split(/\s+/).slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '').join('') || '??';
}

/** Una tarea pendiente cuya fecha ya pasó. */
export function estaVencida(fechaVencimiento: string, estado: string): boolean {
  return estado === 'pendiente' && new Date(fechaVencimiento).getTime() < Date.now();
}

/**
 * Sustituye {{variables}} en las plantillas de mensaje.
 * Una variable sin valor se deja vacía en vez de imprimir "undefined".
 */
export function renderizarPlantilla(
  texto: string,
  variables: Record<string, string | number | null | undefined>,
): string {
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, clave: string) => {
    const valor = variables[clave];
    return valor === null || valor === undefined ? '' : String(valor);
  });
}

/** Enlace wa.me con el mensaje ya redactado. No necesita API de WhatsApp. */
export function enlaceWhatsApp(telefono: string | null | undefined, mensaje: string): string | null {
  if (!telefono) return null;
  const limpio = telefono.replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (limpio.length < 9) return null;
  const conPrefijo = limpio.length === 9 ? `34${limpio}` : limpio;
  return `https://wa.me/${conPrefijo}?text=${encodeURIComponent(mensaje)}`;
}

/** «1 factura», «3 facturas» (ficha 18: textos bien escritos también con números). */
export function plural(n: number, singular: string, enPlural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : enPlural}`;
}
