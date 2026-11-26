import { createHash } from 'node:crypto';

import { z } from 'zod';

import { clienteAnonimo } from '@/lib/supabase/anonimo';

/**
 * Formulario de contacto de las webs publicadas (DW7, fase 6).
 *
 * La web pública no lleva JavaScript: el formulario hace un POST normal aquí
 * y se responde con una redirección (303) a la misma página con el resultado
 * en ?contacto=… (la ruta /w/… enseña el aviso encima del formulario).
 *
 * Protecciones, como en la landing:
 *   · campo trampa «web» (los robots lo rellenan; las personas no lo ven);
 *   · validación con zod (la base de datos vuelve a comprobarlo);
 *   · solo desde el propio CRM (cabecera Origin);
 *   · límites en recibir_mensaje_web(): 5 por hora desde la misma IP y 50 al
 *     día por web. La IP nunca se guarda: solo un hash que cambia cada día.
 *
 * No hay sesión: va con la clave anónima, que solo puede llamar a esa función.
 */

const DIRECCION = /^[a-z0-9](-?[a-z0-9])*$/;
const RUTA = /^$|^[a-z0-9](-?[a-z0-9])*$/;

const esquema = z.object({
  nombre: z.string().trim().min(2).max(120),
  email: z.string().trim().max(254).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/),
  telefono: z.string().trim().max(30).regex(/^[0-9 +()-]*$/).optional(),
  mensaje: z.string().trim().min(2).max(2000),
  acepta_privacidad: z.literal('si'),
});

/** Códigos que entiende la página: los textos están en lib/web/contacto.ts. */
export type CodigoContacto = 'ok' | 'datos' | 'privacidad' | 'limite' | 'lleno' | 'error';

function volver(peticion: Request, direccion: string, pagina: string, codigo: CodigoContacto): Response {
  const url = new URL(`/w/${direccion}${pagina ? `/${pagina}` : ''}`, peticion.url);
  url.searchParams.set('contacto', codigo);
  url.hash = 'formulario';
  return Response.redirect(url, 303);
}

/** Hash de la IP para el límite por hora: con sal y cambia cada día. */
function hashIp(ip: string | null, direccion: string): string | null {
  if (!ip) return null;
  const sal = process.env.WEB_IP_SALT ?? process.env.WEBHOOK_SECRET ?? 'agussolve-web';
  const dia = new Date().toISOString().slice(0, 10);
  return createHash('sha256').update(`${sal}|${dia}|${direccion}|${ip}`).digest('hex');
}

export async function POST(peticion: Request) {
  // Solo se acepta el formulario enviado desde las webs del propio CRM
  const origen = peticion.headers.get('origin');
  if (origen && origen !== new URL(peticion.url).origin) return new Response('Origen no permitido', { status: 403 });

  let datos: FormData;
  try {
    datos = await peticion.formData();
  } catch {
    return new Response('Formulario no válido', { status: 400 });
  }
  const campo = (n: string) => {
    const v = datos.get(n);
    return typeof v === 'string' ? v : undefined;
  };

  const direccion = (campo('direccion') ?? '').toLowerCase();
  const pagina = campo('pagina') ?? '';
  if (!DIRECCION.test(direccion) || direccion.length > 40 || !RUTA.test(pagina) || pagina.length > 40) {
    return new Response('Formulario no válido', { status: 400 });
  }

  // Campo trampa relleno: se responde como si hubiera ido bien y no se guarda nada
  if ((campo('web') ?? '').trim() !== '') return volver(peticion, direccion, pagina, 'ok');

  if (campo('acepta_privacidad') !== 'si') return volver(peticion, direccion, pagina, 'privacidad');
  const v = esquema.safeParse({
    nombre: campo('nombre'), email: campo('email'), telefono: campo('telefono') || undefined,
    mensaje: campo('mensaje'), acepta_privacidad: campo('acepta_privacidad'),
  });
  if (!v.success) return volver(peticion, direccion, pagina, 'datos');

  const ip = peticion.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  const { error } = await clienteAnonimo().rpc('recibir_mensaje_web', {
    p_direccion: direccion,
    p_nombre: v.data.nombre,
    p_email: v.data.email,
    p_telefono: v.data.telefono ?? null,
    p_mensaje: v.data.mensaje,
    p_acepta: true,
    p_ip_hash: hashIp(ip, direccion),
  });
  if (error) {
    if (error.message.includes('limite_por_ip')) return volver(peticion, direccion, pagina, 'limite');
    if (error.message.includes('limite_global')) return volver(peticion, direccion, pagina, 'lleno');
    if (error.message.includes('no admite mensajes')) return new Response('Esta web no admite mensajes.', { status: 404 });
    return volver(peticion, direccion, pagina, 'error');
  }
  return volver(peticion, direccion, pagina, 'ok');
}
