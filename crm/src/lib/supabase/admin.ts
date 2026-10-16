import 'server-only';

import { createClient } from '@supabase/supabase-js';

/**
 * Cliente de Supabase con la clave service_role.
 *
 * SOLO se usa en el servidor y SOLO para gestionar cuentas de acceso
 * (crear el usuario de un empleado y restablecer su contraseña). Los datos
 * del CRM se siguen leyendo y escribiendo con la sesión de quien está
 * conectado, para que RLS y los triggers sigan decidiendo.
 *
 * `import 'server-only'` hace que el build falle si alguien importa este
 * archivo desde un componente de cliente: la clave nunca llega al navegador.
 *
 * Variable de entorno (Vercel → Settings → Environment Variables, marcada
 * como Sensitive y SIN el prefijo NEXT_PUBLIC_): SUPABASE_SERVICE_ROLE_KEY.
 * Si falta, devuelve null y el CRM explica qué configurar.
 */
export function clienteAdmin() {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!clave || !url) return null;
  return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const FALTA_CLAVE =
  'Falta configurar SUPABASE_SERVICE_ROLE_KEY en Vercel (solo servidor). Sin ella el CRM no puede crear cuentas.';
