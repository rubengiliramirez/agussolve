'use server';

import { revalidatePath } from 'next/cache';

import { hoyMadrid } from '@/lib/formato';
import { crearCuentaEmpleado, restablecerContrasena, type RolCuenta } from '@/lib/cuentas';
import { sesionRrhh } from '@/lib/rrhh';
import { fallo, numero, OK, SOLO_RRHH, texto, type Resultado } from '@/lib/sesion';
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
/** «Acceso al CRM» del formulario: con qué rol se crea la cuenta (o ninguna). */
function rolAcceso(formData: FormData): RolCuenta | null {
  const valor = texto(formData, 'acceso');
  return valor === 'comercial' ? 'comercial' : valor === 'ninguno' ? null : 'empleado';
}

/**
 * RRHH puede dar acceso de «empleado»; el de comercial solo lo da un
 * administrador. (La base de datos lo vuelve a comprobar en proteger_perfil.)
 */
const SOLO_ADMIN_COMERCIAL = 'Solo un administrador puede dar acceso de comercial. Elige «Solo su espacio de RRHH».';
function puedeDarAcceso(perfil: { rol: string } | null, rol: RolCuenta | null): boolean {
  return rol !== 'comercial' || perfil?.rol === 'admin';
}

/**
 * Crea o edita una ficha.
 * Al CREARLA: la base de datos genera el correo corporativo y, salvo que se
 * elija «Sin cuenta», se crea su cuenta de acceso con una contraseña temporal
 * que se enseña una sola vez.
 */
export async function guardarEmpleado(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!perfil) return fallo('Sesión caducada.');
  if (!admin) return fallo(SOLO_RRHH);

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const puesto = texto(formData, 'puesto');
  if (!id || !UUID.test(id)) return fallo('Identificador no válido.');
  if (!nombre || !puesto) return fallo('Nombre y puesto son obligatorios.');

  const foto = texto(formData, 'foto_path');
  if (foto && !rutaValida(foto, 'fotos', id)) return fallo('La foto no se ha subido bien. Vuelve a elegirla.');
  if (foto && !/\.(png|jpe?g|webp)$/i.test(foto)) return fallo('La foto tiene que ser PNG, JPG o WebP.');

  const datos = {
    nombre,
    puesto,
    apellidos: texto(formData, 'apellidos'),
    departamento: texto(formData, 'departamento'),
    email_personal: texto(formData, 'email_personal')?.toLowerCase() ?? null,
    telefono: texto(formData, 'telefono'),
    fecha_alta: texto(formData, 'fecha_alta') ?? hoyMadrid(),
    dias_vacaciones: Math.min(60, Math.max(0, numero(formData, 'dias_vacaciones', 22))),
    foto_path: foto,
    notas: texto(formData, 'notas'),
  };

  const { data: existente } = await supabase.from('empleados').select('id').eq('id', id).maybeSingle();

  // ---------------------------------------------------------------- editar
  if (existente) {
    const { error } = await supabase.from('empleados').update({
      ...datos,
      estado: (texto(formData, 'estado') === 'baja' ? 'baja' : 'activo') as 'activo' | 'baja',
      perfil_id: texto(formData, 'perfil_id'),
    }).eq('id', id);
    if (error) {
      if (error.code === '23505') return fallo('Esa cuenta del CRM ya está enlazada a otra ficha.');
      return fallo(error.message);
    }
    revalidarRrhh(id);
    return { ok: true, mensaje: 'Ficha guardada.' };
  }

  // ---------------------------------------------------------------- crear
  if (!puedeDarAcceso(perfil, rolAcceso(formData))) return fallo(SOLO_ADMIN_COMERCIAL);
  // El correo corporativo no se envía: lo genera la base de datos.
  const { data: nueva, error } = await supabase.from('empleados')
    .insert({ id, ...datos })
    .select('id, nombre, apellidos, email_corporativo')
    .single();
  if (error || !nueva) return fallo(error?.message ?? 'No se pudo crear la ficha.');
  revalidarRrhh(id);

  const rol = rolAcceso(formData);
  if (!rol) return { ok: true, mensaje: 'Ficha creada sin cuenta de acceso.' };

  const cuenta = await crearCuentaEmpleado(supabase, nueva, rol);
  revalidarRrhh(id);
  return cuenta.ok
    ? { ok: true, credenciales: cuenta.credenciales, href: `/rrhh/empleados/${id}` }
    : { ok: true, aviso: `Ficha creada, pero sin cuenta: ${cuenta.error} Puedes crearla después desde su ficha.`, href: `/rrhh/empleados/${id}` };
}

