'use server';

import { createHash } from 'node:crypto';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { mensajeError } from '@/lib/errores';
import { claveFila, leerExtracto, nivelRecordatorio, textoRecordatorio } from '@/lib/finanzas';
import { fecha, hoyMadrid, importe } from '@/lib/formato';
import { fallo, OK, sesionActual, texto, tieneRol, type Resultado } from '@/lib/sesion';
import { aNumero } from '@/lib/ventas';
import type { FacturaRecibida, FacturaVista, Suscripcion } from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO, type FormaPago, type Periodicidad } from '@/types/ventas';

/**
 * Acciones de Cobros, Recobro, Banco, Suscripciones, Gastos y Proveedores.
 *
 * Las reglas que no se pueden saltar están en la base de datos (migración
 * 016): no cobrar más de lo que vale una factura, no tocar un cobro
 * conciliado, conciliar solo movimientos pendientes y que un pago cuadre con
 * su factura. Aquí se preparan los datos y se explican los errores.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const SIN_PERMISO = 'Solo administración o un administrador pueden hacer esto.';
const FORMAS = Object.keys(ETIQUETAS_FORMA_PAGO) as FormaPago[];
const PERIODOS: Periodicidad[] = ['mensual', 'trimestral', 'anual'];

async function sesionFinanzas() {
  const sesion = await sesionActual();
  return { ...sesion, puedeEditar: tieneRol(sesion.perfil, 'admin', 'administracion') };
}

const esUuid = (v: string | null | undefined): v is string => Boolean(v && UUID.test(v));
const redondear = (n: number) => Math.round(n * 100) / 100;

// ===========================================================================
// COBROS
// ===========================================================================

/**
 * Cobro a mano (efectivo, tarjeta, una transferencia que aún no está en el
 * extracto…). En un abono es una devolución: se guarda en negativo.
 */
export async function registrarCobro(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const facturaId = texto(formData, 'factura_id');
  if (!esUuid(facturaId)) return fallo('Factura no válida.');

  const { data: f } = await supabase.from('vista_facturas').select('total, pendiente, estado, estado_cobro, codigo').eq('id', facturaId).maybeSingle();
  if (!f) return fallo('No se encuentra la factura.');
  if (f.estado !== 'emitida') return fallo('Solo se cobran facturas emitidas.');
  if (f.estado_cobro === 'anulada') return fallo('Esta factura está anulada con un abono: no se cobra.');

  const cantidad = aNumero(formData.get('importe'), 0);
  if (cantidad <= 0) return fallo('El importe tiene que ser mayor que 0.');
  const devolucion = Number(f.total) < 0;
  const importeCobro = redondear(devolucion ? -cantidad : cantidad);
  const falta = Math.abs(Number(f.pendiente));
  if (cantidad > falta + 0.001) {
    return fallo(`Quedan ${importe(falta)} por ${devolucion ? 'devolver' : 'cobrar'} en ${f.codigo}: no se puede registrar ${importe(cantidad)}.`);
  }

  const fechaCobro = texto(formData, 'fecha') ?? hoyMadrid();
  if (!FECHA.test(fechaCobro) || fechaCobro > hoyMadrid()) return fallo('La fecha no puede ser futura.');
  const metodo = texto(formData, 'metodo') as FormaPago | null;

  const { error } = await supabase.from('cobros').insert({
    factura_id: facturaId,
    fecha: fechaCobro,
    importe: importeCobro,
    metodo: metodo && FORMAS.includes(metodo) ? metodo : 'transferencia',
    referencia: texto(formData, 'referencia'),
    notas: texto(formData, 'notas'),
  });
  if (error) return fallo(mensajeError(error));

  revalidatePath(`/facturacion/facturas/${facturaId}`);
  revalidatePath('/facturacion');
  revalidatePath('/facturacion/cobros');
  return { ok: true, mensaje: `✓ ${devolucion ? 'Devolución' : 'Cobro'} de ${importe(cantidad)} registrado en ${f.codigo}.` };
}

