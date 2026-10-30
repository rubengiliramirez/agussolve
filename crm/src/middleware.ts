import type { NextRequest } from 'next/server';

import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Todas las rutas salvo estáticos, imágenes, fuentes y el webhook de leads
     * (lo llama Supabase, no un usuario: se protege con su propio secreto).
     * Las rutas públicas (/login, /recuperar, /presupuesto/…) siguen pasando:
     * el middleware redirige a quien ya ha entrado y aplica los permisos por rol.
     */
    '/((?!_next/static|_next/image|favicon.ico|api/webhooks|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|ttf|map)$).*)',
  ],
};
