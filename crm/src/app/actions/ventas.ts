'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { fallo, OK, sesionActual, texto, tieneRol, type Resultado } from '@/lib/sesion';
import { aNumero } from '@/lib/ventas';
import type { Periodicidad, TipoLinea, TipoProducto } from '@/types/ventas';

/**
 * Acciones del módulo de Ventas.
 *
 * Todas usan la sesión de quien está trabajando: RLS decide qué puede tocar
 * cada rol y los triggers de la migración 015 deciden qué cambios admite un
 * presupuesto (solo se edita en borrador, los totales los calcula la base de
 * datos, aceptar crea el pedido…). Aquí solo se comprueban los datos del
 * formulario para dar un mensaje claro antes de llegar a Postgres.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIN_PERMISO = 'Solo un comercial o un administrador puede cambiar presupuestos y pedidos.';

/** Traduce los errores de Postgres a frases del trabajo diario (ficha 15). */
function mensaje(error: { code?: string; message: string }): string {
  if (error.message.includes('row-level security')) return 'No tienes permiso para hacer esto.';
  if (error.code === '23505') return 'Ya existe un registro con esos datos.';
  if (error.code === '23514' || error.code === '23502') return 'Revisa los datos: hay un valor que no es válido.';
  if (error.code === '23503') return 'Falta un dato relacionado (cliente, producto…) o ya no existe.';
  // Los mensajes de nuestros triggers ya están escritos para el usuario
  return error.message;
}

async function sesionVentas() {
  const sesion = await sesionActual();
  return { ...sesion, puedeEditar: tieneRol(sesion.perfil, 'admin', 'comercial') };
}

function revalidarPresupuesto(id?: string | null) {
  revalidatePath('/ventas');
  if (id) revalidatePath(`/ventas/presupuestos/${id}`);
}

// ===========================================================================
// PRESUPUESTOS
// ===========================================================================

/** Crea un presupuesto en borrador y abre su ficha. */
export async function crearPresupuesto(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionVentas();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const empresa = texto(formData, 'empresa_id');
  if (!empresa || !UUID.test(empresa)) return fallo('Elige el cliente del presupuesto.');
  const validoHasta = texto(formData, 'valido_hasta');
  if (!validoHasta) return fallo('Indica hasta qué día vale el presupuesto.');

  const diasPago = texto(formData, 'dias_pago');
  const { data, error } = await supabase.from('presupuestos').insert({
    empresa_id: empresa,
    contacto_id: texto(formData, 'contacto_id'),
    oportunidad_id: texto(formData, 'oportunidad_id'),
    comercial_id: perfil.id,
    valido_hasta: validoHasta,
    // Si se deja vacío, la base de datos pone los días de pago del cliente
    ...(diasPago ? { dias_pago: Math.round(aNumero(diasPago, 30)) } : {}),
    fecha_entrega_prevista: texto(formData, 'fecha_entrega_prevista'),
    condiciones: texto(formData, 'condiciones'),
  }).select('id').single();
  if (error || !data) return fallo(error ? mensaje(error) : 'No se pudo crear el presupuesto.');

  revalidarPresupuesto();
  const oportunidad = texto(formData, 'oportunidad_id');
  if (oportunidad) revalidatePath(`/oportunidades/${oportunidad}`);
  redirect(`/ventas/presupuestos/${data.id}`);
}

/** Datos de cabecera (en borrador; en enviado solo cambian las notas internas). */
export async function guardarPresupuesto(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  if (!id || !UUID.test(id)) return fallo('Presupuesto no válido.');

  const soloNotas = texto(formData, 'solo_notas') === 'si';
  const cambios = soloNotas
    ? { notas_internas: texto(formData, 'notas_internas') }
    : {
        contacto_id: texto(formData, 'contacto_id'),
        oportunidad_id: texto(formData, 'oportunidad_id'),
        valido_hasta: texto(formData, 'valido_hasta') ?? undefined,
        dias_pago: Math.round(aNumero(formData.get('dias_pago'), 30)),
        fecha_entrega_prevista: texto(formData, 'fecha_entrega_prevista'),
        condiciones: texto(formData, 'condiciones'),
        notas_internas: texto(formData, 'notas_internas'),
      };

  const { error } = await supabase.from('presupuestos').update(cambios).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarPresupuesto(id);
  return { ok: true, mensaje: 'Presupuesto guardado.' };
}