/** Quitar un cobro mal apuntado. Si viene del banco, antes hay que deshacer la conciliación (lo exige la BD). */
export async function quitarCobro(cobroId: string, facturaId: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('cobros').delete().eq('id', cobroId);
  if (error) return fallo(mensajeError(error));
  revalidatePath(`/facturacion/facturas/${facturaId}`);
  revalidatePath('/facturacion');
  revalidatePath('/facturacion/cobros');
  return { ok: true, mensaje: 'Cobro quitado.' };
}

// ===========================================================================
// RECOBRO: recordatorios de facturas vencidas (DV8: se preparan, no se envían)
// ===========================================================================

/**
 * Prepara el recordatorio que toca a cada factura vencida según los días de
 * retraso (1, 15 y 30 días). No repite un nivel ya preparado y no apila
 * avisos: si hay uno sin marcar como enviado, espera a que se envíe.
 */
export async function prepararRecordatorios(soloFactura?: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);

  let consulta = supabase.from('vista_facturas')
    .select('id, codigo, empresa_id, empresa_nombre, pendiente, fecha_vencimiento, dias_vencida, receptor')
    .eq('estado_cobro', 'vencida');
  if (soloFactura) consulta = consulta.eq('id', soloFactura);
  const { data: vencidas, error } = await consulta;
  if (error) return fallo(mensajeError(error));
  const facturas = (vencidas ?? []) as Array<Pick<FacturaVista, 'id' | 'codigo' | 'empresa_id' | 'empresa_nombre' | 'pendiente' | 'fecha_vencimiento' | 'dias_vencida' | 'receptor'>>;
  // Los recordatorios sin enviar de facturas que ya no están vencidas (cobradas o anuladas) sobran
  if (!soloFactura) {
    const { data: preparados } = await supabase.from('recordatorios_cobro').select('id, factura_id').eq('estado', 'preparado');
    const vencidasIds = new Set(facturas.map((f) => f.id));
    const sobran = ((preparados ?? []) as Array<{ id: string; factura_id: string }>).filter((r) => !vencidasIds.has(r.factura_id)).map((r) => r.id);
    if (sobran.length) await supabase.from('recordatorios_cobro').update({ estado: 'cancelado' }).in('id', sobran);
  }
  if (facturas.length === 0) {
    revalidatePath('/facturacion/cobros');
    return { ok: true, mensaje: 'No hay facturas vencidas: nada que preparar.' };
  }

  const ids = facturas.map((f) => f.id);
  const empresas = [...new Set(facturas.map((f) => f.empresa_id))];
  const [recRes, contactosRes, emisorRes] = await Promise.all([
    supabase.from('recordatorios_cobro').select('factura_id, nivel, estado').in('factura_id', ids),
    supabase.from('contactos').select('empresa_id, nombre, es_principal').in('empresa_id', empresas).eq('es_principal', true),
    supabase.from('datos_emisor').select('razon_social, iban').eq('id', 1).maybeSingle(),
  ]);
  const previos = (recRes.data ?? []) as Array<{ factura_id: string; nivel: number; estado: string }>;
  const contactos = (contactosRes.data ?? []) as Array<{ empresa_id: string; nombre: string }>;
  const emisor = emisorRes.data as { razon_social: string; iban: string | null } | null;

  const nuevos = [];
  for (const f of facturas) {
    const nivel = nivelRecordatorio(f.dias_vencida);
    if (!nivel || !f.codigo) continue;
    const suyos = previos.filter((r) => r.factura_id === f.id);
    if (suyos.some((r) => r.nivel >= nivel)) continue;               // ya preparado
    if (suyos.some((r) => r.estado === 'preparado')) continue;       // hay uno sin enviar
    const saludo = contactos.find((c) => c.empresa_id === f.empresa_id)?.nombre ?? f.empresa_nombre;
    const { asunto, cuerpo } = textoRecordatorio({
      nivel, codigo: f.codigo, saludo, pendiente: importe(f.pendiente), vencimiento: fecha(f.fecha_vencimiento),
      dias: f.dias_vencida, emisor: emisor?.razon_social ?? 'AgusSolve', iban: emisor?.iban ?? null,
    });
    nuevos.push({ factura_id: f.id, nivel, programado_para: hoyMadrid(), asunto, cuerpo, origen: 'regla' as const });
  }
  if (nuevos.length === 0) return { ok: true, mensaje: 'Las facturas vencidas ya tienen su recordatorio preparado.' };

  const { error: errorAlta } = await supabase.from('recordatorios_cobro').insert(nuevos);
  if (errorAlta) return fallo(mensajeError(errorAlta, 'Ese recordatorio ya estaba preparado.'));

  revalidatePath('/facturacion/cobros');
  for (const n of nuevos) revalidatePath(`/facturacion/facturas/${n.factura_id}`);
  return { ok: true, mensaje: `✓ ${nuevos.length === 1 ? '1 recordatorio preparado' : `${nuevos.length} recordatorios preparados`}. Revísalos y envíalos desde tu correo.` };
}

