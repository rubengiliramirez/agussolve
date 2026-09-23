import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Perfil } from '@/types/database';

export interface Resultado {
  ok: boolean;
  error?: string;
  mensaje?: string;
}

export const OK: Resultado = { ok: true };

export function fallo(error: string): Resultado {
  return { ok: false, error };
}

/**
 * Cliente de Supabase + perfil de quien ha iniciado sesión.
 *
 * Todas las Server Actions empiezan por aquí: sin sesión no se toca la base
 * de datos. Es la primera barrera; la segunda —la que de verdad manda— son
 * las policies de RLS.
 *
 * Este archivo NO lleva 'use server': es un módulo de servidor normal, no un
 * conjunto de Server Actions. Así puede exportar constantes y helpers
 * síncronos, cosa que un fichero 'use server' no permite.
 */
export async function sesionActual() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, perfil: null as Perfil | null };

  const { data: perfil } = await supabase
    .from('perfiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return { supabase, user, perfil: (perfil ?? null) as Perfil | null };
}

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
