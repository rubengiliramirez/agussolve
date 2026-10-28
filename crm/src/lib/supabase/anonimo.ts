import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database';

/**
 * Cliente de Supabase SIN sesión (rol «anon») para las páginas públicas,
 * como el enlace del presupuesto. No lleva la clave de servicio: solo puede
 * llamar a las funciones que la base de datos abre a «anon» y que comprueban
 * el token por dentro.
 */
export function clienteAnonimo() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