export async function marcarRecordatorio(id: string, estado: 'marcado_enviado' | 'cancelado'): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data, error } = await supabase.from('recordatorios_cobro')
    .update({ estado, marcado_enviado_en: estado === 'marcado_enviado' ? new Date().toISOString() : null })
    .eq('id', id).eq('estado', 'preparado')
    .select('factura_id').maybeSingle();
  if (error) return fallo(mensajeError(error));
  if (!data) return fallo('Este recordatorio ya no está pendiente.');
  revalidatePath('/facturacion/cobros');
  revalidatePath(`/facturacion/facturas/${data.factura_id}`);
  return { ok: true, mensaje: estado === 'marcado_enviado' ? '✓ Marcado como enviado.' : 'Recordatorio descartado.' };
}

// ===========================================================================
// BANCO: importar el extracto y conciliar
// ===========================================================================

const MAX_EXTRACTO = 900 * 1024; // las acciones del servidor admiten 1 MB por envío

export async function importarExtracto(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const archivo = formData.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) return fallo('Elige el archivo CSV del extracto.');
  if (archivo.size > MAX_EXTRACTO) return fallo('El archivo pesa más de 900 KB: exporta un periodo más corto.');
  if (!/\.(csv|txt)$/i.test(archivo.name)) return fallo('El extracto tiene que ser un archivo .csv.');

  const { filas, errores } = leerExtracto(await archivo.text());
  if (filas.length === 0) {
    return fallo(errores.length ? `No se ha podido leer ninguna fila. ${errores.slice(0, 3).map((e) => `Línea ${e.linea}: ${e.motivo}`).join('. ')}.` : 'El archivo no tiene movimientos.');
  }

  const vistas = new Map<string, number>();
  const lote = archivo.name.slice(0, 120);
  const registros = filas.map((f) => {
    const base = claveFila(f, 0);
    const n = vistas.get(base) ?? 0;
    vistas.set(base, n + 1);
    return {
      fecha: f.fecha, concepto: f.concepto, importe: f.importe, referencia: f.referencia, lote,
      huella_fila: createHash('sha256').update(claveFila(f, n)).digest('hex'),
    };
  });

  // Las filas que ya estaban (misma huella) se saltan: importar dos veces el mismo archivo no duplica nada
  const { data, error } = await supabase.from('movimientos_banco')
    .upsert(registros, { onConflict: 'huella_fila', ignoreDuplicates: true })
    .select('id');
  if (error) return fallo(mensajeError(error));

  const nuevos = data?.length ?? 0;
  const repetidos = registros.length - nuevos;
  revalidatePath('/facturacion/banco');
  const mensaje = nuevos === 0
    ? `Ningún movimiento nuevo: ${repetidos === 1 ? 'el único del archivo ya estaba importado' : `los ${repetidos} del archivo ya estaban importados`}.`
    : `✓ ${nuevos} ${nuevos === 1 ? 'movimiento importado' : 'movimientos importados'}${repetidos ? `; ${repetidos} ya estaban y se han saltado` : ''}.`;
  return {
    ok: true,
    mensaje,
    aviso: errores.length ? `${errores.length} ${errores.length === 1 ? 'línea no se ha podido leer' : 'líneas no se han podido leer'}: ${errores.slice(0, 5).map((e) => `línea ${e.linea} (${e.motivo})`).join(', ')}.` : undefined,
    href: '/facturacion/banco',
    textoHref: 'Ver los movimientos',
  };
}