/** Añade o edita una línea (producto, sección o nota). */
export async function guardarLinea(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const id = texto(formData, 'id');
  const presupuesto = texto(formData, 'presupuesto_id');
  if (!presupuesto || !UUID.test(presupuesto)) return fallo('Presupuesto no válido.');

  const tipo = (texto(formData, 'tipo_linea') ?? 'producto') as TipoLinea;
  const descripcion = texto(formData, 'descripcion');
  if (!descripcion) {
    return fallo(tipo === 'producto' ? 'Escribe la descripción de la línea (o elige un producto).' : 'Escribe el texto.');
  }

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
    if (d.cantidad <= 0) return fallo('La cantidad tiene que ser mayor que 0.');
    if (d.precio_unitario < 0) return fallo('El precio no puede ser negativo.');
    if (d.descuento_pct < 0 || d.descuento_pct > 100) return fallo('El descuento va de 0 a 100 %.');
    if (!d.tipo_impuesto_id) return fallo('Elige el IVA de la línea.');
  }

  let error;
  if (id) {
    ({ error } = await supabase.from('presupuesto_lineas').update(datos).eq('id', id));
  } else {
    // Al final de la lista
    const { data: ultima } = await supabase.from('presupuesto_lineas')
      .select('orden').eq('presupuesto_id', presupuesto).order('orden', { ascending: false }).limit(1).maybeSingle();
    ({ error } = await supabase.from('presupuesto_lineas')
      .insert({ ...datos, presupuesto_id: presupuesto, orden: (ultima?.orden ?? -1) + 1 }));
  }
  if (error) return fallo(mensaje(error));
  revalidarPresupuesto(presupuesto);
  return { ok: true, mensaje: id ? 'Línea guardada.' : 'Línea añadida.' };
}

export async function quitarLinea(lineaId: string, presupuestoId: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('presupuesto_lineas').delete().eq('id', lineaId);
  if (error) return fallo(mensaje(error));
  revalidarPresupuesto(presupuestoId);
  return OK;
}

/** Enviar, volver a borrador o cancelar. Aceptar y rechazar tienen su propia acción. */
export async function cambiarEstadoPresupuesto(
  id: string, estado: 'enviado' | 'borrador' | 'cancelado',
): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('presupuestos').update({ estado }).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarPresupuesto(id);
  const textos = {
    enviado: '✓ Presupuesto enviado: comparte el enlace con el cliente.',
    borrador: 'Presupuesto en borrador. El enlace anterior ya no funciona.',
    cancelado: 'Presupuesto cancelado.',
  };
  return { ok: true, mensaje: textos[estado] };
}

export async function rechazarPresupuesto(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const motivo = texto(formData, 'motivo_rechazo');
  if (!id) return fallo('Presupuesto no válido.');
  if (!motivo || motivo.length < 3) return fallo('Indica por qué lo ha rechazado el cliente.');
  const { error } = await supabase.from('presupuestos').update({ estado: 'rechazado', motivo_rechazo: motivo }).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarPresupuesto(id);
  return { ok: true, mensaje: 'Presupuesto marcado como rechazado.' };
}

/**
 * El cliente lo ha aceptado por otra vía (correo, en persona…). La función
 * de la base de datos registra la aceptación, crea el pedido y da la
 * oportunidad por ganada, todo en una transacción.
 */
export async function aceptarPresupuesto(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const firmante = texto(formData, 'firmante');
  if (!id) return fallo('Presupuesto no válido.');
  if (!firmante || firmante.length < 2) return fallo('Indica quién lo ha aceptado y cómo (por ejemplo: «Laura Gimeno, por correo»).');

  const { data: pedido, error } = await supabase.rpc('aceptar_presupuesto_interno', {
    p_presupuesto: id, p_firmante: firmante,
  });
  if (error || !pedido) return fallo(error ? mensaje(error) : 'No se pudo aceptar.');

  const { data: pv } = await supabase.from('pedidos_venta').select('numero').eq('id', pedido).single();
  revalidarPresupuesto(id);
  revalidatePath('/ventas/pedidos');
  return {
    ok: true,
    mensaje: `✓ Presupuesto aceptado. Se ha creado el pedido ${pv?.numero ?? ''}.`,
    href: `/ventas/pedidos/${pedido}`,
    textoHref: 'Ver pedido',
  };
}

