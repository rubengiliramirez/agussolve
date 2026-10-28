/** Tipos y etiquetas del módulo de Ventas (migración 015). */

export type TipoProducto = 'servicio' | 'producto' | 'suscripcion';
export type Periodicidad = 'mensual' | 'trimestral' | 'anual';
export type TipoLinea = 'producto' | 'seccion' | 'nota';
export type EstadoPresupuesto = 'borrador' | 'enviado' | 'aceptado' | 'rechazado' | 'cancelado';
/** Lo que se enseña: «caducado» no se guarda, lo calcula vista_presupuestos. */
export type EstadoPresupuestoVisible = EstadoPresupuesto | 'caducado';
export type EstadoPedido = 'confirmado' | 'en_curso' | 'completado' | 'cancelado';
export type EstadoFacturacionPedido = 'nada' | 'a_facturar' | 'parcial' | 'facturado';
export type FormaPago = 'transferencia' | 'efectivo' | 'tarjeta' | 'domiciliacion';

export interface TipoImpuesto {
  id: string;
  nombre: string;
  porcentaje: number;
  exento: boolean;
  causa_exencion: string | null;
  por_defecto: boolean;
  activo: boolean;
  fecha_creacion: string;
}

export interface Presupuesto {
  id: string;
  numero: string;
  empresa_id: string;
  contacto_id: string | null;
  oportunidad_id: string | null;
  comercial_id: string | null;
  estado: EstadoPresupuesto;
  fecha_emision: string;
  valido_hasta: string;
  dias_pago: number;
  fecha_entrega_prevista: string | null;
  condiciones: string | null;
  notas_internas: string | null;
  base_imponible: number;
  cuota_impuestos: number;
  total: number;
  token_publico: string;
  motivo_rechazo: string | null;
  enviado_en: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export type PresupuestoVista = Presupuesto & {
  estado_visible: EstadoPresupuestoVisible;
  empresa_nombre: string;
  comercial_nombre: string | null;
};

export interface LineaDocumento {
  id: string;
  orden: number;
  tipo_linea: TipoLinea;
  producto_id: string | null;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  descuento_pct: number;
  tipo_impuesto_id: string | null;
  porcentaje_impuesto: number;
  base: number;
  cuota: number;
  fecha_creacion: string;
}

export type PresupuestoLinea = LineaDocumento & { presupuesto_id: string };

export interface Aceptacion {
  id: string;
  presupuesto_id: string;
  canal: 'enlace' | 'interna';
  firmante_nombre: string;
  firmante_nif: string | null;
  firma_svg: string | null;
  huella_documento: string;
  ip: string | null;
  user_agent: string | null;
  registrada_por: string | null;
  aceptado_en: string;
}

export interface PedidoVenta {
  id: string;
  numero: string;
  presupuesto_id: string;
  empresa_id: string;
  comercial_id: string | null;
  estado: EstadoPedido;
  fecha: string;
  fecha_entrega_prevista: string | null;
  base_imponible: number;
  cuota_impuestos: number;
  total: number;
  importe_facturado: number;
  notas: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export type PedidoVista = PedidoVenta & {
  estado_facturacion: EstadoFacturacionPedido;
  pendiente_facturar: number;
  empresa_nombre: string;
  presupuesto_numero: string;
};

// ------------------------------------------------------ Etiquetas y tonos
// Solo tokens de tailwind.config.ts (tabla de la fase 1).
export const ESTADO_PRESUPUESTO: Record<EstadoPresupuestoVisible, { titulo: string; tono: string; simbolo: string }> = {
  borrador:  { titulo: 'Borrador', simbolo: '○',  tono: 'bg-surface-container text-on-surface-variant' },
  enviado:   { titulo: 'Enviado', simbolo: '→',   tono: 'bg-primary-fixed text-on-primary-fixed' },
  aceptado:  { titulo: 'Aceptado', simbolo: '✓',  tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  rechazado: { titulo: 'Rechazado', simbolo: '✕', tono: 'bg-error-container text-on-error-container' },
  caducado:  { titulo: 'Caducado', simbolo: '!',  tono: 'bg-surface-container-highest text-on-surface-variant' },
  cancelado: { titulo: 'Cancelado', simbolo: '–', tono: 'bg-surface-container-highest text-on-surface-variant' },
};

export const ESTADO_PEDIDO: Record<EstadoPedido, { titulo: string; tono: string; simbolo: string }> = {
  confirmado: { titulo: 'Confirmado', simbolo: '○', tono: 'bg-primary-fixed text-on-primary-fixed' },
  en_curso:   { titulo: 'En curso', simbolo: '→',   tono: 'bg-secondary-container/40 text-on-secondary-container' },
  completado: { titulo: 'Completado', simbolo: '✓', tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  cancelado:  { titulo: 'Cancelado', simbolo: '–',  tono: 'bg-surface-container-highest text-on-surface-variant' },
};

export const ESTADO_FACTURACION_PEDIDO: Record<EstadoFacturacionPedido, { titulo: string; tono: string; simbolo: string }> = {
  nada:       { titulo: 'Nada que facturar', simbolo: '–',  tono: 'bg-surface-container text-on-surface-variant' },
  a_facturar: { titulo: 'A facturar', simbolo: '○',         tono: 'bg-primary-fixed text-on-primary-fixed' },
  parcial:    { titulo: 'Facturado en parte', simbolo: '◐', tono: 'bg-secondary-container/40 text-on-secondary-container' },
  facturado:  { titulo: 'Facturado', simbolo: '✓',          tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
};

export const ETIQUETAS_FORMA_PAGO: Record<FormaPago, string> = {
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta (registro manual)',
  domiciliacion: 'Domiciliación (registro manual)',
};

export const ETIQUETAS_TIPO_PRODUCTO: Record<TipoProducto, string> = {
  servicio: 'Servicio',
  producto: 'Producto',
  suscripcion: 'Suscripción',
};

export const ETIQUETAS_PERIODICIDAD: Record<Periodicidad, string> = {
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  anual: 'Anual',
};