function revalidarBanco() {
  revalidatePath('/facturacion/banco');
  revalidatePath('/facturacion');
  revalidatePath('/facturacion/cobros');
  revalidatePath('/facturacion/gastos');
}

/** Movimiento del banco ↔ factura emitida (cobro) o factura de proveedor (pago). */
export async function conciliar(movimiento: string, tipo: 'factura' | 'gasto', documento: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!esUuid(movimiento) || !esUuid(documento)) return fallo('Datos no válidos.');
  const { error } = tipo === 'factura'
    ? await supabase.rpc('conciliar_cobro', { p_movimiento: movimiento, p_factura: documento })
    : await supabase.rpc('conciliar_pago', { p_movimiento: movimiento, p_factura_recibida: documento });
  if (error) return fallo(mensajeError(error));
  revalidarBanco();
  if (tipo === 'factura') revalidatePath(`/facturacion/facturas/${documento}`);
  else revalidatePath(`/facturacion/gastos/${documento}`);
  return { ok: true, mensaje: '✓ Conciliado.' };
}

/** Desde el modal «Elegir otra»: el documento llega en el formulario. */
export async function conciliarManual(formData: FormData): Promise<Resultado> {
  const movimiento = texto(formData, 'movimiento_id');
  const factura = texto(formData, 'factura_id');
  const gasto = texto(formData, 'factura_recibida_id');
  if (!esUuid(movimiento)) return fallo('Movimiento no válido.');
  if (esUuid(factura)) return conciliar(movimiento, 'factura', factura);
  if (esUuid(gasto)) return conciliar(movimiento, 'gasto', gasto);
  return fallo('Elige con qué factura se concilia.');
}

export async function deshacerConciliacion(movimiento: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.rpc('deshacer_conciliacion', { p_movimiento: movimiento });
  if (error) return fallo(mensajeError(error));
  revalidarBanco();
  return { ok: true, mensaje: 'Conciliación deshecha: el movimiento vuelve a estar por conciliar.' };
}

/** Comisiones, nóminas, impuestos…: movimientos que no corresponden a una factura. */
export async function marcarMovimiento(movimiento: string, estado: 'ignorado' | 'pendiente'): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data, error } = await supabase.from('movimientos_banco').update({ estado })
    .eq('id', movimiento).eq('estado', estado === 'ignorado' ? 'pendiente' : 'ignorado').select('id');
  if (error) return fallo(mensajeError(error));
  if (!data?.length) return fallo('El movimiento ya no está en ese estado.');
  revalidatePath('/facturacion/banco');
  return { ok: true, mensaje: estado === 'ignorado' ? 'Marcado como «no es de una factura».' : 'Vuelve a estar por conciliar.' };
}

// ===========================================================================
// SUSCRIPCIONES
// ===========================================================================

