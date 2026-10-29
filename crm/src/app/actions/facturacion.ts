'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { fallo, OK, sesionActual, texto, tieneRol, type Resultado } from '@/lib/sesion';
import { aNumero } from '@/lib/ventas';
import { ETIQUETAS_FORMA_PAGO, type FormaPago, type TipoLinea } from '@/types/ventas';

/**
 * Acciones de Facturación.
 *
 * Lo importante lo decide la base de datos (migración 016): el número, la
 * huella encadenada, que una factura emitida no se toque y que no se
 * facture un pedido por encima de su total. Aquí solo se preparan los datos
 * y se traducen los errores a palabras del trabajo diario.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIN_PERMISO = 'Solo administración o un administrador pueden cambiar facturas.';
const FORMAS = Object.keys(ETIQUETAS_FORMA_PAGO) as FormaPago[];

function mensaje(error: { code?: string; message: string }): string {
  if (error.message.includes('row-level security')) return 'No tienes permiso para hacer esto.';
  if (error.code === '23505') return 'Ya existe un registro con esos datos.';
  if (error.code === '23514' || error.code === '23502') return 'Revisa los datos: hay un valor que no es válido.';
  if (error.code === '23503') return 'Falta un dato relacionado (cliente, producto…) o ya no existe.';
  return error.message;
}

async function sesionFacturacion() {
  const sesion = await sesionActual();
  return { ...sesion, puedeEditar: tieneRol(sesion.perfil, 'admin', 'administracion') };
}

function revalidar(id?: string | null) {
  revalidatePath('/facturacion');
  if (id) revalidatePath(`/facturacion/facturas/${id}`);
}

function formaPago(formData: FormData): FormaPago | null {
  const v = texto(formData, 'forma_pago');
  return v && FORMAS.includes(v as FormaPago) ? (v as FormaPago) : null;
}

// ===========================================================================
// FACTURAS
// ===========================================================================

/** Factura suelta (sin pedido): se crea en borrador y se abre su ficha. */
export async function crearFactura(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const empresa = texto(formData, 'empresa_id');
  if (!empresa || !UUID.test(empresa)) return fallo('Elige el cliente de la factura.');

  let forma = formaPago(formData);
  if (!forma) {
    const { data: e } = await supabase.from('empresas').select('forma_pago_habitual').eq('id', empresa).single();
    forma = (e?.forma_pago_habitual as FormaPago | undefined) ?? 'transferencia';
  }

  const { data, error } = await supabase.from('facturas').insert({
    empresa_id: empresa,
    fecha_operacion: texto(formData, 'fecha_operacion'),
    forma_pago: forma,
    notas: texto(formData, 'notas'),
  }).select('id').single();
  if (error || !data) return fallo(error ? mensaje(error) : 'No se pudo crear la factura.');
  revalidar();
  redirect(`/facturacion/facturas/${data.id}`);
}

/** Datos de un borrador. Vacío en «fecha de factura» = el día que se emita. */
export async function guardarFactura(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  if (!id || !UUID.test(id)) return fallo('Factura no válida.');

  const { error } = await supabase.from('facturas').update({
    fecha_expedicion: texto(formData, 'fecha_expedicion'),
    fecha_operacion: texto(formData, 'fecha_operacion'),
    fecha_vencimiento: texto(formData, 'fecha_vencimiento'),
    forma_pago: formaPago(formData) ?? 'transferencia',
    notas: texto(formData, 'notas'),
  }).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidar(id);
  return { ok: true, mensaje: 'Borrador guardado.' };
}

export async function guardarLineaFactura(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const factura = texto(formData, 'factura_id');
  if (!factura || !UUID.test(factura)) return fallo('Factura no válida.');

  const tipo = (texto(formData, 'tipo_linea') ?? 'producto') as TipoLinea;
  const descripcion = texto(formData, 'descripcion');
  if (!descripcion) return fallo('Escribe la descripción de la línea.');

  const datos = tipo === 'producto'
    ? {
        tipo_linea: tipo,
        producto_id: texto(formData, 'producto_id'),
        descripcion,
        cantidad: aNumero(formData.get('cantidad'), 1),
        precio_unitario: aNumero(formData.get('precio_unitario'), 0),
        descuento_pct: aNumero(formData.get('descuento_pct'), 0),
        tipo_impuesto_id: texto(formData, 'tipo_impuesto_id'),
      }
    : { tipo_linea: tipo, descripcion, producto_id: null, tipo_impuesto_id: null };

  if (datos.tipo_linea === 'producto') {
    const d = datos as { cantidad: number; precio_unitario: number; descuento_pct: number; tipo_impuesto_id: string | null };
    if (d.cantidad === 0) return fallo('La cantidad no puede ser 0.');
    if (d.precio_unitario < 0) return fallo('El precio no puede ser negativo: para restar, pon la cantidad en negativo.');
    if (d.descuento_pct < 0 || d.descuento_pct > 100) return fallo('El descuento va de 0 a 100 %.');
    if (!d.tipo_impuesto_id) return fallo('Elige el IVA de la línea.');
  }

  let error;
  if (id) {
    ({ error } = await supabase.from('factura_lineas').update(datos).eq('id', id));
  } else {
    const { data: ultima } = await supabase.from('factura_lineas')
      .select('orden').eq('factura_id', factura).order('orden', { ascending: false }).limit(1).maybeSingle();
    ({ error } = await supabase.from('factura_lineas').insert({ ...datos, factura_id: factura, orden: (ultima?.orden ?? -1) + 1 }));
  }
  if (error) return fallo(mensaje(error));
  revalidar(factura);
  return { ok: true, mensaje: id ? 'Línea guardada.' : 'Línea añadida.' };
}

