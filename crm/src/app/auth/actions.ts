'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { contrasenaCambiada } from '@/lib/cuentas';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export interface EstadoFormulario {
  error?: string;
  mensaje?: string;
}

/** @deprecated alias para no romper imports antiguos */
export type EstadoLogin = EstadoFormulario;

/** Solo se aceptan rutas internas como destino tras el login. */
function destinoSeguro(valor: FormDataEntryValue | null): string {
  const ruta = typeof valor === 'string' ? valor : '';
  return ruta.startsWith('/') && !ruta.startsWith('//') ? ruta : '/';
}

export async function iniciarSesion(
  _estadoPrevio: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    return { error: 'Introduce tu email y tu contraseña.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Mensaje genérico a propósito: no revelamos si el email existe.
    return { error: 'Credenciales incorrectas.' };
  }

  revalidatePath('/', 'layout');
  redirect(destinoSeguro(formData.get('redirect')));
}

export async function cerrarSesion() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/login');
}

/** URL pública del CRM, para construir el enlace del email de recuperación. */
async function urlBase(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const protocolo = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${protocolo}://${host}`;
}

/**
 * Paso 1 de "¿Has olvidado tu contraseña?": Supabase envía un email con un
 * enlace a /auth/confirmar, que abre sesión y lleva a /nueva-contrasena.
 */
export async function solicitarRecuperacion(
  _estadoPrevio: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: 'Introduce un email válido.' };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await urlBase()}/auth/confirmar?next=/nueva-contrasena`,
  });

  if (error && error.status === 429) {
    return { error: 'Has pedido demasiados enlaces seguidos. Espera unos minutos.' };
  }

  // Siempre la misma respuesta: no revelamos qué emails tienen cuenta.
  return {
    mensaje: 'Si ese email tiene cuenta en el CRM, te hemos enviado un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.',
  };
}

/** Paso 2: con la sesión abierta por el enlace, fija la contraseña nueva. */
export async function cambiarContrasena(
  _estadoPrevio: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const password = String(formData.get('password') ?? '');
  const repetida = String(formData.get('password2') ?? '');

  if (password.length < 10) return { error: 'La contraseña debe tener al menos 10 caracteres.' };
  if (password !== repetida) return { error: 'Las dos contraseñas no coinciden.' };

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'El enlace ha caducado. Pide uno nuevo desde la pantalla de acceso.' };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === 'same_password') return { error: 'La contraseña nueva debe ser distinta de la actual.' };
    if (error.code === 'weak_password') return { error: 'La contraseña es demasiado débil. Usa una más larga o variada.' };
    return { error: 'No se pudo cambiar la contraseña. Inténtalo de nuevo.' };
  }

  // Si era la contraseña temporal, ya no hay que volver a pedirla.
  if ((user.app_metadata as { debe_cambiar_contrasena?: boolean }).debe_cambiar_contrasena) {
    await contrasenaCambiada(user.id);
  }

  return { mensaje: 'Contraseña actualizada.' };
}