export async function guardarSuscripcion(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const empresa = texto(formData, 'empresa_id');
  const producto = texto(formData, 'producto_id');
  const impuesto = texto(formData, 'tipo_impuesto_id');
  const descripcion = texto(formData, 'descripcion');
  const periodicidad = texto(formData, 'periodicidad') as Periodicidad | null;
  const inicio = texto(formData, 'fecha_inicio') ?? hoyMadrid();
  const proxima = texto(formData, 'proxima_facturacion') ?? inicio;
  const fin = texto(formData, 'fecha_fin');
  const cantidad = aNumero(formData.get('cantidad'), 1);
  const precio = aNumero(formData.get('precio'), -1);

  if (!id && !esUuid(empresa)) return fallo('Elige el cliente.');
  if (!esUuid(producto)) return fallo('Elige el producto o servicio.');
  if (!esUuid(impuesto)) return fallo('Elige el IVA.');
  if (!descripcion || descripcion.length < 2) return fallo('Escribe qué se factura (aparece en cada factura).');
  if (!periodicidad || !PERIODOS.includes(periodicidad)) return fallo('Elige cada cuánto se factura.');
  if (cantidad <= 0) return fallo('La cantidad tiene que ser mayor que 0.');
  if (precio < 0) return fallo('Escribe el precio de cada periodo.');
  if (![inicio, proxima].every((d) => FECHA.test(d)) || (fin && !FECHA.test(fin))) return fallo('Revisa las fechas.');
  if (proxima < inicio) return fallo('La próxima factura no puede ser anterior al inicio.');
  if (fin && fin < inicio) return fallo('La fecha de fin no puede ser anterior al inicio.');

  const datos = {
    producto_id: producto, tipo_impuesto_id: impuesto, descripcion, periodicidad, cantidad, precio,
    fecha_inicio: inicio, proxima_facturacion: proxima, fecha_fin: fin,
  };
  if (id) {
    const { error } = await supabase.from('suscripciones').update(datos).eq('id', id);
    if (error) return fallo(mensajeError(error));
    revalidatePath(`/facturacion/suscripciones/${id}`);
    revalidatePath('/facturacion/suscripciones');
    return { ok: true, mensaje: 'Suscripción guardada.' };
  }
  const { data, error } = await supabase.from('suscripciones').insert({ ...datos, empresa_id: empresa }).select('id').single();
  if (error || !data) return fallo(error ? mensajeError(error) : 'No se pudo crear.');
  revalidatePath('/facturacion/suscripciones');
  redirect(`/facturacion/suscripciones/${data.id}`);
}

export async function cambiarEstadoSuscripcion(id: string, estado: Suscripcion['estado']): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data: s } = await supabase.from('suscripciones').select('estado').eq('id', id).maybeSingle();
  if (!s) return fallo('No se encuentra la suscripción.');
  if (s.estado === 'cancelada') return fallo('Una suscripción cancelada no se reactiva: crea una nueva.');
  const cambios: Partial<Suscripcion> = { estado };
  if (estado === 'cancelada') cambios.fecha_fin = hoyMadrid();
  const { error } = await supabase.from('suscripciones').update(cambios).eq('id', id);
  if (error) return fallo(mensajeError(error));
  revalidatePath(`/facturacion/suscripciones/${id}`);
  revalidatePath('/facturacion/suscripciones');
  const texto_ = { activa: 'Suscripción reanudada.', pausada: 'Suscripción en pausa: no se facturará hasta reanudarla.', cancelada: 'Suscripción cancelada.' }[estado];
  return { ok: true, mensaje: texto_ };
}

/** Consumo extra del periodo (horas, restauraciones…): se añade a la próxima factura. */
export async function guardarConsumo(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const suscripcion = texto(formData, 'suscripcion_id');
  const concepto = texto(formData, 'concepto');
  const cantidad = aNumero(formData.get('cantidad'), 0);
  const precio = aNumero(formData.get('precio_unitario'), -1);
  const dia = texto(formData, 'fecha') ?? hoyMadrid();
  if (!esUuid(suscripcion)) return fallo('Suscripción no válida.');
  if (!concepto || concepto.length < 2) return fallo('Escribe el concepto.');
  if (cantidad <= 0) return fallo('La cantidad tiene que ser mayor que 0.');
  if (precio < 0) return fallo('Escribe el precio por unidad.');
  if (!FECHA.test(dia)) return fallo('Revisa la fecha.');

  const { error } = await supabase.from('consumos').insert({ suscripcion_id: suscripcion, concepto, cantidad, precio_unitario: precio, fecha: dia });
  if (error) return fallo(mensajeError(error));
  revalidatePath(`/facturacion/suscripciones/${suscripcion}`);
  return { ok: true, mensaje: 'Consumo añadido: irá en la próxima factura.' };
}

export async function quitarConsumo(id: string, suscripcion: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data, error } = await supabase.from('consumos').delete().eq('id', id).is('factura_id', null).select('id');
  if (error) return fallo(mensajeError(error));
  if (!data?.length) return fallo('Ese consumo ya está facturado: no se puede quitar.');
  revalidatePath(`/facturacion/suscripciones/${suscripcion}`);
  return OK;
}

