import type {
  AgenteConversacion, AgenteMensaje, AgenteRegistro, CorreoEntrante, PuntuacionLead,
} from '@/types/agente';
import type {
  Cobro, Consumo, DatosEmisor, EslabonCadena, Factura, FacturaLinea, FacturaRecibida, FacturaVista,
  MovimientoBanco, Proveedor, RecordatorioCobro, SerieFactura, Suscripcion,
} from '@/types/facturacion';
import type {
  Candidato, Empleado, Evaluacion, Festivo, Fichaje, Nomina, PlantillaOnboarding, TareaOnboarding, Vacaciones,
} from '@/types/rrhh';
import type {
  Aceptacion, FormaPago, Periodicidad, PedidoVenta, PedidoVista, Presupuesto, PresupuestoLinea,
  PresupuestoVista, TipoImpuesto, TipoProducto,
} from '@/types/ventas';

/**
 * Tipos del modelo de datos de AgusSolve CRM.
 *
 * Para regenerarlos desde el esquema real:
 *   npx supabase gen types typescript --project-id <TU_ID> > src/types/database.ts
 */

// ---------------------------------------------------------------- Enumerados
export type EstadoOportunidad =
  | 'nuevo_lead'
  | 'en_contacto'
  | 'propuesta_enviada'
  | 'negociacion'
  | 'cerrado_ganado'
  | 'cerrado_perdido';

export type RolUsuario = 'admin' | 'comercial' | 'administracion' | 'rrhh' | 'empleado';
export type TipoInteraccion = 'llamada' | 'email' | 'reunion' | 'whatsapp' | 'nota' | 'formulario_web';
export type TipoTarea = 'llamada' | 'email' | 'reunion' | 'seguimiento' | 'otro';
export type EstadoTarea = 'pendiente' | 'completada' | 'cancelada';
export type Prioridad = 'baja' | 'media' | 'alta';
export type CanalMensaje = 'email' | 'whatsapp';
export type EventoAutomatizacion =
  | 'lead_creado' | 'estado_cambiado' | 'oportunidad_ganada' | 'oportunidad_perdida';
export type AccionAutomatizacion = 'enviar_email' | 'crear_tarea' | 'registrar_interaccion';

