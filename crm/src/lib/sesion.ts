import { cache } from 'react';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Perfil, RolUsuario } from '@/types/database';

export interface Resultado {
  ok: boolean;
  error?: string;
  mensaje?: string;
  /** Usuario y contraseña temporal de una cuenta recién creada: se enseñan una sola vez. */
  credenciales?: { correo: string; contrasena: string };
  /** Aviso que no impide el resultado (p. ej. ficha creada pero sin cuenta). */
  aviso?: string;
  /** A dónde ir después (p. ej. la ficha nueva). */
  href?: string;
  /** Texto del botón que lleva a `href` (por defecto «Ir a la ficha»). */
  textoHref?: string;
}

export const OK: Resultado = { ok: true };

export function fallo(error: string): Resultado {
  return { ok: false, error };
}

/**
 * Cliente de Supabase del servidor para esta petición (sin ir a la red).
 *
 * Va en `cache()` de React: dentro de una misma petición todos usan la misma
 * instancia, así que si hubiera que refrescar el token se hace una sola vez.
 * Las consultas no necesitan esperar a getUser(): RLS decide con el token de
 * la cookie (el middleware ya lo ha validado y refrescado).
 */
export const clienteSupabase = cache(createSupabaseServerClient);

/** Usuario validado con Supabase Auth (una sola llamada por petición). */
const usuarioActual = cache(async () => {
  const supabase = await clienteSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
});

/**
 * Cliente de Supabase + perfil de quien ha iniciado sesión.
 *
 * Va envuelto en `cache()` de React: dentro de una misma petición, la primera
 * llamada hace el trabajo y las siguientes devuelven el mismo resultado sin
 * volver a la red.
 *
 * Importa porque el layout y la página se ejecutan en la misma petición y
 * ambos necesitan la sesión. Sin esto eran cuatro viajes a Supabase
 * (getUser + perfiles, dos veces) antes de empezar a cargar datos; con esto
 * son dos. La caché dura solo esa petición, así que no hay riesgo de servir
 * la sesión de un usuario a otro.
 */
export const sesionActual = cache(async () => {
  const { supabase, user } = await usuarioActual();

  if (!user) return { supabase, user: null, perfil: null as Perfil | null };

  const { data: perfil } = await supabase
    .from('perfiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return { supabase, user, perfil: (perfil ?? null) as Perfil | null };
});

/**
 * Para sesionRrhh: el usuario validado, sin esperar a su perfil (así la ficha
 * de empleado y el perfil se piden a la vez).
 */
export { usuarioActual };

/**
 * Devuelve las filas de una consulta o lanza si Supabase respondió con error.
 *
 * Antes, un fallo de red o de permisos se veía como "no hay datos" y nadie
 * se enteraba. Al lanzar, lo recoge `(panel)/error.tsx` y muestra un aviso
 * con botón de reintentar.
 */
export function comprobar(
  respuesta: { data: unknown; error: { message: string } | null },
  que: string,
): unknown[] {
  if (respuesta.error) {
    console.error(`[CRM] Error al cargar ${que}:`, respuesta.error.message);
    throw new Error(`No se pudo cargar ${que}.`);
  }
  return (respuesta.data ?? []) as unknown[];
}

/** Administrador con la cuenta activa. RLS lo vuelve a comprobar en Postgres. */
export function esAdmin(perfil: Perfil | null): boolean {
  return Boolean(perfil?.activo && perfil.rol === 'admin');
}

export const SOLO_ADMIN = 'Solo un administrador puede cambiar la configuración.';

/** ¿Tiene alguno de estos roles (y la cuenta activa)? RLS lo vuelve a comprobar. */
export function tieneRol(perfil: Perfil | null, ...roles: RolUsuario[]): boolean {
  return Boolean(perfil?.activo && roles.includes(perfil.rol));
}

/** Gestiona RRHH: administrador o rol RRHH. */
export function esGestorRrhh(perfil: Perfil | null): boolean {
  return tieneRol(perfil, 'admin', 'rrhh');
}

export const SOLO_RRHH = 'Solo un administrador o alguien de RRHH puede hacer esto.';

/** Campo de formulario como string limpio, o null si viene vacío. */
export function texto(formData: FormData, clave: string): string | null {
  const valor = formData.get(clave);
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return limpio === '' ? null : limpio;
}

export function numero(formData: FormData, clave: string, porDefecto = 0): number {
  const valor = Number(formData.get(clave));
  return Number.isFinite(valor) ? valor : porDefecto;
}
