/** Tipos del Asistente IA (migración 017). */

export type CanalAgente = 'copiloto' | 'bot_web' | 'ocr' | 'correo';
export type TipoRegistroAgente = 'llm' | 'lectura' | 'escritura';
export type EstadoRegistroAgente = 'ejecutada' | 'propuesta' | 'confirmada' | 'rechazada' | 'error';

export interface AgenteConversacion {
  id: string;
  usuario_id: string | null;
  canal: CanalAgente;
  visitante: string | null;
  titulo: string | null;
  contexto: Record<string, unknown> | null;
  fecha_inicio: string;
  fecha_ultimo_mensaje: string;
}

export interface AgenteMensaje {
  id: string;
  conversacion_id: string;
  rol: 'user' | 'assistant' | 'tool';
  contenido: string;
  herramientas: unknown;
  fecha: string;
}

export interface AgenteRegistro {
  id: string;
  conversacion_id: string | null;
  usuario_id: string | null;
  tipo: TipoRegistroAgente;
  herramienta: string | null;
  argumentos: Record<string, unknown> | null;
  estado: EstadoRegistroAgente;
  registro_origen_id: string | null;
  resultado: Record<string, unknown> | null;
  modelo: string | null;
  tokens_entrada: number | null;
  tokens_salida: number | null;
  duracion_ms: number | null;
  error: string | null;
  fecha: string;
}

export interface CorreoEntrante {
  id: string;
  remitente: string;
  asunto: string | null;
  cuerpo: string;
  recibido_en: string;
  origen: 'pegado' | 'eml';
  clasificacion: 'lead' | 'cliente' | 'proveedor' | 'cobro' | 'spam' | 'otro' | null;
  analisis: Record<string, unknown> | null;
  contacto_id: string | null;
  oportunidad_id: string | null;
  factura_recibida_id: string | null;
  estado: 'pendiente' | 'procesado' | 'descartado';
  procesado_por: string | null;
  creado_por: string | null;
  fecha_creacion: string;
}

export interface PuntuacionLead {
  id: string;
  oportunidad_id: string;
  puntuacion: number;
  motivo: string | null;
  factores: Record<string, unknown> | null;
  metodo: 'reglas' | 'ia';
  modelo: string | null;
  calculada_por: string | null;
  fecha: string;
}

export const ESTADO_REGISTRO_AGENTE: Record<EstadoRegistroAgente, { titulo: string; tono: string; simbolo: string }> = {
  ejecutada:  { titulo: 'Ejecutada', simbolo: '✓',  tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  propuesta:  { titulo: 'Propuesta', simbolo: '?',  tono: 'bg-primary-fixed text-on-primary-fixed' },
  confirmada: { titulo: 'Confirmada', simbolo: '→', tono: 'bg-secondary-container/40 text-on-secondary-container' },
  rechazada:  { titulo: 'Rechazada', simbolo: '✕',  tono: 'bg-surface-container-highest text-on-surface-variant' },
  error:      { titulo: 'Error', simbolo: '!',      tono: 'bg-error-container text-on-error-container' },
};
