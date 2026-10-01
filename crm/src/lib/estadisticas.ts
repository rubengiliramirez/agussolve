/**
 * Cálculos para los gráficos del panel de resumen.
 *
 * Todo se agrupa en hora de Madrid: un lead que entra el lunes a las 00:30
 * cuenta para esa semana, no para la anterior (que es lo que pasaría en UTC).
 */
import { isoAHoraMadrid, hoyMadrid } from '@/lib/formato';

const DIA = 86400000;
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** "2026-10-01" → milisegundos UTC de ese día (para restar fechas sin zonas). */
const diaUtc = (fecha: string) => Date.UTC(+fecha.slice(0, 4), +fecha.slice(5, 7) - 1, +fecha.slice(8, 10));
const aFecha = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const etiquetaDia = (fecha: string) => `${+fecha.slice(8, 10)} ${MESES_CORTOS[+fecha.slice(5, 7) - 1]}`;

/** Lunes de las últimas `n` semanas (la actual incluida), de la más antigua a la más reciente. */
export function semanasRecientes(n: number): string[] {
  const hoy = diaUtc(hoyMadrid());
  const diaSemana = (new Date(hoy).getUTCDay() + 6) % 7; // 0 = lunes
  const lunesActual = hoy - diaSemana * DIA;
  return Array.from({ length: n }, (_, i) => aFecha(lunesActual - (n - 1 - i) * 7 * DIA));
}

/** Primer día de los últimos `n` meses (el actual incluido), del más antiguo al más reciente. */
export function mesesRecientes(n: number): string[] {
  const hoy = hoyMadrid();
  const anio = +hoy.slice(0, 4);
  const mes = +hoy.slice(5, 7) - 1;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(anio, mes - (n - 1 - i), 1));
    return aFecha(d.getTime());
  });
}

export interface LeadsSemana {
  inicio: string;
  etiqueta: string;
  titulo: string;
  web: number;
  crm: number;
}

/** Cuenta los leads de cada semana, separando los de la web de los del CRM. */
export function leadsPorSemana(
  leads: Array<{ fecha_creacion: string; origen?: string | null }>,
  semanas: string[],
): LeadsSemana[] {
  const primera = diaUtc(semanas[0]);
  const filas = semanas.map((inicio) => {
    const fin = aFecha(diaUtc(inicio) + 6 * DIA);
    return {
      inicio,
      etiqueta: etiquetaDia(inicio),
      titulo: `Semana del ${etiquetaDia(inicio)} al ${etiquetaDia(fin)}`,
      web: 0,
      crm: 0,
    };
  });

  for (const lead of leads) {
    const dia = diaUtc(isoAHoraMadrid(lead.fecha_creacion).slice(0, 10));
    const indice = Math.floor((dia - primera) / (7 * DIA));
    if (indice < 0 || indice >= filas.length) continue;
    if (lead.origen === 'web') filas[indice].web += 1;
    else filas[indice].crm += 1;
  }
  return filas;
}

export interface ImporteMes {
  inicio: string;
  etiqueta: string;
  titulo: string;
  importe: number;
  negocios: number;
}

/** Suma lo ganado por mes de cierre (no por mes de creación del lead). */
export function ingresosPorMes(
  ganadas: Array<{ fecha_cierre_real: string | null; valor_estimado: number }>,
  meses: string[],
): ImporteMes[] {
  const filas = meses.map((inicio) => {
    const nombre = MESES_CORTOS[+inicio.slice(5, 7) - 1];
    return {
      inicio,
      etiqueta: nombre,
      titulo: `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${inicio.slice(0, 4)}`,
      importe: 0,
      negocios: 0,
    };
  });

  for (const g of ganadas) {
    if (!g.fecha_cierre_real) continue;
    const clave = `${g.fecha_cierre_real.slice(0, 7)}-01`;
    const fila = filas.find((f) => f.inicio === clave);
    if (!fila) continue;
    fila.importe += Number(g.valor_estimado ?? 0);
    fila.negocios += 1;
  }
  return filas;
}
