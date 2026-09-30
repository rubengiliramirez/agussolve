'use server';

import { revalidatePath } from 'next/cache';

import { ejecutarAutomatizaciones } from '@/lib/automatizaciones';
import { hoyMadrid } from '@/lib/formato';
import { fallo, numero, OK, sesionActual, texto, type Resultado } from '@/lib/sesion';
import {
  esEstadoValido, PROBABILIDAD_POR_FASE,
  type EstadoOportunidad, type Oportunidad,
} from '@/types/database';

/**
 * Mueve una oportunidad de fase.
 *
 * Además de guardar el estado, sella la fecha de cierre si el negocio
 * termina y dispara el motor de automatizaciones.
 *
 * Probabilidad: si el comercial la había ajustado a mano, se respeta. Solo
 * se sustituye por la sugerida de la nueva fase cuando seguía teniendo la
 * sugerida de la fase anterior. Al cerrar, siempre pasa a 100 % o 0 %.
 */
export async function actualizarEstadoOportunidad(
  id: string,
  nuevoEstado: EstadoOportunidad,
): Promise<Resultado> {
  if (!id || !esEstadoValido(nuevoEstado)) return fallo('Parámetros inválidos.');

  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada. Vuelve a iniciar sesión.');

  const cerrada = nuevoEstado === 'cerrado_ganado' || nuevoEstado === 'cerrado_perdido';

  const { data: actual } = await supabase
    .from('oportunidades')
    .select('estado, probabilidad')
    .eq('id', id)
    .single();

  const previa = actual as Pick<Oportunidad, 'estado' | 'probabilidad'> | null;
  const eraLaSugerida =
    !previa || previa.probabilidad === PROBABILIDAD_POR_FASE[previa.estado];
  const probabilidad =
    cerrada || eraLaSugerida ? PROBABILIDAD_POR_FASE[nuevoEstado] : previa!.probabilidad;

  const { data, error } = await supabase
    .from('oportunidades')
    .update({
      estado: nuevoEstado,
      probabilidad,
      fecha_cierre_real: cerrada ? hoyMadrid() : null,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    console.error('[CRM] Error al mover de fase:', error.message);
    return fallo('No se pudo guardar el cambio en la base de datos.');
  }

  const oportunidad = data as Oportunidad;

  await ejecutarAutomatizaciones(supabase, 'estado_cambiado', oportunidad, {
    nombreComercial: perfil.nombre_completo,
    estadoNuevo: nuevoEstado,
  });

  if (nuevoEstado === 'cerrado_ganado') {
    await ejecutarAutomatizaciones(supabase, 'oportunidad_ganada', oportunidad, {
      nombreComercial: perfil.nombre_completo,
    });
  } else if (nuevoEstado === 'cerrado_perdido') {
    await ejecutarAutomatizaciones(supabase, 'oportunidad_perdida', oportunidad, {
      nombreComercial: perfil.nombre_completo,
    });
  }

  revalidatePath('/pipeline');
  revalidatePath('/');
  revalidatePath(`/oportunidades/${id}`);
  return OK;
}

/** Guarda la ficha completa de una oportunidad. */
export async function guardarOportunidad(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const id = texto(formData, 'id');
  if (!id) return fallo('Falta el identificador.');

  const probabilidad = Math.min(100, Math.max(0, numero(formData, 'probabilidad', 10)));

  const { error } = await supabase
    .from('oportunidades')
    .update({
      titulo: texto(formData, 'titulo'),
      probabilidad,
      prioridad: (texto(formData, 'prioridad') ?? 'media') as never,
      asignado_a: texto(formData, 'asignado_a'),
      fecha_cierre_prevista: texto(formData, 'fecha_cierre_prevista'),
      motivo_perdida: texto(formData, 'motivo_perdida'),
    })
    .eq('id', id);

  if (error) return fallo(error.message);

  revalidatePath(`/oportunidades/${id}`);
  revalidatePath('/pipeline');
  return { ok: true, mensaje: 'Oportunidad actualizada.' };
}

/** Alta manual de una oportunidad desde el CRM (no desde la landing). */
export async function crearOportunidad(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const nombre = texto(formData, 'nombre');
  const empresa = texto(formData, 'empresa');
  const email = texto(formData, 'email');

  if (!nombre || !empresa || !email) {
    return fallo('Nombre, empresa y email son obligatorios.');
  }

  // Los triggers de la base de datos se encargan de crear o enlazar la
  // empresa y el contacto, igual que hacen con los leads de la landing.
  const { data, error } = await supabase
    .from('oportunidades')
    .insert({
      nombre, empresa, email,
      telefono: texto(formData, 'telefono'),
      mensaje: texto(formData, 'mensaje'),
      titulo: texto(formData, 'titulo') ?? `Oportunidad · ${empresa}`,
      estado: 'nuevo_lead',
      asignado_a: texto(formData, 'asignado_a') ?? perfil.id,
      valor_estimado: numero(formData, 'valor_estimado', 0),
      prioridad: (texto(formData, 'prioridad') ?? 'media') as never,
    })
    .select('*')
    .single();

  if (error) return fallo(error.message);

  await ejecutarAutomatizaciones(supabase, 'lead_creado', data as Oportunidad, {
    nombreComercial: perfil.nombre_completo,
  });

  revalidatePath('/pipeline');
  revalidatePath('/');
  return { ok: true, mensaje: 'Oportunidad creada.' };
}

/** Añade un servicio del catálogo a la oportunidad. El valor se recalcula solo. */
export async function anadirServicio(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const oportunidadId = texto(formData, 'oportunidad_id');
  const servicioId = texto(formData, 'servicio_id');
  if (!oportunidadId || !servicioId) return fallo('Faltan datos.');

  const { error } = await supabase.from('oportunidad_servicios').upsert({
    oportunidad_id: oportunidadId,
    servicio_id: servicioId,
    cantidad: Math.max(1, numero(formData, 'cantidad', 1)),
    precio_unitario: numero(formData, 'precio_unitario', 0),
  });

  if (error) return fallo(error.message);

  revalidatePath(`/oportunidades/${oportunidadId}`);
  return { ok: true, mensaje: 'Servicio añadido.' };
}

export async function quitarServicio(
  oportunidadId: string,
  servicioId: string,
): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const { error } = await supabase
    .from('oportunidad_servicios')
    .delete()
    .eq('oportunidad_id', oportunidadId)
    .eq('servicio_id', servicioId);

  if (error) return fallo(error.message);

  revalidatePath(`/oportunidades/${oportunidadId}`);
  return OK;
}
