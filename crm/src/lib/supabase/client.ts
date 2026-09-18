'use client';

import { createBrowserClient } from '@supabase/ssr';

import type { Database } from '@/types/database';

/**
 * Cliente de Supabase para el NAVEGADOR.
 * Se usa solo para el login y para la suscripción Realtime del tablero.
 * Toda la escritura de datos pasa por Server Actions.
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
