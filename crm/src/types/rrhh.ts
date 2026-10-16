/** Tipos y etiquetas del módulo de Recursos Humanos (migración 005). */

export type EstadoEmpleado = 'activo' | 'baja';
export type EstadoVacaciones = 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada';
export type EstadoCandidato = 'recibido' | 'entrevista' | 'prueba' | 'oferta' | 'contratado' | 'descartado';

export interface Empleado {
  id: string;
  perfil_id: string | null;
  nombre: string;
  apellidos: string | null;
  puesto: string;
  departamento: string | null;
  email_corporativo: string | null;
  email_personal: string | null;
  telefono: string | null;
  foto_path: string | null;
  fecha_alta: string;
  estado: EstadoEmpleado;
  dias_vacaciones: number;
  candidato_id: string | null;
  /** CV que trajo de Selección al contratarle. */
  cv_path?: string | null;
  notas: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

/** Una jornada: entrada y salida (null mientras está abierta). */
export interface Fichaje {
  id: string;
  empleado_id: string;
  entrada: string;
  salida: string | null;
  registrado_por: string | null;
}

export interface Vacaciones {
  id: string;
  empleado_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias: number;
  motivo: string | null;
  estado: EstadoVacaciones;
  revisado_por: string | null;
  revisado_en: string | null;
  comentario_revision: string | null;
  fecha_creacion: string;
}

/** Festivo de Aragón o local de Zaragoza: no cuenta como día de vacaciones. */
export interface Festivo {
  fecha: string;
  nombre: string;
  ambito: 'autonomico' | 'local';
}

export interface TareaOnboarding {
  id: string;
  empleado_id: string;
  titulo: string;
  orden: number;
  completada: boolean;
  completada_en: string | null;
  completada_por: string | null;
  /** Obligatoria (de las fijas de la plantilla): no se puede quitar. */
  fija: boolean;
  /** Quién la marcó (solo si la consulta lo pide con el join). */
  perfiles?: { nombre_completo: string } | null;
}

export interface PlantillaOnboarding {
  id: string;
  titulo: string;
  orden: number;
  activa: boolean;
  /** «Entregar el portátil» y «Crear el correo corporativo»: no se pueden quitar. */
  fija: boolean;
}

export interface Candidato {
  id: string;
  nombre: string;
  apellidos: string | null;
  email: string;
  telefono: string | null;
  puesto: string;
  /** Obligatorio: cvs/<id>/<archivo>.pdf */
  cv_path: string;
  estado: EstadoCandidato;
  notas: string | null;
  empleado_id: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

/** Un cambio de fase de un candidato (lo apunta la base de datos). */
export interface CambioFase {
  id: string;
  candidato_id: string;
  fase_anterior: EstadoCandidato | null;
  fase_nueva: EstadoCandidato;
  hecho_por: string | null;
  hecho_en: string;
  perfiles?: { nombre_completo: string } | null;
}

export interface Evaluacion {
  id: string;
  empleado_id: string;
  anio: number;
  trimestre: number;
  puntuacion: number;
  comentario: string;
  evaluador_id: string | null;
  fecha_creacion: string;
  /** Última vez que se cambió (null si nunca). */
  fecha_actualizacion: string | null;
}

/** Versión anterior de una evaluación que se cambió. */
export interface EvaluacionHistorial {
  id: string;
  evaluacion_id: string;
  empleado_id: string;
  anio: number;
  trimestre: number;
  puntuacion: number;
  comentario: string;
  evaluador_id: string | null;
  cambiada_por: string | null;
  cambiada_en: string;
}

/** Evaluaciones que ya existen, por "empleadoId|anio-trimestre" (para avisar antes de sustituir). */
export type EvaluacionesExistentes = Record<string, { puntuacion: number }>;

export interface Nomina {
  id: string;
  empleado_id: string;
  anio: number;
  mes: number;
  importe_neto: number | null;
  pdf_path: string;
  subida_por: string | null;
  fecha_subida: string;
  firma_path: string | null;
  pdf_firmado_path: string | null;
  firmada_en: string | null;
  firmada_por: string | null;
}

export const BUCKET_RRHH = 'rrhh';

export const ETIQUETAS_CANDIDATO: Record<EstadoCandidato, string> = {
  recibido: 'CV recibido',
  entrevista: 'Entrevista',
  prueba: 'Prueba técnica',
  oferta: 'Oferta',
  contratado: 'Contratado',
  descartado: 'Descartado',
};

/** Columnas del tablero de selección, en orden. */
export const FASES_SELECCION: EstadoCandidato[] = [
  'recibido', 'entrevista', 'prueba', 'oferta', 'contratado', 'descartado',
];

export const ETIQUETAS_VACACIONES: Record<EstadoVacaciones, string> = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
};

export const TONO_VACACIONES: Record<EstadoVacaciones, string> = {
  pendiente: 'bg-surface-container-highest text-on-surface-variant',
  aprobada: 'bg-brand-emerald-tint text-on-secondary-fixed-variant',
  rechazada: 'bg-error-container text-on-error-container',
  cancelada: 'bg-surface-container text-on-surface-variant',
};

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function nombreCompleto(e: { nombre: string; apellidos: string | null }): string {
  return `${e.nombre} ${e.apellidos ?? ''}`.trim();
}