/** Crea la cuenta de acceso de una ficha que todavía no tiene. */
export async function crearCuentaFicha(empleadoId: string, rol: RolCuenta): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);
  if (!puedeDarAcceso(perfil, rol)) return fallo(SOLO_ADMIN_COMERCIAL);
  const { data: e } = await supabase.from('empleados')
    .select('id, nombre, apellidos, email_corporativo, perfil_id').eq('id', empleadoId).maybeSingle();
  if (!e) return fallo('La ficha no existe.');
  if ((e as { perfil_id: string | null }).perfil_id) return fallo('Esta ficha ya tiene cuenta. Usa «Restablecer contraseña».');

  const cuenta = await crearCuentaEmpleado(supabase, e as { id: string; nombre: string; apellidos: string | null; email_corporativo: string | null }, rol === 'comercial' ? 'comercial' : 'empleado');
  revalidarRrhh(empleadoId);
  return cuenta.ok ? { ok: true, credenciales: cuenta.credenciales } : fallo(cuenta.error);
}

/** Nueva contraseña temporal para la cuenta enlazada a una ficha. */
export async function restablecerContrasenaFicha(empleadoId: string): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);
  const { data } = await supabase.from('empleados')
    .select('perfil_id, perfiles:perfil_id(email, rol)').eq('id', empleadoId).maybeSingle();
  const fila = data as { perfil_id: string | null; perfiles: { email: string; rol: string } | null } | null;
  if (!fila?.perfil_id || !fila.perfiles) return fallo('Esta ficha no tiene cuenta todavía.');
  // RRHH solo restablece cuentas de empleado; las demás, un administrador.
  if (perfil?.rol !== 'admin' && fila.perfiles.rol !== 'empleado') {
    return fallo('Esta cuenta no es solo de RRHH: su contraseña la restablece un administrador.');
  }

  const r = await restablecerContrasena(fila.perfil_id, fila.perfiles.email, fila.perfiles.rol);
  return r.ok ? { ok: true, credenciales: r.credenciales } : fallo(r.error);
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
  if (!admin) return fallo(SOLO_RRHH);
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
  if (!admin) return fallo(SOLO_RRHH);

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

type ClienteSupabase = Awaited<ReturnType<typeof sesionRrhh>>['supabase'];

/** Siguiente número de orden de la plantilla. */
async function siguienteOrdenPlantilla(supabase: ClienteSupabase): Promise<number> {
  const { data } = await supabase
    .from('plantilla_onboarding').select('orden').order('orden', { ascending: false }).limit(1).maybeSingle();
  return ((data as { orden: number } | null)?.orden ?? 0) + 1;
}

/** Valida el texto de una tarea. Devuelve el error o null si está bien. */
function errorTitulo(titulo: string): string | null {
  if (titulo.length < 3) return 'Escribe la tarea (al menos 3 letras).';
  if (titulo.length > 120) return 'La tarea es demasiado larga (máximo 120 caracteres).';
  return null;
}

/**
 * Añade una tarea al final de la plantilla. La recibirán las fichas que se
 * creen a partir de ahora; a las que ya existen se añade desde cada ficha.
 */
export async function anadirTareaPlantilla(formData: FormData): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);

  const titulo = texto(formData, 'titulo') ?? '';
  const malo = errorTitulo(titulo);
  if (malo) return fallo(malo);

  const orden = await siguienteOrdenPlantilla(supabase);
  const { error } = await supabase.from('plantilla_onboarding').insert({ titulo, orden });
  if (error) {
    if (error.code === '23505') return fallo('Esa tarea ya está en la plantilla.');
    return fallo(error.message);
  }
  revalidarPlantilla();
  return { ok: true, mensaje: 'Tarea añadida a la plantilla.' };
}

/** Quita una tarea de la plantilla (las obligatorias no: lo impide la base de datos). */
export async function eliminarTareaPlantilla(id: string): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);
  const { error } = await supabase.from('plantilla_onboarding').delete().eq('id', id);
  if (error) return fallo(error.message);
  revalidarPlantilla();
  return OK;
}

