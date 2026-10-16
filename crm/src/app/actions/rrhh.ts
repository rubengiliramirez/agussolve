'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { hoyMadrid } from '@/lib/formato';
import { sesionRrhh } from '@/lib/rrhh';
import { fallo, numero, OK, SOLO_ADMIN, texto, type Resultado } from '@/lib/sesion';
import { BUCKET_RRHH, type EstadoCandidato, type EstadoVacaciones } from '@/types/rrhh';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Una ruta del bucket solo es válida si está en la carpeta que toca. */
function rutaValida(ruta: string | null, carpeta: string, id: string): boolean {
  return Boolean(ruta && ruta.startsWith(`${carpeta}/${id}/`) && !ruta.includes('..'));
}

function revalidarRrhh(empleadoId?: string | null) {
  revalidatePath('/rrhh', 'layout');
  if (empleadoId) revalidatePath(`/rrhh/empleados/${empleadoId}`);
}

// ===========================================================================
// FICHA DEL EMPLEADO (solo admin)
// ===========================================================================
export async function guardarEmpleado(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!perfil) return fallo('Sesión caducada.');
  if (!admin) return fallo(SOLO_ADMIN);

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const puesto = texto(formData, 'puesto');
  if (!id || !UUID.test(id)) return fallo('Identificador no válido.');
  if (!nombre || !puesto) return fallo('Nombre y puesto son obligatorios.');

  const foto = texto(formData, 'foto_path');
  if (foto && !rutaValida(foto, 'fotos', id)) return fallo('La foto no se ha subido bien. Vuelve a elegirla.');

  const datos = {
    id,
    nombre,
    puesto,
    apellidos: texto(formData, 'apellidos'),
    departamento: texto(formData, 'departamento'),
    email_corporativo: texto(formData, 'email_corporativo')?.toLowerCase() ?? null,
    email_personal: texto(formData, 'email_personal')?.toLowerCase() ?? null,
    telefono: texto(formData, 'telefono'),
    fecha_alta: texto(formData, 'fecha_alta') ?? hoyMadrid(),
    dias_vacaciones: Math.min(60, Math.max(0, numero(formData, 'dias_vacaciones', 22))),
    estado: (texto(formData, 'estado') === 'baja' ? 'baja' : 'activo') as 'activo' | 'baja',
    perfil_id: texto(formData, 'perfil_id'),
    foto_path: foto,
    notas: texto(formData, 'notas'),
  };

  const { error } = await supabase.from('empleados').upsert(datos, { onConflict: 'id' });
  if (error) {
    if (error.code === '23505') return fallo('Ese correo corporativo o esa cuenta del CRM ya están en otra ficha.');
    return fallo(error.message);
  }

  revalidarRrhh(id);
  return { ok: true, mensaje: 'Ficha guardada.' };
}

// ===========================================================================
// FICHAJES
// ===========================================================================
/**
 * Ficha la entrada o la salida de quien ha iniciado sesión.
 * Las reglas las decide la función fichar() de la base de datos: una sola
 * jornada abierta, horas con now() y aviso si se olvidó fichar la salida.
 */
export async function fichar(): Promise<Resultado> {
  const { supabase, miEmpleado } = await sesionRrhh();
  if (!miEmpleado) return fallo('Tu cuenta no está vinculada a una ficha de empleado.');

  const { data, error } = await supabase.rpc('fichar');
  if (error) {
    // Dos clics a la vez: el índice único rechaza la segunda entrada.
    if (error.code === '23505') return fallo('Ya tienes una entrada abierta. Recarga la página.');
    return fallo(error.message);
  }

  revalidarRrhh(miEmpleado.id);
  return { ok: true, mensaje: data === 'entrada' ? 'Entrada registrada.' : 'Salida registrada.' };
}

// ===========================================================================
// VACACIONES
// ===========================================================================
/** Traduce los errores de las restricciones de la tabla a palabras de RRHH. */
function mensajeVacaciones(error: { message: string }): string {
  const m = error.message;
  if (m.includes('vacaciones_mismo_anio')) {
    return 'Una solicitud no puede pasar de un año a otro: divídela en dos (hasta el 31/12 y desde el 01/01).';
  }
  if (m.includes('vacaciones_rango_check') || m.includes('vacaciones_maximo_check')) {
    return 'Revisa las fechas: la de fin no puede ser anterior a la de inicio y como máximo son 60 días seguidos.';
  }
  if (m.includes('vacaciones_motivo_rechazo')) return 'Escribe el motivo del rechazo.';
  return m; // los demás mensajes ya vienen redactados desde la base de datos
}

/**
 * Pide vacaciones. Las reglas (fechas pasadas, festivos, saldo, solapes) las
 * decide el trigger preparar_vacaciones de la base de datos.
 */
