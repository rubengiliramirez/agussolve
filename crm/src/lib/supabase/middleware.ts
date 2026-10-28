import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { esRolValido, inicioDe, puedeAbrirRuta } from '@/lib/roles';

/**
 * Refresca el token de sesión en cada petición y protege las rutas privadas.
 * Sin esto, la sesión caducaría y los Server Components verían al usuario
 * como anónimo (y RLS devolvería cero filas).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // No insertar lógica entre createServerClient y getUser: getUser() es lo
  // que dispara el refresco del token.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const esRutaPublica =
    pathname.startsWith('/login') ||
    pathname.startsWith('/recuperar') ||
    pathname.startsWith('/auth') ||
    // Enlace que recibe el cliente para ver y aceptar su presupuesto
    pathname.startsWith('/presupuesto/');

  if (!user && !esRutaPublica) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    if (pathname !== '/') url.searchParams.set('redirect', pathname);
    return NextResponse.redirect(url);
  }

  // Cuenta recién creada o con contraseña restablecida: primero, su contraseña.
  const meta = (user?.app_metadata ?? {}) as { debe_cambiar_contrasena?: boolean; rol?: string };
  if (user && meta.debe_cambiar_contrasena
      && !pathname.startsWith('/nueva-contrasena') && !pathname.startsWith('/auth')) {
    const url = request.nextUrl.clone();
    url.pathname = '/nueva-contrasena';
    url.search = '?primera=1';
    return NextResponse.redirect(url);
  }

  // Cada rol abre sus módulos (lib/roles.ts). Los datos ya los niega RLS;
  // esto solo evita pantallas vacías. Si la cuenta aún no tiene el rol
  // copiado en app_metadata, no se limita nada: RLS sigue protegiendo.
  if (user && esRolValido(meta.rol) && !puedeAbrirRuta(meta.rol, pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = inicioDe(meta.rol);
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (user && (pathname.startsWith('/login') || pathname.startsWith('/recuperar'))) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return response;
}
