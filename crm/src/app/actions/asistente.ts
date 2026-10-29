'use server';

import { revalidatePath } from 'next/cache';

import { configuracionAgente, ejecutarTurno, type Registro } from '@/lib/agente/bucle';
import { buscarHerramienta } from '@/lib/agente/herramientas';
import { mensajeError } from '@/lib/errores';
import { fallo, sesionActual, texto, type Resultado } from '@/lib/sesion';

/**
 * Acciones del asistente (fase 7). Todo con la sesión de quien escribe:
 * el agente hereda sus permisos y nunca usa la clave de servicio.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HISTORIAL = 12; // mensajes anteriores que se le pasan al modelo

export async function enviarMensaje(formData: FormData): Promise<Resultado & { conversacion?: string }> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil?.activo) return fallo('Sesión caducada. Vuelve a iniciar sesión.');
  if (!configuracionAgente().configurado) return fallo('El asistente no está configurado: falta OPENROUTER_API_KEY en Vercel.');

  const pregunta = texto(formData, 'mensaje');
  if (!pregunta) return fallo('Escribe tu pregunta.');
  if (pregunta.length > 2000) return fallo('La pregunta es demasiado larga (máximo 2.000 caracteres).');

  // Conversación: la que viene o una nueva (titulada con el principio de la pregunta)
  let conversacion = texto(formData, 'conversacion_id');
  if (conversacion && !UUID.test(conversacion)) conversacion = null;
  if (!conversacion) {
    const { data, error } = await supabase.from('agente_conversaciones')
      .insert({ canal: 'copiloto', titulo: pregunta.slice(0, 80) }).select('id').single();
    if (error || !data) return fallo(error ? mensajeError(error) : 'No se pudo empezar la conversación.');
    conversacion = data.id;
  }

  const { error: errorPregunta } = await supabase.from('agente_mensajes').insert({ conversacion_id: conversacion, rol: 'user', contenido: pregunta });
  if (errorPregunta) return fallo(mensajeError(errorPregunta));

  const { data: anteriores } = await supabase.from('agente_mensajes')
    .select('rol, contenido').eq('conversacion_id', conversacion).in('rol', ['user', 'assistant'])
    .order('fecha', { ascending: false }).limit(HISTORIAL);
  const historial = ((anteriores ?? []) as Array<{ rol: 'user' | 'assistant'; contenido: string }>).reverse();

  const guardar = async (r: Registro) => {
    const { data, error } = await supabase.from('agente_registros')
      .insert({ ...r, conversacion_id: conversacion, usuario_id: perfil.id }).select('id').single();
    if (error) console.error('[asistente] No se pudo registrar:', error.message);
    return data?.id ?? null;
  };

  let respuesta: string;
  let herramientas: Record<string, unknown> = {};
  try {
    const turno = await ejecutarTurno({ supabase, perfil }, historial, guardar);
    respuesta = turno.respuesta;
    herramientas = { usadas: turno.herramientasUsadas, propuestas: turno.propuestas };
  } catch (e) {
    respuesta = `! ${e instanceof Error ? e.message : 'El asistente no ha podido responder.'}`;
    herramientas = { error: true };
  }

  await supabase.from('agente_mensajes').insert({ conversacion_id: conversacion, rol: 'assistant', contenido: respuesta.slice(0, 20000), herramientas });
  await supabase.from('agente_conversaciones').update({ fecha_ultimo_mensaje: new Date().toISOString() }).eq('id', conversacion);

  revalidatePath('/asistente');
  return { ok: true, conversacion: conversacion ?? undefined };
}

/**
 * Confirmar o rechazar una propuesta del agente. La decisión la registra la
 * base de datos (decidir_propuesta); la ejecución usa las mismas acciones que
 * las pantallas, y el trigger del registro impide ejecutar sin confirmación.
 */
export async function decidirPropuesta(registroId: string, confirmar: boolean): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil?.activo) return fallo('Sesión caducada.');
  if (!UUID.test(registroId)) return fallo('Propuesta no válida.');

  const { data: propuesta } = await supabase.from('agente_registros')
    .select('id, conversacion_id, herramienta, argumentos, estado').eq('id', registroId).maybeSingle();
  if (!propuesta || propuesta.estado !== 'propuesta') return fallo('La propuesta no existe.');

  const { error: errorDecision } = await supabase.rpc('decidir_propuesta', { p_registro: registroId, p_confirmar: confirmar });
  if (errorDecision) return fallo(mensajeError(errorDecision));

  const args = (propuesta.argumentos ?? {}) as Record<string, unknown>;
  const resumen = String(args.resumen ?? propuesta.herramienta);
  let nota: string;

  if (!confirmar) {
    nota = `Propuesta descartada: ${resumen}.`;
  } else {
    const h = buscarHerramienta(propuesta.herramienta ?? '');
    const validado = h?.esquema.safeParse(args);
    let ok = false;
    let mensaje = 'No se pudo ejecutar.';
    const inicio = Date.now();
    if (h?.ejecutar && validado?.success) {
      try {
        const r = await h.ejecutar({ supabase, perfil }, validado.data);
        ok = r.ok;
        mensaje = r.mensaje;
      } catch {
        mensaje = 'Error inesperado al ejecutarla.';
      }
    }
    await supabase.from('agente_registros').insert({
      conversacion_id: propuesta.conversacion_id, usuario_id: perfil.id, tipo: 'escritura',
      herramienta: propuesta.herramienta, argumentos: args, estado: ok ? 'ejecutada' : 'error',
      registro_origen_id: registroId, resultado: { mensaje }, error: ok ? null : mensaje.slice(0, 2000),
      duracion_ms: Date.now() - inicio,
    });
    nota = ok ? `✓ Hecho: ${resumen}. ${mensaje}` : `! No se pudo: ${resumen}. ${mensaje}`;
  }

  if (propuesta.conversacion_id) {
    await supabase.from('agente_mensajes').insert({ conversacion_id: propuesta.conversacion_id, rol: 'assistant', contenido: nota });
  }
  revalidatePath('/asistente');
  revalidatePath('/asistente/registro');
  return { ok: true, mensaje: nota };
}
