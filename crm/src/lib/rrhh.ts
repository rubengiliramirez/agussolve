import { redirect } from 'next/navigation';
import { cache } from 'react';

import { semanasRecientes } from '@/lib/estadisticas';
import { horaMadridAISO, hoyMadrid } from '@/lib/formato';
import { esAdmin, sesionActual } from '@/lib/sesion';
import { BUCKET_RRHH, type Empleado, type Fichaje, type Vacaciones } from '@/types/rrhh';

type Cliente = Awaited<ReturnType<typeof sesionActual>>['supabase'];

/**
 * Sesión + la ficha de empleado de quien ha entrado (si su cuenta está
 * vinculada a una) + si es admin. Cacheada por petición, como sesionActual.
 */
export const sesionRrhh = cache(async () => {
  const sesion = await sesionActual();
  let miEmpleado: Empleado | null = null;

  if (sesion.user) {
    const { data } = await sesion.supabase
      .from('empleados')
      .select('*')
      .eq('perfil_id', sesion.user.id)
      .maybeSingle();
    miEmpleado = (data ?? null) as Empleado | null;
  }

  return { ...sesion, admin: esAdmin(sesion.perfil), miEmpleado };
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

/** Una jornada abierta más de 12 h se da por olvidada al contar horas. */
const MAXIMO_ABIERTA = 12 * 3600000;

/**
 * Minutos trabajados a partir de una lista de fichajes en orden cronológico.
 * Empareja cada entrada con la salida siguiente. Si la última entrada sigue
 * abierta, cuenta hasta ahora (con un tope de 12 h por si se olvidó fichar).
 */
export function minutosTrabajados(fichajes: Fichaje[], hasta = Date.now()): number {
  let total = 0;
  let entrada: number | null = null;

  for (const f of [...fichajes].sort((a, b) => a.momento.localeCompare(b.momento))) {
    const t = new Date(f.momento).getTime();
    if (f.tipo === 'entrada') {
      entrada = t;
    } else if (entrada !== null) {
      total += t - entrada;
      entrada = null;
    }
  }
  if (entrada !== null) total += Math.min(hasta - entrada, MAXIMO_ABIERTA);
  return Math.max(0, Math.round(total / 60000));
}

export function horasYMinutos(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

/** ¿Está trabajando ahora? Lo dice el último fichaje de hoy. */
export function estadoJornada(fichajesDeHoy: Fichaje[]): { dentro: boolean; desde: string | null } {
  const ultimo = [...fichajesDeHoy].sort((a, b) => b.momento.localeCompare(a.momento))[0];
  return ultimo?.tipo === 'entrada' ? { dentro: true, desde: ultimo.momento } : { dentro: false, desde: null };
}

/** Días de vacaciones aprobados este año y los que le quedan. */
export function saldoVacaciones(empleado: Empleado, solicitudes: Vacaciones[]) {
  const anio = hoyMadrid().slice(0, 4);
  const usados = solicitudes
    .filter((v) => v.estado === 'aprobada' && v.fecha_inicio.startsWith(anio))
    .reduce((s, v) => s + v.dias, 0);
  const pedidos = solicitudes
    .filter((v) => v.estado === 'pendiente' && v.fecha_inicio.startsWith(anio))
    .reduce((s, v) => s + v.dias, 0);
  return { usados, pedidos, disponibles: Math.max(0, empleado.dias_vacaciones - usados) };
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