/** Crea los borradores de los periodos vencidos (DV7: borradores, no facturas emitidas). */
export async function facturarSuscripciones(): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data, error } = await supabase.rpc('facturar_suscripciones', { p_hasta: hoyMadrid() });
  if (error) return fallo(mensajeError(error));
  revalidatePath('/facturacion/suscripciones');
  revalidatePath('/facturacion');
  const n = Number(data ?? 0);
  if (n === 0) return { ok: true, mensaje: 'No hay periodos por facturar hoy.' };
  return {
    ok: true,
    mensaje: `✓ ${n === 1 ? 'Se ha creado 1 borrador' : `Se han creado ${n} borradores`} de factura.`,
    aviso: 'Revísalos y emítelos desde Facturas → Borradores.',
    href: '/facturacion?estado=borrador',
    textoHref: 'Ver los borradores',
  };
}

// ===========================================================================
// GASTOS (facturas de proveedor)
// ===========================================================================

export async function guardarGasto(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const proveedor = texto(formData, 'proveedor_id');
  const numero = texto(formData, 'numero_proveedor');
  const expedicion = texto(formData, 'fecha_expedicion');
  const vencimiento = texto(formData, 'fecha_vencimiento');
  const base = redondear(aNumero(formData.get('base_imponible'), NaN));
  const cuota = redondear(aNumero(formData.get('cuota_iva'), 0));
  const retencion = redondear(aNumero(formData.get('retencion'), 0));

  if (!esUuid(proveedor)) return fallo('Elige el proveedor.');
  if (!numero) return fallo('Escribe el número de la factura del proveedor.');
  if (!expedicion || !FECHA.test(expedicion)) return fallo('Escribe la fecha de la factura.');
  if (vencimiento && (!FECHA.test(vencimiento) || vencimiento < expedicion)) return fallo('El vencimiento no puede ser anterior a la fecha de la factura.');
  if (!Number.isFinite(base)) return fallo('Escribe la base imponible.');
  if (retencion < 0) return fallo('La retención no puede ser negativa.');

  const datos = {
    proveedor_id: proveedor,
    numero_proveedor: numero,
    fecha_expedicion: expedicion,
    fecha_vencimiento: vencimiento,
    concepto: texto(formData, 'concepto'),
    base_imponible: base,
    cuota_iva: cuota,
    retencion,
    total: redondear(base + cuota - retencion),
    categoria_gasto: texto(formData, 'categoria_gasto'),
    archivo_path: texto(formData, 'archivo_path'),
  };
  const duplicado = 'Ese proveedor ya tiene una factura con ese número.';

  if (id) {
    const { data: actual } = await supabase.from('facturas_recibidas').select('estado').eq('id', id).maybeSingle();
    if (actual?.estado === 'pagada') return fallo('Esta factura ya está pagada: deshaz el pago para cambiarla.');
    const { error } = await supabase.from('facturas_recibidas').update(datos).eq('id', id);
    if (error) return fallo(mensajeError(error, duplicado));
    revalidatePath(`/facturacion/gastos/${id}`);
    revalidatePath('/facturacion/gastos');
    return { ok: true, mensaje: 'Factura de proveedor guardada.' };
  }
  const revisada = formData.get('revisada') === 'si';
  // Fase 8: si la rellenó la IA, se guarda lo que leyó (para comparar con lo que se corrigió)
  const ocr = texto(formData, 'origen') === 'ocr';
  let datosOcr: unknown = null;
  if (ocr) {
    try { datosOcr = JSON.parse(String(formData.get('datos_ocr') ?? '').slice(0, 4000)); } catch { datosOcr = null; }
  }
  const { data, error } = await supabase.from('facturas_recibidas')
    .insert({
      ...datos, estado: revisada ? 'pendiente_pago' : 'pendiente_revision',
      ...(ocr ? { origen: 'ocr' as const, datos_ocr: datosOcr as Record<string, unknown> | null } : {}),
    })
    .select('id').single();
  if (error || !data) return fallo(error ? mensajeError(error, duplicado) : 'No se pudo guardar.');
  revalidatePath('/facturacion/gastos');
  redirect(`/facturacion/gastos/${data.id}`);
}