export async function solicitarVacaciones(formData: FormData): Promise<Resultado> {
  const { supabase, miEmpleado, admin } = await sesionRrhh();

  // Un admin puede registrarlas para cualquiera; el resto, solo para sí.
  const empleadoId = admin ? texto(formData, 'empleado_id') ?? miEmpleado?.id : miEmpleado?.id;
  if (!empleadoId) return fallo('Tu cuenta no está vinculada a una ficha de empleado.');

  const inicio = texto(formData, 'fecha_inicio');
  const fin = texto(formData, 'fecha_fin');
  if (!inicio || !fin) return fallo('Indica la fecha de inicio y la de fin.');

  const { error } = await supabase.from('vacaciones').insert({
    empleado_id: empleadoId,
    fecha_inicio: inicio,
    fecha_fin: fin,
    motivo: texto(formData, 'motivo'),
  });
  if (error) return fallo(mensajeVacaciones(error));

  revalidarRrhh(empleadoId);
  return { ok: true, mensaje: 'Solicitud enviada.' };
}

/** Cancela una solicitud pendiente. No se borra: queda como «Cancelada». */
export async function cancelarVacaciones(id: string): Promise<Resultado> {
  const { supabase, miEmpleado } = await sesionRrhh();
  const { data, error } = await supabase
    .from('vacaciones')
    .update({ estado: 'cancelada' })
    .eq('id', id)
    .eq('estado', 'pendiente')
    .select('empleado_id');
  if (error) return fallo(mensajeVacaciones(error));
  if (!data?.length) return fallo('Esta solicitud ya no está pendiente.');
  revalidarRrhh(miEmpleado?.id);
  return OK;
}

/** Aprueba o rechaza. Rechazar exige un motivo, que verá el trabajador. */
export async function revisarVacaciones(
  id: string,
  estado: EstadoVacaciones,
  motivo?: string,
): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);
  if (estado !== 'aprobada' && estado !== 'rechazada') return fallo('Estado no válido.');
  const comentario = motivo?.trim() || null;
  if (estado === 'rechazada' && !comentario) return fallo('Escribe el motivo del rechazo: el trabajador lo verá.');

  const { data, error } = await supabase
    .from('vacaciones')
    .update({ estado, comentario_revision: estado === 'rechazada' ? comentario : null })
    .eq('id', id)
    .select('empleado_id')
    .single();
  if (error) return fallo(mensajeVacaciones(error));

  revalidarRrhh((data as { empleado_id: string } | null)?.empleado_id);
  return OK;
}

// ===========================================================================
// CHECK DE INICIO
// ===========================================================================
export async function marcarTareaInicio(id: string, completada: boolean): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);

  const { data, error } = await supabase
    .from('tareas_onboarding')
    .update({ completada })
    .eq('id', id)
    .select('empleado_id')
    .single();
  if (error) return fallo(error.message);

  revalidarRrhh((data as { empleado_id: string } | null)?.empleado_id);
  return OK;
}

// ---------------------------------------------------------------- plantilla
// Las reglas de las tareas fijas (no se quitan, ni se renombran, ni se
// desactivan) las pone el trigger proteger_plantilla de la base de datos.

function revalidarPlantilla() {
  revalidatePath('/rrhh/primer-dia');
}

/** Añade una tarea al final de la plantilla. Solo afecta a las fichas nuevas. */
export async function anadirTareaPlantilla(formData: FormData): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);

  const titulo = texto(formData, 'titulo');
  if (!titulo || titulo.length < 3) return fallo('Escribe la tarea (al menos 3 letras).');
  if (titulo.length > 120) return fallo('La tarea es demasiado larga (máximo 120 caracteres).');

  const { data: ultima } = await supabase
    .from('plantilla_onboarding').select('orden').order('orden', { ascending: false }).limit(1).maybeSingle();
  const orden = ((ultima as { orden: number } | null)?.orden ?? 0) + 1;

  const { error } = await supabase.from('plantilla_onboarding').insert({ titulo, orden });
  if (error) {
    if (error.code === '23505') return fallo('Esa tarea ya está en la plantilla.');
    return fallo(error.message);
  }

  // Opcional: añadirla también a las fichas activas que ya existen.
  let anadidas = 0;
  if (formData.get('a_fichas_existentes') === 'si') {
    const [{ data: activos }, { data: yaLaTienen }] = await Promise.all([
      supabase.from('empleados').select('id').eq('estado', 'activo'),
      supabase.from('tareas_onboarding').select('empleado_id').eq('titulo', titulo),
    ]);
    const conTarea = new Set(((yaLaTienen ?? []) as { empleado_id: string }[]).map((t) => t.empleado_id));
    const filas = ((activos ?? []) as { id: string }[])
      .filter((e) => !conTarea.has(e.id))
      .map((e) => ({ empleado_id: e.id, titulo, orden }));
    if (filas.length) {
      const r = await supabase.from('tareas_onboarding').insert(filas);
      if (r.error) return fallo(`La tarea está en la plantilla, pero no se pudo añadir a las fichas: ${r.error.message}`);
      anadidas = filas.length;
    }
  }

  revalidarPlantilla();
  revalidarRrhh();
  return {
    ok: true,
    mensaje: anadidas ? `Tarea añadida a la plantilla y a ${anadidas} fichas.` : 'Tarea añadida a la plantilla.',
  };
}