// ------------------------------------------------------------------- Filas
export interface Perfil {
  id: string;
  nombre_completo: string;
  email: string;
  rol: RolUsuario;
  telefono: string | null;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface Empresa {
  id: string;
  nombre: string;
  cif: string | null;
  sector: string | null;
  sitio_web: string | null;
  telefono: string | null;
  direccion: string | null;
  ciudad: string | null;
  pais: string | null;
  num_empleados: number | null;
  notas: string | null;
  codigo_postal?: string | null;
  provincia?: string | null;
  email_facturacion?: string | null;
  dias_pago?: number;
  forma_pago_habitual?: FormaPago;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface Contacto {
  id: string;
  empresa_id: string | null;
  nombre: string;
  apellidos: string | null;
  cargo: string | null;
  email: string;
  telefono: string | null;
  movil: string | null;
  linkedin: string | null;
  es_principal: boolean;
  origen: string | null;
  notas: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface Servicio {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio_base: number;
  activo: boolean;
  fecha_creacion: string;
  /** Desde la migración 015 el catálogo es también el de Ventas («Productos»). */
  codigo?: string | null;
  tipo?: TipoProducto;
  unidad?: string;
  tipo_impuesto_id?: string;
  periodicidad?: Periodicidad | null;
}

export interface Oportunidad {
  id: string;
  titulo: string | null;
  nombre: string;
  empresa: string;
  email: string;
  telefono: string | null;
  mensaje: string | null;
  estado: EstadoOportunidad;
  empresa_id: string | null;
  contacto_id: string | null;
  asignado_a: string | null;
  valor_estimado: number;
  valor_ponderado: number;
  probabilidad: number;
  prioridad: Prioridad;
  fecha_cierre_prevista: string | null;
  fecha_cierre_real: string | null;
  motivo_perdida: string | null;
  /** 'web' si entró por el formulario de la landing, 'crm' si la dio de alta el equipo. */
  origen?: 'web' | 'crm';
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface Interaccion {
  id: string;
  contacto_id: string | null;
  empresa_id: string | null;
  oportunidad_id: string | null;
  tipo: TipoInteraccion;
  asunto: string;
  descripcion: string | null;
  duracion_minutos: number | null;
  fecha: string;
  creado_por: string | null;
  fecha_creacion: string;
  presupuesto_id?: string | null;
  factura_id?: string | null;
}

export interface Tarea {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: TipoTarea;
  prioridad: Prioridad;
  estado: EstadoTarea;
  fecha_vencimiento: string;
  completada_en: string | null;
  asignado_a: string | null;
  contacto_id: string | null;
  empresa_id: string | null;
  oportunidad_id: string | null;
  creado_por: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
  presupuesto_id?: string | null;
  factura_id?: string | null;
  duracion_minutos?: number | null;
}

export interface PlantillaMensaje {
  id: string;
  nombre: string;
  canal: CanalMensaje;
  asunto: string | null;
  cuerpo: string;
  activa: boolean;
  fecha_creacion: string;
}

export interface ReglaAutomatizacion {
  id: string;
  nombre: string;
  descripcion: string | null;
  evento: EventoAutomatizacion;
  estado_destino: EstadoOportunidad | null;
  accion: AccionAutomatizacion;
  plantilla_id: string | null;
  parametros: Record<string, unknown>;
  activa: boolean;
  fecha_creacion: string;
}

export interface RegistroAutomatizacion {
  id: string;
  regla_id: string | null;
  oportunidad_id: string | null;
  resultado: 'exito' | 'error' | 'omitido';
  detalle: string | null;
  fecha: string;
}

// ------------------------------------------------------- Filas con relaciones
export type OportunidadConRelaciones = Oportunidad & {
  empresas: Pick<Empresa, 'id' | 'nombre' | 'sector'> | null;
  contactos: Pick<Contacto, 'id' | 'nombre' | 'apellidos' | 'email' | 'telefono'> | null;
  perfiles: Pick<Perfil, 'id' | 'nombre_completo'> | null;
};

export type TareaConRelaciones = Tarea & {
  perfiles: Pick<Perfil, 'id' | 'nombre_completo'> | null;
  oportunidades: Pick<Oportunidad, 'id' | 'titulo' | 'empresa'> | null;
  contactos: Pick<Contacto, 'id' | 'nombre' | 'email'> | null;
};

export type ContactoConEmpresa = Contacto & {
  empresas: Pick<Empresa, 'id' | 'nombre' | 'sector'> | null;
};

export type InteraccionConAutor = Interaccion & {
  perfiles: Pick<Perfil, 'id' | 'nombre_completo'> | null;
};

// ----------------------------------------------------------------- Vistas
export interface ResumenPipeline {
  estado: EstadoOportunidad;
  num_oportunidades: number;
  valor_total: number;
  valor_ponderado: number;
  probabilidad_media: number;
}

export interface RendimientoComercial {
  perfil_id: string;
  nombre_completo: string;
  email: string;
  oportunidades_totales: number;
  ganadas: number;
  perdidas: number;
  ingresos_cerrados: number;
  prevision_pipeline: number;
  tareas_pendientes: number;
}

export interface EvolucionMensual {
  mes: string;
  leads_entrantes: number;
  ganadas: number;
  ingresos: number;
}

// ------------------------------------------------------ Metadatos de la UI
export const COLUMNAS_PIPELINE: ReadonlyArray<{
  estado: EstadoOportunidad;
  titulo: string;
  punto: string;
  chip: string;
}> = [
  { estado: 'nuevo_lead',        titulo: 'Nuevo Lead',        punto: 'bg-slate-400',        chip: 'bg-surface-container text-on-surface' },
  { estado: 'en_contacto',       titulo: 'En Contacto',       punto: 'bg-brand-teal',       chip: 'bg-secondary/10 text-secondary' },
  { estado: 'propuesta_enviada', titulo: 'Propuesta Enviada', punto: 'bg-primary-fixed-dim', chip: 'bg-primary-fixed text-on-primary-fixed' },
  { estado: 'negociacion',       titulo: 'Negociación',       punto: 'bg-amber-400',        chip: 'bg-amber-100 text-amber-800' },
  { estado: 'cerrado_ganado',    titulo: 'Cerrado / Ganado',  punto: 'bg-brand-emerald',    chip: 'bg-brand-emerald-tint text-brand-emerald' },
  { estado: 'cerrado_perdido',   titulo: 'Cerrado / Perdido', punto: 'bg-error',            chip: 'bg-error-container text-on-error-container' },
] as const;

export const ETIQUETAS_ESTADO: Record<EstadoOportunidad, string> = {
  nuevo_lead: 'Nuevo Lead',
  en_contacto: 'En Contacto',
  propuesta_enviada: 'Propuesta Enviada',
  negociacion: 'Negociación',
  cerrado_ganado: 'Cerrado / Ganado',
  cerrado_perdido: 'Cerrado / Perdido',
};

/**
 * Versión corta para el chip de la tarjeta del Kanban.
 * La columna ya indica la fase, así que ahí sobra repetir el nombre largo:
 * "Propuesta Enviada" partía en dos líneas y descuadraba la cabecera.
 */
export const ETIQUETAS_ESTADO_CORTAS: Record<EstadoOportunidad, string> = {
  nuevo_lead: 'Nuevo',
  en_contacto: 'Contacto',
  propuesta_enviada: 'Propuesta',
  negociacion: 'Negociación',
  cerrado_ganado: 'Ganado',
  cerrado_perdido: 'Perdido',
};

export const ETIQUETAS_INTERACCION: Record<TipoInteraccion, string> = {
  llamada: 'Llamada',
  email: 'Email',
  reunion: 'Reunión',
  whatsapp: 'WhatsApp',
  nota: 'Nota',
  formulario_web: 'Formulario web',
};

export const ETIQUETAS_TAREA: Record<TipoTarea, string> = {
  llamada: 'Llamada',
  email: 'Email',
  reunion: 'Reunión',
  seguimiento: 'Seguimiento',
  otro: 'Otro',
};

export const ETIQUETAS_PRIORIDAD: Record<Prioridad, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
};

export const ESTADOS_VALIDOS = Object.keys(ETIQUETAS_ESTADO) as EstadoOportunidad[];
export const FASES_ABIERTAS: EstadoOportunidad[] = [
  'nuevo_lead', 'en_contacto', 'propuesta_enviada', 'negociacion',
];

export function esEstadoValido(valor: unknown): valor is EstadoOportunidad {
  return typeof valor === 'string' && ESTADOS_VALIDOS.includes(valor as EstadoOportunidad);
}

/** Probabilidad sugerida por fase, para prerellenar al mover una tarjeta. */
export const PROBABILIDAD_POR_FASE: Record<EstadoOportunidad, number> = {
  nuevo_lead: 10,
  en_contacto: 25,
  propuesta_enviada: 50,
  negociacion: 75,
  cerrado_ganado: 100,
  cerrado_perdido: 0,
};

// ------------------------------------------------------- Esquema de Supabase
type Tabla<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      perfiles: Tabla<Perfil>;
      empresas: Tabla<Empresa>;
      contactos: Tabla<Contacto>;
      servicios: Tabla<Servicio>;
      oportunidades: Tabla<Oportunidad>;
      oportunidad_servicios: Tabla<{
        oportunidad_id: string;
        servicio_id: string;
        cantidad: number;
        precio_unitario: number;
      }>;
      interacciones: Tabla<Interaccion>;
      tareas: Tabla<Tarea>;
      plantillas_mensaje: Tabla<PlantillaMensaje>;
      reglas_automatizacion: Tabla<ReglaAutomatizacion>;
      registro_automatizaciones: Tabla<RegistroAutomatizacion>;
      // Recursos Humanos
      empleados: Tabla<Empleado>;
      fichajes: Tabla<Fichaje>;
      festivos: Tabla<Festivo>;
      vacaciones: Tabla<Vacaciones>;
      plantilla_onboarding: Tabla<PlantillaOnboarding>;
      tareas_onboarding: Tabla<TareaOnboarding>;
      candidatos: Tabla<Candidato>;
      evaluaciones: Tabla<Evaluacion>;
      nominas: Tabla<Nomina>;
      // Ventas
      tipos_impuesto: Tabla<TipoImpuesto>;
      presupuestos: Tabla<Presupuesto>;
      presupuesto_lineas: Tabla<PresupuestoLinea>;
      aceptaciones: Tabla<Aceptacion>;
      pedidos_venta: Tabla<PedidoVenta>;
      // Facturación y finanzas
      datos_emisor: Tabla<DatosEmisor>;
      series_factura: Tabla<SerieFactura>;
      facturas: Tabla<Factura>;
      factura_lineas: Tabla<FacturaLinea>;
      suscripciones: Tabla<Suscripcion>;
      consumos: Tabla<Consumo>;
      cobros: Tabla<Cobro>;
      movimientos_banco: Tabla<MovimientoBanco>;
      recordatorios_cobro: Tabla<RecordatorioCobro>;
      proveedores: Tabla<Proveedor>;
      facturas_recibidas: Tabla<FacturaRecibida>;
      // Asistente IA
      agente_conversaciones: Tabla<AgenteConversacion>;
      agente_mensajes: Tabla<AgenteMensaje>;
      agente_registros: Tabla<AgenteRegistro>;
      correos_entrantes: Tabla<CorreoEntrante>;
      puntuaciones_lead: Tabla<PuntuacionLead>;
    };
    Views: {
      vista_resumen_pipeline: { Row: ResumenPipeline };
      vista_rendimiento_comercial: { Row: RendimientoComercial };
      vista_evolucion_mensual: { Row: EvolucionMensual };
      vista_presupuestos: { Row: PresupuestoVista };
      vista_pedidos: { Row: PedidoVista };
      vista_facturas: { Row: FacturaVista };
      // Informes (migración 019)
      vista_informe_facturas: {
        Row: {
          id: string; codigo: string; tipo: string; fecha_expedicion: string; mes: string; anio: number; trimestre: number;
          empresa_id: string; empresa_nombre: string; comercial_id: string | null; comercial_nombre: string | null;
          base_imponible: number; cuota_impuestos: number; total: number; importe_cobrado: number;
        };
      };
      vista_informe_embudo: {
        Row: {
          id: string; numero: string | null; fecha_emision: string; anio: number; comercial_id: string | null; comercial_nombre: string | null;
          estado: string; total: number; enviado: boolean; aceptado: boolean; facturado: number; cobrado: number;
        };
      };
      vista_antiguedad_deuda: {
        Row: {
          id: string; codigo: string; empresa_id: string; empresa_nombre: string; fecha_vencimiento: string;
          pendiente: number; dias: number; tramo: 'al_dia' | '1_30' | '31_60' | '61_90' | 'mas_90';
        };
      };
      vista_iva_trimestral: {
        Row: { tipo: 'repercutido' | 'soportado'; anio: number; trimestre: number; porcentaje: number | null; base: number; cuota: number; retencion: number };
      };
      vista_sugerencias_conciliacion: {
        Row: {
          movimiento_id: string; fecha: string; concepto: string; importe: number;
          factura_id: string; codigo: string; empresa_nombre: string; pendiente: number; puntuacion: number;
        };
      };
    };
    Functions: {
      contratar_candidato: {
        Args: { p_candidato: string; p_puesto?: string | null; p_fecha_alta?: string | null };
        Returns: string;
      };
      mi_empleado_id: { Args: Record<string, never>; Returns: string | null };
      fichar: { Args: Record<string, never>; Returns: 'entrada' | 'salida' };
      // Ventas
      aceptar_presupuesto_interno: { Args: { p_presupuesto: string; p_firmante: string }; Returns: string };
      presupuesto_publico: { Args: { p_token: string }; Returns: Record<string, unknown> | null };
      aceptar_presupuesto: {
        Args: { p_token: string; p_nombre: string; p_nif: string | null; p_firma_svg: string; p_ip?: string | null; p_user_agent?: string | null };
        Returns: { ok: boolean; pedido: string };
      };
      rechazar_presupuesto: { Args: { p_token: string; p_motivo: string }; Returns: { ok: boolean } };
      // Facturación
      emitir_factura: { Args: { p_factura: string }; Returns: string };
      comprobar_cadena: { Args: Record<string, never>; Returns: EslabonCadena[] };
      crear_rectificativa: { Args: { p_origen: string; p_tipo: 'rectificativa' | 'abono'; p_motivo: string }; Returns: string };
      facturar_pedido: { Args: { p_pedido: string; p_porcentaje?: number }; Returns: string };
      facturar_suscripciones: { Args: { p_hasta?: string | null }; Returns: number };
      conciliar_cobro: { Args: { p_movimiento: string; p_factura: string }; Returns: string };
      conciliar_pago: { Args: { p_movimiento: string; p_factura_recibida: string }; Returns: undefined };
      deshacer_conciliacion: { Args: { p_movimiento: string }; Returns: undefined };
      // Asistente
      decidir_propuesta: { Args: { p_registro: string; p_confirmar: boolean }; Returns: string };
      mi_rol: { Args: Record<string, never>; Returns: RolUsuario | null };
    };
    Enums: {
      estado_oportunidad: EstadoOportunidad;
      rol_usuario: RolUsuario;
      tipo_interaccion: TipoInteraccion;
      tipo_tarea: TipoTarea;
      estado_tarea: EstadoTarea;
      prioridad: Prioridad;
      canal_mensaje: CanalMensaje;
      evento_automatizacion: EventoAutomatizacion;
      accion_automatizacion: AccionAutomatizacion;
    };
    CompositeTypes: { [_ in never]: never };
  };
}