export async function marcarGastoRevisado(id: string): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data, error } = await supabase.from('facturas_recibidas')
    .update({ estado: 'pendiente_pago', revisada_por: perfil?.id ?? null })
    .eq('id', id).eq('estado', 'pendiente_revision').select('id');
  if (error) return fallo(mensajeError(error));
  if (!data?.length) return fallo('Esta factura ya estaba revisada.');
  revalidatePath(`/facturacion/gastos/${id}`);
  revalidatePath('/facturacion/gastos');
  return { ok: true, mensaje: '✓ Revisada: queda pendiente de pago.' };
}

/** Pago a mano (sin movimiento del banco). Con movimiento, se hace desde Banco. */
export async function marcarGastoPagado(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const dia = texto(formData, 'fecha_pago') ?? hoyMadrid();
  if (!esUuid(id)) return fallo('Factura no válida.');
  if (!FECHA.test(dia) || dia > hoyMadrid()) return fallo('La fecha de pago no puede ser futura.');
  const { data, error } = await supabase.from('facturas_recibidas')
    .update({ estado: 'pagada', fecha_pago: dia })
    .eq('id', id).neq('estado', 'pagada').select('id');
  if (error) return fallo(mensajeError(error));
  if (!data?.length) return fallo('Esta factura ya estaba pagada.');
  revalidatePath(`/facturacion/gastos/${id}`);
  revalidatePath('/facturacion/gastos');
  return { ok: true, mensaje: '✓ Marcada como pagada.' };
}

export async function deshacerPagoGasto(id: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { data: g } = await supabase.from('facturas_recibidas').select('estado, movimiento_banco_id').eq('id', id).maybeSingle();
  const gasto = g as Pick<FacturaRecibida, 'estado' | 'movimiento_banco_id'> | null;
  if (!gasto || gasto.estado !== 'pagada') return fallo('Esta factura no está pagada.');
  if (gasto.movimiento_banco_id) return fallo('El pago viene del banco: deshazlo desde Banco → Conciliados.');
  const { error } = await supabase.from('facturas_recibidas').update({ estado: 'pendiente_pago', fecha_pago: null }).eq('id', id);
  if (error) return fallo(mensajeError(error));
  revalidatePath(`/facturacion/gastos/${id}`);
  revalidatePath('/facturacion/gastos');
  return { ok: true, mensaje: 'Pago deshecho: vuelve a estar por pagar.' };
}

// ===========================================================================
// PROVEEDORES
// ===========================================================================

export async function guardarProveedor(formData: FormData): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const id = texto(formData, 'id');
  const nombre = texto(formData, 'nombre');
  const nif = texto(formData, 'nif')?.toUpperCase().replace(/[\s-]/g, '') ?? null;
  const email = texto(formData, 'email');
  if (!nombre || nombre.length < 2) return fallo('Escribe el nombre del proveedor.');
  if (nif && !/^[A-Z0-9]{9}$/.test(nif)) return fallo('El NIF tiene 9 caracteres, por ejemplo B12345678.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fallo('Revisa el correo.');

  const datos = {
    nombre, nif, email,
    telefono: texto(formData, 'telefono'),
    direccion: texto(formData, 'direccion'),
    categoria_gasto: texto(formData, 'categoria_gasto'),
    notas: texto(formData, 'notas'),
  };
  const duplicado = 'Ya hay un proveedor con ese NIF.';
  const { error } = id
    ? await supabase.from('proveedores').update(datos).eq('id', id)
    : await supabase.from('proveedores').insert(datos);
  if (error) return fallo(mensajeError(error, duplicado));
  revalidatePath('/facturacion/proveedores');
  revalidatePath('/facturacion/gastos');
  return { ok: true, mensaje: id ? 'Proveedor guardado.' : `✓ Proveedor ${nombre} creado.` };
}

/** Un proveedor no se borra (tiene facturas): se desactiva y deja de salir al registrar gastos. */
export async function cambiarActivoProveedor(id: string, activo: boolean): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionFinanzas();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  const { error } = await supabase.from('proveedores').update({ activo }).eq('id', id);
  if (error) return fallo(mensajeError(error));
  revalidatePath('/facturacion/proveedores');
  return { ok: true, mensaje: activo ? 'Proveedor activado.' : 'Proveedor desactivado.' };
}
