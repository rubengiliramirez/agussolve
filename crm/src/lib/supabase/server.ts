import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import type { Database } from '@/types/database';

/**
 * Cliente de Supabase para el SERVIDOR (Server Components, Server Actions y
 * Route Handlers).
 *
 * Usa la ANON_KEY, no la service_role: la sesión del usuario viaja en las
 * cookies y RLS decide qué filas puede ver. Nunca metas la service_role key
 * en este proyecto; convertiría cualquier bug en una fuga de datos.
 *
 * Importante: hay que crear el cliente dentro de cada función que lo use
 * (no como singleton a nivel de módulo), porque `cookies()` depende del
 * contexto de la petición actual.
 */
export async function createSupabaseServerClient() {
  // Desde Next 15, cookies() es asíncrono.
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Los Server Components no pueden escribir cookies. El refresco
            // de sesión lo hace el middleware, así que ignorar aquí es seguro.
          }
        },
      },
    },
  );
}