/** Añade una tarea del primer día solo a la ficha de una persona. */
export async function anadirTareaEmpleado(formData: FormData): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);

  const empleadoId = texto(formData, 'empleado_id');
  const titulo = texto(formData, 'titulo');
  if (!empleadoId || !UUID.test(empleadoId)) return fallo('Falta la ficha.');
  if (!titulo || titulo.length < 3) return fallo('Escribe la tarea (al menos 3 letras).');
  if (titulo.length > 120) return fallo('La tarea es demasiado larga (máximo 120 caracteres).');

  const { data: ultima } = await supabase.from('tareas_onboarding').select('orden')
    .eq('empleado_id', empleadoId).order('orden', { ascending: false }).limit(1).maybeSingle();
  const orden = ((ultima as { orden: number } | null)?.orden ?? 0) + 1;

  const { error } = await supabase.from('tareas_onboarding').insert({ empleado_id: empleadoId, titulo, orden });
  if (error) return fallo(error.message);

  revalidarRrhh(empleadoId);
  revalidarPlantilla();
  return { ok: true, mensaje: 'Tarea añadida.' };
}

/** Activa o desactiva una tarea de la plantilla (las fijas no se pueden desactivar). */
export async function activarTareaPlantilla(id: string, activa: boolean): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);
  const { error } = await supabase.from('plantilla_onboarding').update({ activa }).eq('id', id);
  if (error) return fallo(error.message);
  revalidarPlantilla();
  return OK;
}

/** Sube o baja una tarea un puesto en la plantilla. */
export async function moverTareaPlantilla(id: string, direccion: 'subir' | 'bajar'): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);

  const { data, error } = await supabase.from('plantilla_onboarding').select('id, orden').order('orden');
  if (error) return fallo(error.message);
  const lista = (data ?? []) as { id: string; orden: number }[];

  const i = lista.findIndex((t) => t.id === id);
  const j = direccion === 'subir' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= lista.length) return OK;
  [lista[i], lista[j]] = [lista[j], lista[i]];

  // Se renumera 1, 2, 3… y solo se guardan las que cambian.
  for (const [posicion, tarea] of lista.entries()) {
    if (tarea.orden === posicion + 1) continue;
    const r = await supabase.from('plantilla_onboarding').update({ orden: posicion + 1 }).eq('id', tarea.id);
    if (r.error) return fallo(r.error.message);
  }
  revalidarPlantilla();
  return OK;
}

// ===========================================================================
// SELECCIÓN
// ===========================================================================
export async function guardarCandidato(formData: FormData): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const email = texto(formData, 'email');
  const puesto = texto(formData, 'puesto');
  if (!id || !UUID.test(id)) return fallo('Identificador no válido.');
  if (!nombre || !email || !puesto) return fallo('Nombre, email y puesto son obligatorios.');

  // El CV en PDF es obligatorio. La base de datos también lo exige (not null + check).
  const cv = texto(formData, 'cv_path');
  if (!cv) return fallo('Sube el CV en PDF: es obligatorio.');
  if (!rutaValida(cv, 'cvs', id) || !cv.toLowerCase().endsWith('.pdf')) {
    return fallo('El CV no se ha subido bien. Vuelve a elegirlo (solo PDF).');
  }
  // Se comprueba el tipo real del archivo subido, no solo su nombre.
  const carpeta = cv.slice(0, cv.lastIndexOf('/'));
  const nombreArchivo = cv.slice(cv.lastIndexOf('/') + 1);
  const { data: subidos } = await supabase.storage.from(BUCKET_RRHH).list(carpeta, { search: nombreArchivo });
  const tipo = (subidos?.find((a) => a.name === nombreArchivo)?.metadata as { mimetype?: string } | undefined)?.mimetype;
  if (tipo !== 'application/pdf') return fallo('El CV tiene que ser un PDF.');

  const { error } = await supabase.from('candidatos').upsert(
    {
      id,
      nombre,
      email: email.toLowerCase(),
      puesto,
      apellidos: texto(formData, 'apellidos'),
      telefono: texto(formData, 'telefono'),
      notas: texto(formData, 'notas'),
      cv_path: cv,
    },
    { onConflict: 'id' },
  );
  if (error) {
    if (error.message.includes('candidatos_cv_pdf')) return fallo('El CV tiene que ser un PDF.');
    if (error.code === '23514') return fallo('Revisa el formato del email.');
    return fallo(error.message);
  }

  revalidatePath('/rrhh/seleccion');
  return { ok: true, mensaje: 'Candidato guardado.' };
}