/**
 * Añade tareas del primer día a la ficha de una persona:
 *  - las que se marquen de la plantilla (las que todavía no tiene), y/o
 *  - una nueva escrita a mano, que opcionalmente se guarda en la plantilla
 *    (solo para las fichas que se creen después).
 */
export async function anadirTareaEmpleado(formData: FormData): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);

  const empleadoId = texto(formData, 'empleado_id');
  if (!empleadoId || !UUID.test(empleadoId)) return fallo('Falta la ficha.');

  const idsPlantilla = formData.getAll('de_plantilla').map(String).filter((id) => UUID.test(id));
  const nueva = texto(formData, 'titulo');
  const guardarEnPlantilla = formData.get('guardar_en_plantilla') === 'si';
  if (idsPlantilla.length === 0 && !nueva) return fallo('Marca alguna tarea de la plantilla o escribe una nueva.');
  if (nueva) {
    const malo = errorTitulo(nueva);
    if (malo) return fallo(malo);
  }

  // Títulos que se van a añadir (sin repetir los que ya tiene la ficha).
  const [{ data: dePlantilla }, { data: suyas }] = await Promise.all([
    idsPlantilla.length
      ? supabase.from('plantilla_onboarding').select('titulo').in('id', idsPlantilla).order('orden')
      : Promise.resolve({ data: [] }),
    supabase.from('tareas_onboarding').select('titulo, orden').eq('empleado_id', empleadoId),
  ]);
  const lista = (suyas ?? []) as { titulo: string; orden: number }[];
  const yaTiene = new Set(lista.map((t) => t.titulo.toLowerCase()));
  const titulos = [...((dePlantilla ?? []) as { titulo: string }[]).map((p) => p.titulo), ...(nueva ? [nueva] : [])]
    .filter((t, i, todos) => !yaTiene.has(t.toLowerCase()) && todos.indexOf(t) === i);
  if (titulos.length === 0) return fallo('Esta ficha ya tiene esas tareas.');

  let orden = Math.max(0, ...lista.map((t) => t.orden));
  const filas = titulos.map((titulo) => ({ empleado_id: empleadoId, titulo, orden: ++orden }));
  const { error } = await supabase.from('tareas_onboarding').insert(filas);
  if (error) return fallo(error.message);

  // La nueva, también en la plantilla (solo para fichas futuras).
  let enPlantilla = false;
  if (nueva && guardarEnPlantilla) {
    const r = await supabase.from('plantilla_onboarding').insert({ titulo: nueva, orden: await siguienteOrdenPlantilla(supabase) });
    if (r.error && r.error.code !== '23505') {   // 23505: ya estaba en la plantilla
      return fallo(`Se añadió a la ficha, pero no a la plantilla: ${r.error.message}`);
    }
    enPlantilla = true;
  }

  revalidarRrhh(empleadoId);
  revalidarPlantilla();
  const n = titulos.length;
  return {
    ok: true,
    mensaje: `${n === 1 ? 'Tarea añadida' : `${n} tareas añadidas`}${enPlantilla ? ' (y guardada en la plantilla)' : ''}.`,
  };
}

/** Quita una tarea de una ficha (las obligatorias no: lo impide la base de datos). */
export async function quitarTareaEmpleado(id: string): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);
  const { data, error } = await supabase.from('tareas_onboarding').delete().eq('id', id).select('empleado_id');
  if (error) return fallo(error.message);
  revalidarRrhh((data?.[0] as { empleado_id: string } | undefined)?.empleado_id);
  revalidarPlantilla();
  return OK;
}

/** Activa o desactiva una tarea de la plantilla (las fijas no se pueden desactivar). */
export async function activarTareaPlantilla(id: string, activa: boolean): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);
  const { error } = await supabase.from('plantilla_onboarding').update({ activa }).eq('id', id);
  if (error) return fallo(error.message);
  revalidarPlantilla();
  return OK;
}

