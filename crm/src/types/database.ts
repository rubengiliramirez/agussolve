/**
 * Tipos de la base de datos.
 *
 * Para regenerarlos automáticamente desde el esquema real:
 *   npx supabase gen types typescript --project-id <TU_ID> > src/types/database.ts
 */

export type EstadoOportunidad =
  | 'nuevo_lead'
  | 'en_contacto'
  | 'propuesta_enviada'
  | 'cerrado_ganado';

export interface Oportunidad {
  id: string;
  nombre: string;
  empresa: string;
  email: string;
  telefono: string | null;
  mensaje: string | null;
  estado: EstadoOportunidad;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface Database {
  public: {
    Tables: {
      oportunidades: {
        Row: Oportunidad;
        Insert: Omit<Oportunidad, 'id' | 'fecha_creacion' | 'fecha_actualizacion'> & {
          id?: string;
          estado?: EstadoOportunidad;
          fecha_creacion?: string;
          fecha_actualizacion?: string;
        };
        Update: Partial<Omit<Oportunidad, 'id'>>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
      estado_oportunidad: EstadoOportunidad;
    };
    CompositeTypes: { [_ in never]: never };
  };
}

/** Orden y metadatos de las 4 columnas del Kanban. */
export const COLUMNAS: ReadonlyArray<{
  estado: EstadoOportunidad;
  titulo: string;
  punto: string;
  chip: string;
}> = [
  {
    estado: 'nuevo_lead',
    titulo: 'Nuevo Lead',
    punto: 'bg-slate-400',
    chip: 'bg-surface-container text-on-surface',
  },
  {
    estado: 'en_contacto',
    titulo: 'En Contacto',
    punto: 'bg-brand-teal',
    chip: 'bg-secondary/10 text-secondary',
  },
  {
    estado: 'propuesta_enviada',
    titulo: 'Propuesta Enviada',
    punto: 'bg-primary-fixed-dim',
    chip: 'bg-primary-fixed text-on-primary-fixed',
  },
  {
    estado: 'cerrado_ganado',
    titulo: 'Cerrado / Ganado',
    punto: 'bg-brand-emerald',
    chip: 'bg-brand-emerald-tint text-brand-emerald',
  },
] as const;

export const ETIQUETAS_ESTADO: Record<EstadoOportunidad, string> = {
  nuevo_lead: 'Nuevo Lead',
  en_contacto: 'En Contacto',
  propuesta_enviada: 'Propuesta Enviada',
  cerrado_ganado: 'Cerrado / Ganado',
};

export const ESTADOS_VALIDOS = Object.keys(ETIQUETAS_ESTADO) as EstadoOportunidad[];

export function esEstadoValido(valor: unknown): valor is EstadoOportunidad {
  return typeof valor === 'string' && ESTADOS_VALIDOS.includes(valor as EstadoOportunidad);
}
