'use server';

import { revalidatePath } from 'next/cache';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { esEstadoValido, type EstadoOportunidad } from '@/types/database';

export interface ResultadoAccion {
  ok: boolean;
  error?: string;
}

/**
 * Mueve una oportunidad a otra fase del pipeline.
 *
 * Se ejecuta solo en el servidor: el navegador nunca habla directamente con
 * Postgres. Aun así validamos el estado en TypeScript y RLS vuelve a validar
 * en la base de datos — defensa en profundidad.
 */
export async function actualizarEstadoOportunidad(
  id: string,
  nuevoEstado: EstadoOportunidad,
): Promise<ResultadoAccion> {
  if (!id || !esEstadoValido(nuevoEstado)) {
    return { ok: false, error: 'Parámetros inválidos.' };
  }

  const supabase = createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: 'Sesión caducada. Vuelve a iniciar sesión.' };
  }

  const { error } = await supabase
    .from('oportunidades')
    .update({ estado: nuevoEstado })
    .eq('id', id);

  if (error) {
    console.error('[CRM] Error al actualizar estado:', error.message);
    return { ok: false, error: 'No se pudo guardar el cambio en la base de datos.' };
  }

  // Refresca el Server Component del dashboard con los datos nuevos.
  revalidatePath('/');
  return { ok: true };
}
