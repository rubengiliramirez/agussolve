import type { NextRequest } from 'next/server';

import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Todas las rutas salvo estáticos, imágenes, fuentes, el webhook de leads
     * (lo llama Supabase, no un usuario: se protege con su propio secreto) y
     * las webs públicas de los clientes (/w/… y su formulario, que envía a
     * /api/web/contacto): las usa cualquiera, sin sesión, y así no se
     * consulta Supabase Auth en cada visita.
     * Las rutas públicas (/login, /recuperar, /presupuesto/…) siguen pasando:
     * el middleware redirige a quien ya ha entrado y aplica los permisos por rol.
     */
    '/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/web/contacto|w/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|ttf|map)$).*)',
  ],
};
