'use server';

import { revalidatePath } from 'next/cache';

import { fallo, numero, OK, sesionActual, texto, type Resultado } from '@/lib/sesion';

// ===========================================================================
// CONTACTOS
// ===========================================================================
export async function guardarContacto(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const email = texto(formData, 'email');

  if (!nombre || !email) return fallo('Nombre y email son obligatorios.');

  const datos = {
    nombre,
    email: email.toLowerCase(),
    apellidos: texto(formData, 'apellidos'),
    cargo: texto(formData, 'cargo'),
    telefono: texto(formData, 'telefono'),
    movil: texto(formData, 'movil'),
    linkedin: texto(formData, 'linkedin'),
    empresa_id: texto(formData, 'empresa_id'),
    es_principal: formData.get('es_principal') === 'on',
    notas: texto(formData, 'notas'),
  };

  const { error } = id
    ? await supabase.from('contactos').update(datos).eq('id', id)
    : await supabase.from('contactos').insert({ ...datos, origen: 'manual' });

  if (error) {
    if (error.code === '23505') return fallo('Ya existe un contacto con ese email.');
    return fallo(error.message);
  }

  revalidatePath('/contactos');
  if (id) revalidatePath(`/contactos/${id}`);
  return { ok: true, mensaje: id ? 'Contacto actualizado.' : 'Contacto creado.' };
}

// ===========================================================================
// EMPRESAS
// ===========================================================================
export async function guardarEmpresa(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  if (!nombre) return fallo('El nombre es obligatorio.');

  const empleados = texto(formData, 'num_empleados');

  const datos = {
    nombre,
    cif: texto(formData, 'cif'),
    sector: texto(formData, 'sector'),
    sitio_web: texto(formData, 'sitio_web'),
    telefono: texto(formData, 'telefono'),
    direccion: texto(formData, 'direccion'),
    ciudad: texto(formData, 'ciudad'),
    pais: texto(formData, 'pais') ?? 'España',
    num_empleados: empleados ? numero(formData, 'num_empleados') : null,
    notas: texto(formData, 'notas'),
  };

  const { error } = id
    ? await supabase.from('empresas').update(datos).eq('id', id)
    : await supabase.from('empresas').insert(datos);

  if (error) {
    if (error.code === '23505') return fallo('Ya existe una empresa con ese nombre.');
    return fallo(error.message);
  }

  revalidatePath('/empresas');
  if (id) revalidatePath(`/empresas/${id}`);
  return { ok: true, mensaje: id ? 'Empresa actualizada.' : 'Empresa creada.' };
}

// ===========================================================================
// INTERACCIONES — el historial de cada contacto
// ===========================================================================
export async function registrarInteraccion(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const asunto = texto(formData, 'asunto');
  if (!asunto) return fallo('El asunto es obligatorio.');

  const duracion = texto(formData, 'duracion_minutos');

  const { error } = await supabase.from('interacciones').insert({
    asunto,
    tipo: (texto(formData, 'tipo') ?? 'nota') as never,
    descripcion: texto(formData, 'descripcion'),
    duracion_minutos: duracion ? numero(formData, 'duracion_minutos') : null,
    contacto_id: texto(formData, 'contacto_id'),
    empresa_id: texto(formData, 'empresa_id'),
    oportunidad_id: texto(formData, 'oportunidad_id'),
    creado_por: perfil.id,
  });

  if (error) return fallo(error.message);

  const contactoId = texto(formData, 'contacto_id');
  const oportunidadId = texto(formData, 'oportunidad_id');
  if (contactoId) revalidatePath(`/contactos/${contactoId}`);
  if (oportunidadId) revalidatePath(`/oportunidades/${oportunidadId}`);
  revalidatePath('/');

  return { ok: true, mensaje: 'Interacción registrada.' };
}

// ===========================================================================
// TAREAS — la agenda
// ===========================================================================
export async function guardarTarea(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const id = texto(formData, 'id');
  const titulo = texto(formData, 'titulo');
  const vencimiento = texto(formData, 'fecha_vencimiento');

  if (!titulo) return fallo('El título es obligatorio.');

  const datos = {
    titulo,
    descripcion: texto(formData, 'descripcion'),
    tipo: (texto(formData, 'tipo') ?? 'seguimiento') as never,
    prioridad: (texto(formData, 'prioridad') ?? 'media') as never,
    fecha_vencimiento: vencimiento
      ? new Date(vencimiento).toISOString()
      : new Date(Date.now() + 86400000).toISOString(),
    asignado_a: texto(formData, 'asignado_a') ?? perfil.id,
    contacto_id: texto(formData, 'contacto_id'),
    empresa_id: texto(formData, 'empresa_id'),
    oportunidad_id: texto(formData, 'oportunidad_id'),
  };

  const { error } = id
    ? await supabase.from('tareas').update(datos).eq('id', id)
    : await supabase.from('tareas').insert({ ...datos, creado_por: perfil.id });

  if (error) return fallo(error.message);

  revalidatePath('/agenda');
  revalidatePath('/');
  return { ok: true, mensaje: id ? 'Tarea actualizada.' : 'Tarea creada.' };
}

export async function cambiarEstadoTarea(
  id: string,
  estado: 'pendiente' | 'completada' | 'cancelada',
): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  // completada_en lo sella un trigger de Postgres, no la aplicación.
  const { error } = await supabase.from('tareas').update({ estado }).eq('id', id);
  if (error) return fallo(error.message);

  revalidatePath('/agenda');
  revalidatePath('/');
  return OK;
}

export async function eliminarTarea(id: string): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const { error } = await supabase.from('tareas').delete().eq('id', id);
  if (error) return fallo(error.message);

  revalidatePath('/agenda');
  return OK;
}

// ===========================================================================
// AUTOMATIZACIONES
// ===========================================================================
export async function alternarRegla(id: string, activa: boolean): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const { error } = await supabase
    .from('reglas_automatizacion')
    .update({ activa })
    .eq('id', id);

  if (error) return fallo(error.message);

  revalidatePath('/automatizaciones');
  return OK;
}

export async function guardarPlantilla(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const cuerpo = texto(formData, 'cuerpo');

  if (!nombre || !cuerpo) return fallo('Nombre y cuerpo son obligatorios.');

  const datos = {
    nombre,
    cuerpo,
    canal: (texto(formData, 'canal') ?? 'email') as never,
    asunto: texto(formData, 'asunto'),
  };

  const { error } = id
    ? await supabase.from('plantillas_mensaje').update(datos).eq('id', id)
    : await supabase.from('plantillas_mensaje').insert(datos);

  if (error) {
    if (error.code === '23505') return fallo('Ya existe una plantilla con ese nombre.');
    return fallo(error.message);
  }

  revalidatePath('/automatizaciones');
  return { ok: true, mensaje: id ? 'Plantilla actualizada.' : 'Plantilla creada.' };
}
