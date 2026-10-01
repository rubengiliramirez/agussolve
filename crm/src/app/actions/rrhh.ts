'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { hoyMadrid } from '@/lib/formato';
import { inicioHoyISO, sesionRrhh } from '@/lib/rrhh';
import { fallo, numero, OK, SOLO_ADMIN, texto, type Resultado } from '@/lib/sesion';
import type { EstadoCandidato, EstadoVacaciones, Fichaje } from '@/types/rrhh';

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
/** Ficha entrada o salida para uno mismo: alterna según el último fichaje de hoy. */
export async function fichar(): Promise<Resultado> {
  const { supabase, miEmpleado } = await sesionRrhh();
  if (!miEmpleado) return fallo('Tu cuenta no está vinculada a una ficha de empleado.');

  const { data } = await supabase
    .from('fichajes')
    .select('*')
    .eq('empleado_id', miEmpleado.id)
    .gte('momento', inicioHoyISO())
    .order('momento', { ascending: false })
    .limit(1);

  const ultimo = (data?.[0] ?? null) as Fichaje | null;
  const tipo = ultimo?.tipo === 'entrada' ? 'salida' : 'entrada';

  // La hora la pone la base de datos (trigger sellar_fichaje), no el navegador.
  const { error } = await supabase.from('fichajes').insert({ empleado_id: miEmpleado.id, tipo });
  if (error) return fallo(error.message);

  revalidarRrhh(miEmpleado.id);
  return { ok: true, mensaje: tipo === 'entrada' ? 'Entrada registrada.' : 'Salida registrada.' };
}

// ===========================================================================
// VACACIONES
// ===========================================================================
export async function solicitarVacaciones(formData: FormData): Promise<Resultado> {
  const { supabase, miEmpleado, admin } = await sesionRrhh();

  // Un admin puede registrarlas para cualquiera; el resto, solo para sí.
  const empleadoId = admin ? texto(formData, 'empleado_id') ?? miEmpleado?.id : miEmpleado?.id;
  if (!empleadoId) return fallo('Tu cuenta no está vinculada a una ficha de empleado.');

  const inicio = texto(formData, 'fecha_inicio');
  const fin = texto(formData, 'fecha_fin');
  if (!inicio || !fin) return fallo('Indica la fecha de inicio y la de fin.');
  if (fin < inicio) return fallo('La fecha de fin no puede ser anterior a la de inicio.');
  if (!admin && inicio < hoyMadrid()) return fallo('No se pueden pedir vacaciones en fechas pasadas.');

  const { error } = await supabase.from('vacaciones').insert({
    empleado_id: empleadoId,
    fecha_inicio: inicio,
    fecha_fin: fin,
    motivo: texto(formData, 'motivo'),
  });
  if (error) {
    if (error.code === '23514') return fallo('Revisa las fechas: como máximo 60 días seguidos.');
    return fallo(error.message);
  }

  revalidarRrhh(empleadoId);
  return { ok: true, mensaje: 'Solicitud enviada.' };
}

export async function cancelarVacaciones(id: string): Promise<Resultado> {
  const { supabase, miEmpleado } = await sesionRrhh();
  const { error } = await supabase.from('vacaciones').delete().eq('id', id).eq('estado', 'pendiente');
  if (error) return fallo(error.message);
  revalidarRrhh(miEmpleado?.id);
  return OK;
}

export async function revisarVacaciones(id: string, estado: EstadoVacaciones): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_ADMIN);
  if (estado !== 'aprobada' && estado !== 'rechazada') return fallo('Estado no válido.');

  const { data, error } = await supabase
    .from('vacaciones')
    .update({ estado })
    .eq('id', id)
    .select('empleado_id')
    .single();
  if (error) return fallo(error.message);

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

  const cv = texto(formData, 'cv_path');
  if (cv && !rutaValida(cv, 'cvs', id)) return fallo('El CV no se ha subido bien. Vuelve a elegirlo.');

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
 * (nombre.apellido@agussolve.com) y el check de inicio, en una transacción.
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