export async function cambiarEstadoCandidato(id: string, estado: EstadoCandidato): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);
  if (estado === 'contratado') return fallo('Para contratar usa el botón "Contratar".');

  const { error } = await supabase.from('candidatos').update({ estado }).eq('id', id);
  if (error) return fallo(error.message);

  revalidatePath('/rrhh/seleccion');
  revalidatePath('/rrhh');
  return OK;
}

/**
 * Contrata: la función de Postgres crea la ficha con el correo corporativo
 * (nombre.apellido@agussolve.com) y las tareas del primer día, en una transacción.
 * Después lleva a la ficha nueva.
 */
export async function contratarCandidato(formData: FormData): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);

  const candidato = texto(formData, 'candidato_id');
  if (!candidato) return fallo('Falta el candidato.');

  const { data, error } = await supabase.rpc('contratar_candidato', {
    p_candidato: candidato,
    p_puesto: texto(formData, 'puesto'),
    p_fecha_alta: texto(formData, 'fecha_alta') ?? hoyMadrid(),
  });
  if (error || !data) return fallo(error?.message ?? 'No se pudo contratar.');

  revalidarRrhh();
  redirect(`/rrhh/empleados/${data}`);
}

// ===========================================================================
// EVALUACIONES
// ===========================================================================
export async function guardarEvaluacion(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!admin || !perfil) return fallo(SOLO_ADMIN);

  const empleadoId = texto(formData, 'empleado_id');
  const [anio, trimestre] = (texto(formData, 'periodo') ?? '').split('-').map(Number);
  const puntuacion = numero(formData, 'puntuacion', 0);

  if (!empleadoId) return fallo('Elige a quién evalúas.');
  if (!anio || !trimestre) return fallo('Elige el trimestre.');
  if (puntuacion < 1 || puntuacion > 5) return fallo('Elige una nota del 1 al 5.');

  const { error } = await supabase.from('evaluaciones').upsert(
    {
      empleado_id: empleadoId,
      anio,
      trimestre,
      puntuacion,
      comentario: texto(formData, 'comentario'),
      evaluador_id: perfil.id,
    },
    { onConflict: 'empleado_id,anio,trimestre' },
  );
  if (error) return fallo(error.message);

  revalidarRrhh(empleadoId);
  return { ok: true, mensaje: 'Evaluación guardada.' };
}

// ===========================================================================
// NÓMINAS
// ===========================================================================
export async function subirNomina(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!admin || !perfil) return fallo(SOLO_ADMIN);

  const empleadoId = texto(formData, 'empleado_id');
  const [anio, mes] = (texto(formData, 'periodo') ?? '').split('-').map(Number);
  const pdf = texto(formData, 'pdf_path');
  const importe = texto(formData, 'importe_neto');

  if (!empleadoId) return fallo('Elige el empleado.');
  if (!anio || !mes) return fallo('Elige el mes.');
  if (!rutaValida(pdf, 'nominas', empleadoId)) return fallo('Sube el PDF de la nómina.');

  const { error } = await supabase.from('nominas').insert({
    empleado_id: empleadoId,
    anio,
    mes,
    pdf_path: pdf!,
    importe_neto: importe ? Number(importe.replace(',', '.')) : null,
    subida_por: perfil.id,
  });
  if (error) {
    if (error.code === '23505') return fallo('Ese empleado ya tiene la nómina de ese mes.');
    return fallo(error.message);
  }

  revalidarRrhh(empleadoId);
  return { ok: true, mensaje: 'Nómina subida.' };
}

/** La firma el propio trabajador. Fecha y autor los pone Postgres. */
export async function firmarNomina(
  nominaId: string,
  firmaPath: string,
  pdfFirmadoPath: string,
): Promise<Resultado> {
  const { supabase, miEmpleado } = await sesionRrhh();
  if (!miEmpleado) return fallo('Solo puede firmar la nómina su titular.');

  if (!rutaValida(firmaPath, 'firmas', miEmpleado.id) || !rutaValida(pdfFirmadoPath, 'firmas', miEmpleado.id)) {
    return fallo('La firma no se ha subido bien. Inténtalo de nuevo.');
  }

  const { data, error } = await supabase
    .from('nominas')
    .update({ firma_path: firmaPath, pdf_firmado_path: pdfFirmadoPath })
    .eq('id', nominaId)
    .eq('empleado_id', miEmpleado.id)
    .select('id');
  if (error) return fallo(error.message);
  if (!data?.length) return fallo('Esta nómina ya estaba firmada o no es tuya.');

  revalidarRrhh(miEmpleado.id);
  return { ok: true, mensaje: 'Nómina firmada.' };
}