/** Sube o baja una tarea un puesto en la plantilla. */
export async function moverTareaPlantilla(id: string, direccion: 'subir' | 'bajar'): Promise<Resultado> {
  const { supabase, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);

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
  if (!admin) return fallo(SOLO_RRHH);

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
  if (!admin) return fallo(SOLO_RRHH);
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
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!admin) return fallo(SOLO_RRHH);
  if (!puedeDarAcceso(perfil, rolAcceso(formData))) return fallo(SOLO_ADMIN_COMERCIAL);

  const candidato = texto(formData, 'candidato_id');
  if (!candidato) return fallo('Falta el candidato.');

  const { data, error } = await supabase.rpc('contratar_candidato', {
    p_candidato: candidato,
    p_puesto: texto(formData, 'puesto'),
    p_fecha_alta: texto(formData, 'fecha_alta') ?? hoyMadrid(),
  });
  if (error || !data) return fallo(error?.message ?? 'No se pudo contratar.');
  revalidarRrhh();

  // Cuenta de acceso con el correo corporativo que ha generado la función.
  const empleadoId = data as string;
  const href = `/rrhh/empleados/${empleadoId}`;
  const rol = rolAcceso(formData);
  const { data: e } = await supabase.from('empleados')
    .select('id, nombre, apellidos, email_corporativo, perfil_id').eq('id', empleadoId).single();
  const ficha = e as { id: string; nombre: string; apellidos: string | null; email_corporativo: string | null; perfil_id: string | null };
  if (ficha.perfil_id) return { ok: true, href, mensaje: '✓ Contratado. Su ficha se ha enlazado a la cuenta del CRM que ya tenía.' };
  if (!rol) return { ok: true, href, mensaje: '✓ Contratado. La ficha no tiene cuenta de acceso: puedes crearla desde ella.' };

  const cuenta = await crearCuentaEmpleado(supabase, ficha, rol);
  revalidarRrhh(empleadoId);
  return cuenta.ok
    ? { ok: true, credenciales: cuenta.credenciales, href }
    : { ok: true, aviso: `Contratado, pero sin cuenta: ${cuenta.error} Puedes crearla desde su ficha.`, href };
}

// ===========================================================================
// EVALUACIONES
// ===========================================================================
/**
 * Guarda la evaluación de un trimestre. Si ya había una, hay que confirmar la
 * sustitución: la anterior pasa a evaluaciones_historial (lo hace un trigger).
 * La nota, el comentario y «nadie se evalúa a sí mismo» los comprueba la base de datos.
 */
export async function guardarEvaluacion(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, admin, miEmpleado } = await sesionRrhh();
  if (!admin || !perfil) return fallo(SOLO_RRHH);

  const empleadoId = texto(formData, 'empleado_id');
  const [anio, trimestre] = (texto(formData, 'periodo') ?? '').split('-').map(Number);
  const puntuacion = numero(formData, 'puntuacion', 0);
  const comentario = texto(formData, 'comentario') ?? '';

  if (!empleadoId) return fallo('Elige a quién evalúas.');
  if (empleadoId === miEmpleado?.id) return fallo('No puedes evaluarte a ti mismo: tu evaluación la hace otra persona de RRHH.');
  if (!anio || !trimestre) return fallo('Elige el trimestre.');
  if (puntuacion < 1 || puntuacion > 5) return fallo('Elige una nota del 1 al 5.');
  if (comentario.length < 10) return fallo('Escribe un comentario de al menos 10 caracteres: qué ha ido bien y qué mejorar.');

  const { data: anterior } = await supabase.from('evaluaciones').select('id, puntuacion')
    .eq('empleado_id', empleadoId).eq('anio', anio).eq('trimestre', trimestre).maybeSingle();

  if (anterior && formData.get('confirmar_sustitucion') !== 'si') {
    return fallo(`Ya hay una evaluación del T${trimestre} ${anio} (nota ${(anterior as { puntuacion: number }).puntuacion}). `
      + 'Marca «Sí, sustituirla» para guardar la nueva; la anterior pasará al historial.');
  }

  const { error } = anterior
    ? await supabase.from('evaluaciones').update({ puntuacion, comentario }).eq('id', (anterior as { id: string }).id)
    : await supabase.from('evaluaciones').insert({ empleado_id: empleadoId, anio, trimestre, puntuacion, comentario });
  if (error) {
    if (error.message.includes('evaluaciones_comentario_obligatorio')) return fallo('El comentario tiene que tener entre 10 y 2.000 caracteres.');
    return fallo(error.message);
  }

  revalidarRrhh(empleadoId);
  return { ok: true, mensaje: anterior ? 'Evaluación sustituida. La anterior está en el historial.' : 'Evaluación guardada.' };
}

// ===========================================================================
// NÓMINAS
// ===========================================================================
export async function subirNomina(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, admin } = await sesionRrhh();
  if (!admin || !perfil) return fallo(SOLO_RRHH);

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
