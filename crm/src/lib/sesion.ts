import { cache } from 'react';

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
});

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