export async function quitarLineaFactura(lineaId: string, facturaId: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('factura_lineas').delete().eq('id', lineaId);
  if (error) return fallo(mensaje(error));
  revalidar(facturaId);
  return OK;
}

/**
 * Emitir: la función emitir_factura() de la base de datos pone el número
 * siguiente de la serie, copia los datos del cliente y del emisor y calcula
 * la huella encadenada. Desde ese momento la factura ya no se puede tocar.
 */
export async function emitirFactura(id: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data, error } = await supabase.rpc('emitir_factura', { p_factura: id });
  if (error) return fallo(mensaje(error));

  const { data: f } = await supabase.from('facturas').select('pedido_id').eq('id', id).single();
  revalidar(id);
  if (f?.pedido_id) {
    revalidatePath('/ventas/pedidos');
    revalidatePath(`/ventas/pedidos/${f.pedido_id}`);
  }
  return { ok: true, mensaje: `✓ ${data} emitida.` };
}

/** Un borrador se puede borrar; una factura emitida, no (lo impide la BD). */
export async function eliminarBorrador(id: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('facturas').delete().eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidar();
  // La navegación la hace el botón (irAlTerminar): redirigir desde aquí a veces
  // dejaba la página colgada, porque la ficha que se estaba viendo ya no existe.
  return { ok: true, mensaje: 'Borrador eliminado.', href: '/facturacion' };
}

/** Rectificativa (empieza vacía: se añaden las diferencias) o abono (la original en negativo). */
export async function crearRectificativa(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const origen = texto(formData, 'factura_origen_id');
  const tipo = texto(formData, 'tipo') === 'abono' ? 'abono' : 'rectificativa';
  const motivo = texto(formData, 'motivo');
  if (!origen || !UUID.test(origen)) return fallo('Factura no válida.');
  if (!motivo || motivo.length < 5) return fallo('Explica el motivo (por ejemplo: «Precio mal aplicado en la línea 2»).');

  const { data, error } = await supabase.rpc('crear_rectificativa', { p_origen: origen, p_tipo: tipo, p_motivo: motivo });
  if (error || !data) return fallo(error ? mensaje(error) : 'No se pudo crear.');
  revalidar(origen);
  redirect(`/facturacion/facturas/${data}`);
}

/** Factura (borrador) de un pedido: entero o un porcentaje, p. ej. un anticipo del 50 %. */
export async function facturarPedido(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFacturacion();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const pedido = texto(formData, 'pedido_id');
  const porcentaje = aNumero(formData.get('porcentaje'), 100);
  if (!pedido || !UUID.test(pedido)) return fallo('Pedido no válido.');
  if (porcentaje <= 0 || porcentaje > 100) return fallo('El porcentaje va de 1 a 100.');

  const { data, error } = await supabase.rpc('facturar_pedido', { p_pedido: pedido, p_porcentaje: porcentaje });
  if (error || !data) return fallo(error ? mensaje(error) : 'No se pudo crear la factura.');
  revalidar();
  revalidatePath(`/ventas/pedidos/${pedido}`);
  redirect(`/facturacion/facturas/${data}`);
}

// ===========================================================================
// AJUSTES: datos del emisor (solo administrador, lo impone RLS)
// ===========================================================================
export async function guardarDatosEmisor(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!tieneRol(perfil, 'admin')) return fallo('Solo un administrador puede cambiar los datos fiscales de la empresa.');
  const razon = texto(formData, 'razon_social');
  const nif = texto(formData, 'nif')?.toUpperCase().replace(/\s|-/g, '') ?? null;
  if (!razon) return fallo('La razón social es obligatoria.');
  if (!nif || !/^[A-Z0-9]{9}$/.test(nif)) return fallo('El NIF tiene 9 caracteres, por ejemplo B12345678.');

  const { error } = await supabase.from('datos_emisor').update({
    razon_social: razon,
    nif,
    direccion: texto(formData, 'direccion'),
    codigo_postal: texto(formData, 'codigo_postal'),
    ciudad: texto(formData, 'ciudad'),
    provincia: texto(formData, 'provincia'),
    pais: texto(formData, 'pais') ?? 'España',
    email: texto(formData, 'email'),
    telefono: texto(formData, 'telefono'),
    iban: texto(formData, 'iban')?.toUpperCase() ?? null,
    pie_factura: texto(formData, 'pie_factura'),
  }).eq('id', 1);
  if (error) return fallo(mensaje(error));
  revalidatePath('/facturacion/ajustes');
  return { ok: true, mensaje: '✓ Datos guardados. Se usarán en las próximas facturas (las emitidas no cambian).' };
}
