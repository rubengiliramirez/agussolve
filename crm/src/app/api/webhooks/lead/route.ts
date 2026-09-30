import { timingSafeEqual } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

import { enviarEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Aviso de "ha entrado un lead por la web".
 *
 * Lo llama la propia base de datos (trigger + pg_net, migración 004) justo
 * después de que la landing guarde el formulario. Aquí se ejecutan las reglas
 * del evento `lead_creado`, con lo que el email de bienvenida por fin sale
 * también para los leads de la web, no solo para los creados en el CRM.
 *
 * Seguridad:
 *  - No hay sesión de usuario: la petición llega de Supabase. Se autentica
 *    con un secreto compartido (cabecera x-webhook-secret = WEBHOOK_SECRET).
 *  - Se usa la clave anon, NUNCA la service_role. Las dos funciones que se
 *    llaman vuelven a comprobar el secreto dentro de Postgres.
 *  - Si falta WEBHOOK_SECRET en Vercel, la ruta queda desactivada (503).
 */
export async function POST(request: NextRequest) {
  const secreto = process.env.WEBHOOK_SECRET;
  if (!secreto) {
    return NextResponse.json({ error: 'Webhook desactivado: falta WEBHOOK_SECRET.' }, { status: 503 });
  }

  if (!mismoSecreto(request.headers.get('x-webhook-secret'), secreto)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  let oportunidadId: unknown;
  try {
    ({ oportunidad_id: oportunidadId } = await request.json());
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  if (typeof oportunidadId !== 'string' || !/^[0-9a-f-]{36}$/i.test(oportunidadId)) {
    return NextResponse.json({ error: 'oportunidad_id inválido.' }, { status: 400 });
  }

  // Cliente sin sesión y sin guardar nada: solo para llamar a las dos
  // funciones protegidas por el secreto.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data, error } = await supabase.rpc('webhook_lead_preparar', {
    p_secreto: secreto,
    p_oportunidad: oportunidadId,
  });

  if (error) {
    console.error('[webhook lead] Error al preparar:', error.message);
    return NextResponse.json({ error: 'No se pudo preparar la automatización.' }, { status: 500 });
  }

  const emails = (data ?? []) as Array<{ regla_id: string; para: string; asunto: string; cuerpo: string }>;

  for (const email of emails) {
    const resultado = await enviarEmail({ para: email.para, asunto: email.asunto, cuerpo: email.cuerpo });
    await supabase.rpc('webhook_lead_registrar', {
      p_secreto: secreto,
      p_regla: email.regla_id,
      p_oportunidad: oportunidadId,
      p_resultado: resultado.ok ? 'exito' : 'error',
      p_detalle: resultado.detalle,
    });
  }

  return NextResponse.json({ ok: true, emails: emails.length });
}

/** Comparación en tiempo constante: no filtra el secreto carácter a carácter. */
function mismoSecreto(recibido: string | null, esperado: string): boolean {
  if (!recibido) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}