/** Copia un presupuesto (con sus líneas) en un borrador nuevo. */
export async function duplicarPresupuesto(id: string): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionVentas();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const { data: origen } = await supabase.from('presupuestos').select('*').eq('id', id).single();
  if (!origen) return fallo('El presupuesto no existe.');
  const { data: lineas } = await supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', id).order('orden');

  const { data: nuevo, error } = await supabase.from('presupuestos').insert({
    empresa_id: origen.empresa_id,
    contacto_id: origen.contacto_id,
    oportunidad_id: origen.oportunidad_id,
    comercial_id: perfil.id,
    dias_pago: origen.dias_pago,
    condiciones: origen.condiciones,
    notas_internas: `Copia de ${origen.numero}.`,
  }).select('id').single();
  if (error || !nuevo) return fallo(error ? mensaje(error) : 'No se pudo duplicar.');

  if (lineas?.length) {
    const { error: errorLineas } = await supabase.from('presupuesto_lineas').insert(
      lineas.map((l) => ({
        presupuesto_id: nuevo.id, orden: l.orden, tipo_linea: l.tipo_linea, producto_id: l.producto_id,
        descripcion: l.descripcion, cantidad: l.cantidad, precio_unitario: l.precio_unitario,
        descuento_pct: l.descuento_pct, tipo_impuesto_id: l.tipo_impuesto_id,
      })),
    );
    if (errorLineas) return fallo(mensaje(errorLineas));
  }
  revalidarPresupuesto();
  redirect(`/ventas/presupuestos/${nuevo.id}`);
}

// ===========================================================================
// PEDIDOS
// ===========================================================================

/** En un pedido solo cambian el estado, la fecha de entrega y las notas (lo impone la BD). */
export async function guardarPedido(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  if (!id || !UUID.test(id)) return fallo('Pedido no válido.');

  const estado = texto(formData, 'estado');
  const cambios: Record<string, string | null> = {
    fecha_entrega_prevista: texto(formData, 'fecha_entrega_prevista'),
    notas: texto(formData, 'notas'),
  };
  if (estado) cambios.estado = estado;

  const { error } = await supabase.from('pedidos_venta').update(cambios).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidatePath('/ventas/pedidos');
  revalidatePath(`/ventas/pedidos/${id}`);
  return { ok: true, mensaje: 'Pedido guardado.' };
}

export async function cambiarEstadoPedido(
  id: string, estado: 'en_curso' | 'completado' | 'cancelado',
): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionVentas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('pedidos_venta').update({ estado }).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidatePath('/ventas/pedidos');
  revalidatePath(`/ventas/pedidos/${id}`);
  return OK;
}

// ===========================================================================
// PRODUCTOS (el catálogo: lo mantienen admin y administración)
// ===========================================================================
export async function guardarProducto(formData: FormData): Promise<Resultado> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) return fallo('Sesión caducada.');
  if (!tieneRol(perfil, 'admin', 'administracion')) {
    return fallo('Solo un administrador o administración puede cambiar el catálogo.');
  }

  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const precio = aNumero(formData.get('precio_base'), -1);
  const tipo = (texto(formData, 'tipo') ?? 'servicio') as TipoProducto;
  if (!nombre) return fallo('El nombre es obligatorio.');
  if (precio < 0) return fallo('Indica el precio (0 o más).');
  if (!texto(formData, 'tipo_impuesto_id')) return fallo('Elige el IVA del producto.');
  const periodicidad = tipo === 'suscripcion' ? (texto(formData, 'periodicidad') ?? 'mensual') as Periodicidad : null;

  const datos = {
    codigo: texto(formData, 'codigo')?.toUpperCase() ?? null,
    nombre,
    descripcion: texto(formData, 'descripcion'),
    tipo,
    unidad: texto(formData, 'unidad') ?? 'unidad',
    precio_base: precio,
    tipo_impuesto_id: texto(formData, 'tipo_impuesto_id')!,
    periodicidad,
    activo: formData.get('activo') === 'on',
  };

  const { error } = id
    ? await supabase.from('servicios').update(datos).eq('id', id)
    : await supabase.from('servicios').insert(datos);
  if (error) {
    if (error.code === '23505') return fallo('Ya hay un producto con ese nombre o ese código.');
    return fallo(mensaje(error));
  }
  revalidatePath('/ventas/productos');
  return { ok: true, mensaje: id ? 'Producto guardado.' : 'Producto creado.' };
}
