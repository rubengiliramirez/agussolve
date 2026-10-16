import 'server-only';

import { randomInt } from 'node:crypto';

import { clienteAdmin, FALTA_CLAVE } from '@/lib/supabase/admin';
import type { sesionActual } from '@/lib/sesion';

type Cliente = Awaited<ReturnType<typeof sesionActual>>['supabase'];
export type RolCuenta = 'empleado' | 'comercial';
export interface Credenciales { correo: string; contrasena: string }

/**
 * Contraseña temporal fácil de dictar: tres grupos de cuatro caracteres sin
 * letras que se confunden (0/O, 1/l/I). Ejemplo: «Kq7m-4Xfa-p9Rt».
 * Se genera con crypto.randomInt (aleatorio seguro), no con Math.random.
 */
export function contrasenaTemporal(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const grupo = () => Array.from({ length: 4 }, () => letras[randomInt(letras.length)]).join('');
  return `${grupo()}-${grupo()}-${grupo()}`;
}

/**
 * Crea la cuenta de acceso de una ficha:
 *  1. Usuario de Supabase con el correo corporativo y una contraseña temporal
 *     (con la clave de servidor; ya confirmado, sin enviar correos).
 *  2. Su perfil activo con el rol elegido (con la sesión del admin: RLS y
 *     triggers deciden como siempre).
 *  3. La ficha enlazada a esa cuenta.
 * Si algo falla después del paso 1, se borra el usuario para no dejar restos.
 */
export async function crearCuentaEmpleado(
  supabase: Cliente,
  empleado: { id: string; nombre: string; apellidos: string | null; email_corporativo: string | null },
  rol: RolCuenta,
): Promise<{ ok: true; credenciales: Credenciales } | { ok: false; error: string }> {
  const admin = clienteAdmin();
  if (!admin) return { ok: false, error: FALTA_CLAVE };
  if (!empleado.email_corporativo) return { ok: false, error: 'La ficha no tiene correo corporativo.' };

  const contrasena = contrasenaTemporal();
  const { data, error } = await admin.auth.admin.createUser({
    email: empleado.email_corporativo,
    password: contrasena,
    email_confirm: true,
    user_metadata: { nombre_completo: [empleado.nombre, empleado.apellidos].filter(Boolean).join(' ') },
    app_metadata: { rol, debe_cambiar_contrasena: true },
  });
  if (error || !data.user) {
    if (error?.message.toLowerCase().includes('already')) {
      return { ok: false, error: 'Ya existe una cuenta con ese correo. Enlázala desde «Editar ficha → Cuenta del CRM».' };
    }
    return { ok: false, error: `No se pudo crear la cuenta: ${error?.message ?? 'error desconocido'}` };
  }

  const usuario = data.user.id;
  // El perfil lo crea el trigger crear_perfil_para_usuario; aquí se activa.
  const perfil = await supabase.from('perfiles').update({ activo: true, rol }).eq('id', usuario);
  const ficha = perfil.error ? perfil : await supabase.from('empleados').update({ perfil_id: usuario }).eq('id', empleado.id);
  if (perfil.error || ficha.error) {
    await admin.auth.admin.deleteUser(usuario);
    return { ok: false, error: `No se pudo enlazar la cuenta: ${(perfil.error ?? ficha.error)!.message}` };
  }

  return { ok: true, credenciales: { correo: empleado.email_corporativo, contrasena } };
}

/** Nueva contraseña temporal para una cuenta que ya existe (la cambiará al entrar). */
export async function restablecerContrasena(
  usuario: string, correo: string, rol: string,
): Promise<{ ok: true; credenciales: Credenciales } | { ok: false; error: string }> {
  const admin = clienteAdmin();
  if (!admin) return { ok: false, error: FALTA_CLAVE };
  const contrasena = contrasenaTemporal();
  const { error } = await admin.auth.admin.updateUserById(usuario, {
    password: contrasena,
    app_metadata: { rol, debe_cambiar_contrasena: true },
  });
  if (error) return { ok: false, error: `No se pudo restablecer: ${error.message}` };
  return { ok: true, credenciales: { correo, contrasena } };
}

/** Copia el rol en la cuenta (lo usa el middleware para saber qué puede abrir). */
export async function sincronizarRol(usuario: string, rol: string): Promise<void> {
  await clienteAdmin()?.auth.admin.updateUserById(usuario, { app_metadata: { rol } });
}

/** Tras cambiar la contraseña, ya no hace falta volver a pedirla. */
export async function contrasenaCambiada(usuario: string): Promise<void> {
  await clienteAdmin()?.auth.admin.updateUserById(usuario, { app_metadata: { debe_cambiar_contrasena: false } });
}
