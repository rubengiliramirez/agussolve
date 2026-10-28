/** Tipos y etiquetas del módulo de Facturación y finanzas (migración 016). */

import type { FormaPago, LineaDocumento, Periodicidad } from '@/types/ventas';

export type TipoFactura = 'ordinaria' | 'rectificativa' | 'abono';
export type EstadoFactura = 'borrador' | 'emitida';
/** Estado de cobro calculado en vista_facturas (no se guarda). */
export type EstadoCobro =
  | 'borrador' | 'pendiente' | 'parcial' | 'cobrada' | 'vencida' | 'anulada' | 'abono' | 'devuelta';

export interface DatosEmisor {
  id: 1;
  razon_social: string;
  nif: string;
  direccion: string | null;
  codigo_postal: string | null;
  ciudad: string | null;
  provincia: string | null;
  pais: string;
  email: string | null;
  telefono: string | null;
  iban: string | null;
  pie_factura: string | null;
  fecha_actualizacion: string;
}

export interface SerieFactura {
  id: string;
  codigo: 'F' | 'R';
  tipo: 'ordinaria' | 'rectificativa';
  anio: number;
  ultimo_numero: number;
  activa: boolean;
  fecha_creacion: string;
}

export interface Factura {
  id: string;
  tipo: TipoFactura;
  estado: EstadoFactura;
  serie_id: string | null;
  numero: number | null;
  codigo: string | null;
  empresa_id: string;
  pedido_id: string | null;
  suscripcion_id: string | null;
  factura_origen_id: string | null;
  motivo_rectificacion: string | null;
  fecha_expedicion: string | null;
  fecha_operacion: string | null;
  fecha_vencimiento: string | null;
  forma_pago: FormaPago;
  notas: string | null;
  /** Copia de los datos fiscales del cliente en el momento de emitir. */
  receptor: Record<string, string | null> | null;
  /** Copia de datos_emisor en el momento de emitir. */
  emisor: Record<string, string | null> | null;
  base_imponible: number;
  cuota_impuestos: number;
  total: number;
  importe_cobrado: number;
  huella: string | null;
  huella_anterior: string | null;
  registrada_en: string | null;
  num_registro: number | null;
  emitida_por: string | null;
  creado_por: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export type FacturaVista = Factura & {
  empresa_nombre: string;
  pendiente: number;
  estado_cobro: EstadoCobro;
  dias_vencida: number;
  factura_origen_codigo: string | null;
};

export type FacturaLinea = LineaDocumento & { factura_id: string; causa_exencion: string | null };

export interface Suscripcion {
  id: string;
  empresa_id: string;
  contacto_id: string | null;
  producto_id: string;
  pedido_id: string | null;
  descripcion: string;
  cantidad: number;
  precio: number;
  tipo_impuesto_id: string;
  periodicidad: Periodicidad;
  fecha_inicio: string;
  proxima_facturacion: string;
  fecha_fin: string | null;
  estado: 'activa' | 'pausada' | 'cancelada';
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface Consumo {
  id: string;
  suscripcion_id: string;
  fecha: string;
  concepto: string;
  cantidad: number;
  precio_unitario: number;
  factura_id: string | null;
  registrado_por: string | null;
  fecha_creacion: string;
}

export interface Cobro {
  id: string;
  factura_id: string;
  fecha: string;
  importe: number;
  metodo: FormaPago;
  referencia: string | null;
  movimiento_banco_id: string | null;
  notas: string | null;
  registrado_por: string | null;
  fecha_creacion: string;
}

export interface MovimientoBanco {
  id: string;
  fecha: string;
  concepto: string;
  importe: number;
  referencia: string | null;
  lote: string | null;
  huella_fila: string;
  estado: 'pendiente' | 'conciliado' | 'ignorado';
  importado_por: string | null;
  fecha_creacion: string;
}

export interface RecordatorioCobro {
  id: string;
  factura_id: string;
  nivel: 1 | 2 | 3;
  programado_para: string;
  asunto: string;
  cuerpo: string;
  estado: 'preparado' | 'marcado_enviado' | 'cancelado';
  origen: 'regla' | 'agente' | 'manual';
  preparado_por: string | null;
  marcado_enviado_en: string | null;
  fecha_creacion: string;
}

export interface Proveedor {
  id: string;
  nombre: string;
  nif: string | null;
  email: string | null;
  telefono: string | null;
  direccion: string | null;
  categoria_gasto: string | null;
  activo: boolean;
  notas: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface FacturaRecibida {
  id: string;
  proveedor_id: string;
  numero_proveedor: string;
  fecha_expedicion: string;
  fecha_vencimiento: string | null;
  concepto: string | null;
  base_imponible: number;
  cuota_iva: number;
  retencion: number;
  total: number;
  categoria_gasto: string | null;
  estado: 'pendiente_revision' | 'pendiente_pago' | 'pagada';
  fecha_pago: string | null;
  movimiento_banco_id: string | null;
  archivo_path: string | null;
  origen: 'manual' | 'ocr';
  datos_ocr: Record<string, unknown> | null;
  revisada_por: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface EslabonCadena {
  orden: number;
  codigo: string | null;
  registrada_en: string | null;
  correcta: boolean;
  motivo: string | null;
}

export const BUCKET_GASTOS = 'facturas-recibidas';

/** Texto fijo de lo simulado (sin alarmar: es una práctica, no un fallo). */
export const AVISO_VERIFACTU =
  'Simulación de Veri*factu: la huella encadenada se calcula como en el sistema real, pero este registro no se envía a la AEAT.';

// ------------------------------------------------------ Etiquetas y tonos
export const ESTADO_COBRO: Record<EstadoCobro, { titulo: string; tono: string; simbolo: string }> = {
  borrador:  { titulo: 'Borrador', simbolo: '○',      tono: 'bg-surface-container text-on-surface-variant' },
  pendiente: { titulo: 'Pendiente', simbolo: '○',     tono: 'bg-primary-fixed text-on-primary-fixed' },
  parcial:   { titulo: 'Cobro parcial', simbolo: '◐', tono: 'bg-secondary-container/40 text-on-secondary-container' },
  cobrada:   { titulo: 'Cobrada', simbolo: '✓',       tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  vencida:   { titulo: 'Vencida', simbolo: '!',       tono: 'bg-error-container text-on-error-container' },
  anulada:   { titulo: 'Anulada', simbolo: '–',       tono: 'bg-surface-container-highest text-on-surface-variant' },
  abono:     { titulo: 'Abono', simbolo: '↺',         tono: 'bg-surface-container-highest text-on-surface-variant' },
  devuelta:  { titulo: 'Devuelto', simbolo: '✓',      tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
};

export const ETIQUETAS_TIPO_FACTURA: Record<TipoFactura, string> = {
  ordinaria: 'Factura',
  rectificativa: 'Rectificativa',
  abono: 'Abono',
};
