'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';

import { fallo, texto, type Resultado } from '@/lib/sesion';
import { clienteAnonimo } from '@/lib/supabase/anonimo';

/**
 * Acciones de la página pública del presupuesto (/presupuesto/[token]).
 *
 * Quien las usa es el CLIENTE, sin cuenta en el CRM. Por eso van con un
 * cliente de Supabase anónimo y SIN la clave de servicio: solo pueden llamar
 * a las funciones aceptar_presupuesto() y rechazar_presupuesto(), que
 * comprueban el token, el estado y la caducidad dentro de la base de datos.
 */
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIRMA_MAX = 100_000;

export async function aceptarPresupuestoPublico(formData: FormData): Promise<Resultado> {
  const token = texto(formData, 'token');
  const nombre = texto(formData, 'nombre');
  const firma = texto(formData, 'firma_svg');
  if (!token || !TOKEN.test(token)) return fallo('El enlace no es válido.');
  if (!nombre || nombre.length < 2) return fallo('Escribe tu nombre y apellidos.');
  if (formData.get('conforme') !== 'on') return fallo('Marca la casilla para confirmar que aceptas el presupuesto.');
  if (!firma || !firma.startsWith('<svg') || firma.length > FIRMA_MAX) return fallo('Firma en el recuadro antes de aceptar.');

  // IP y navegador: quedan registrados con la aceptación (son informativos)
  const cabeceras = await headers();
  const ip = cabeceras.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

  const { data, error } = await clienteAnonimo().rpc('aceptar_presupuesto', {
    p_token: token,
    p_nombre: nombre,
    p_nif: texto(formData, 'nif'),
    p_firma_svg: firma,
    p_ip: ip,
    p_user_agent: cabeceras.get('user-agent'),
  });
  if (error) return fallo(error.message);

  revalidatePath(`/presupuesto/${token}`);
  return { ok: true, mensaje: `✓ Presupuesto aceptado. Referencia de tu pedido: ${data?.pedido ?? ''}.` };
}

export async function rechazarPresupuestoPublico(formData: FormData): Promise<Resultado> {
  const token = texto(formData, 'token');
  const motivo = texto(formData, 'motivo');
  if (!token || !TOKEN.test(token)) return fallo('El enlace no es válido.');
  if (!motivo || motivo.length < 3) return fallo('Cuéntanos brevemente el motivo.');

  const { error } = await clienteAnonimo().rpc('rechazar_presupuesto', { p_token: token, p_motivo: motivo });
  if (error) return fallo(error.message);
  revalidatePath(`/presupuesto/${token}`);
  return { ok: true, mensaje: 'Hemos registrado tu respuesta. Gracias.' };
}
