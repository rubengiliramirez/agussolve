import { redirect } from 'next/navigation';
import { cache } from 'react';

import { semanasRecientes } from '@/lib/estadisticas';
import { horaMadridAISO, hoyMadrid } from '@/lib/formato';
import { esGestorRrhh, sesionActual, usuarioActual } from '@/lib/sesion';
import { BUCKET_RRHH, type Empleado, type Fichaje, type Vacaciones } from '@/types/rrhh';

type Cliente = Awaited<ReturnType<typeof sesionActual>>['supabase'];

/**
 * Sesión + la ficha de empleado de quien ha entrado (si su cuenta está
 * vinculada a una) + si gestiona RRHH. Cacheada por petición, como sesionActual.
 *
 * `admin` significa «gestiona RRHH»: rol admin o rol rrhh (migración 014).
 */
export const sesionRrhh = cache(async () => {
  // La ficha de empleado y el perfil solo dependen del usuario: se piden a la vez
  const { supabase, user } = await usuarioActual();
  const [sesion, empleadoRes] = await Promise.all([
    sesionActual(),
    user
      ? supabase.from('empleados').select('*').eq('perfil_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const miEmpleado = (empleadoRes.data ?? null) as Empleado | null;

  return { ...sesion, admin: esGestorRrhh(sesion.perfil), miEmpleado };
});

/**
 * Enlaces temporales (1 hora) para archivos del bucket privado. Nadie puede
 * abrir una nómina con un enlace guardado de ayer.
 */
export async function enlacesFirmados(
  supabase: Cliente,
  rutas: Array<string | null | undefined>,
  segundos = 3600,
): Promise<Map<string, string>> {
  const unicas = [...new Set(rutas.filter((r): r is string => Boolean(r)))];
  const mapa = new Map<string, string>();
  if (unicas.length === 0) return mapa;

  const { data } = await supabase.storage.from(BUCKET_RRHH).createSignedUrls(unicas, segundos);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) mapa.set(item.path, item.signedUrl);
  }
  return mapa;
}

/** Inicio de la semana actual (lunes 00:00, hora de Madrid) en ISO. */
export function inicioSemanaISO(): string {
  return horaMadridAISO(`${semanasRecientes(1)[0]}T00:00`)!;
}

/** Inicio del día de hoy (00:00, hora de Madrid) en ISO. */
export function inicioHoyISO(): string {
  return horaMadridAISO(`${hoyMadrid()}T00:00`)!;
}

/**
 * Una jornada abierta más de 16 h es un olvido de fichar la salida.
 * Es la misma regla que aplica la función fichar() de la base de datos.
 */
export const HORAS_OLVIDO = 16;
const MS_OLVIDO = HORAS_OLVIDO * 3600000;

/**
 * Filtro para traer las jornadas que tocan un periodo: las que empiezan o
 * terminan después de `desde` y las que siguen abiertas.
 */
export function filtroJornadas(desde: string): string {
  return `entrada.gte."${desde}",salida.gte."${desde}",salida.is.null`;
}

/**
 * Minutos trabajados en esas jornadas, contando solo a partir de `desde`.
 * Una jornada abierta cuenta hasta ahora. Si es un olvido (más de 16 h
 * abierta) no cuenta nada hasta que RRHH la corrija: no inventamos horas.
 */
export function minutosTrabajados(jornadas: Fichaje[], desde?: string, hasta = Date.now()): number {
  const inicio = desde ? new Date(desde).getTime() : 0;
  let total = 0;
  for (const j of jornadas) {
    const entrada = new Date(j.entrada).getTime();
    if (!j.salida && hasta - entrada > MS_OLVIDO) continue;
    const salida = j.salida ? new Date(j.salida).getTime() : hasta;
    const desdeCuenta = Math.max(entrada, inicio);
    if (salida > desdeCuenta) total += salida - desdeCuenta;
  }
  return Math.round(total / 60000);
}

export function horasYMinutos(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

/**
 * ¿Está trabajando ahora? Lo dice su jornada abierta.
 * Si esa jornada lleva abierta más de 16 h no está "dentro": es un olvido
 * (`olvido` trae la hora de esa entrada para avisar).
 */
export function estadoJornada(jornadas: Fichaje[]): { dentro: boolean; desde: string | null; olvido: string | null } {
  const abierta = jornadas.find((j) => !j.salida);
  if (!abierta) return { dentro: false, desde: null, olvido: null };
  if (Date.now() - new Date(abierta.entrada).getTime() > MS_OLVIDO) {
    return { dentro: false, desde: null, olvido: abierta.entrada };
  }
  return { dentro: true, desde: abierta.entrada, olvido: null };
}

/**
 * Días de vacaciones de este año: aprobados, pendientes y los que quedan.
 * Los pendientes ya se descuentan, igual que hace la base de datos al pedir.
 */
export function saldoVacaciones(empleado: Empleado, solicitudes: Vacaciones[]) {
  const anio = hoyMadrid().slice(0, 4);
  const usados = solicitudes
    .filter((v) => v.estado === 'aprobada' && v.fecha_inicio.startsWith(anio))
    .reduce((s, v) => s + v.dias, 0);
  const pedidos = solicitudes
    .filter((v) => v.estado === 'pendiente' && v.fecha_inicio.startsWith(anio))
    .reduce((s, v) => s + v.dias, 0);
  return { usados, pedidos, disponibles: Math.max(0, empleado.dias_vacaciones - usados - pedidos) };
}

/** Año y trimestre de hoy (hora de Madrid). */
export function trimestreActual(): { anio: number; trimestre: number } {
  const hoy = hoyMadrid();
  return { anio: Number(hoy.slice(0, 4)), trimestre: Math.floor((Number(hoy.slice(5, 7)) - 1) / 3) + 1 };
}

/** Los últimos `n` trimestres, del más antiguo al actual. */
export function trimestresRecientes(n: number): Array<{ anio: number; trimestre: number; etiqueta: string }> {
  const { anio, trimestre } = trimestreActual();
  const lista = [];
  for (let i = n - 1; i >= 0; i--) {
    const indice = anio * 4 + (trimestre - 1) - i;
    const a = Math.floor(indice / 4);
    const t = (indice % 4) + 1;
    lista.push({ anio: a, trimestre: t, etiqueta: `T${t} ${a}` });
  }
  return lista;
}

/** Hoy cae dentro de unas vacaciones aprobadas. */
export function estaDeVacaciones(solicitudes: Vacaciones[]): boolean {
  const hoy = hoyMadrid();
  return solicitudes.some((v) => v.estado === 'aprobada' && v.fecha_inicio <= hoy && v.fecha_fin >= hoy);
}

/** Las pantallas de gestión de RRHH son solo para admins; el resto va a "Mi espacio". */
export async function exigirAdminRrhh() {
  const sesion = await sesionRrhh();
  if (!sesion.admin) redirect('/rrhh');
  return sesion;
}
