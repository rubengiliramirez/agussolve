'use server';

import { revalidatePath } from 'next/cache';

import { configuracionAgente, type Registro } from '@/lib/agente/bucle';
import { leerFactura, TIPOS_DOCUMENTO, type FacturaLeida } from '@/lib/agente/ocr';
import { mensajeError } from '@/lib/errores';
import { fallo, sesionActual, tieneRol, type Resultado } from '@/lib/sesion';

/**
 * Leer una factura de proveedor con IA (fase 8). Solo admin y
 * administración (los que registran gastos). Devuelve los datos para
 * rellenar el formulario: no guarda el gasto; lo guarda la persona tras
 * revisarlo.
 */

const MAXIMO = 900 * 1024; // las acciones del servidor admiten 1 MB; las fotos se reducen antes en el navegador

export interface Lectura extends Resultado {
  datos?: FacturaLeida;
  avisos?: string[];
  proveedor?: { id: string; nombre: string } | null;
}

export async function leerFacturaProveedor(formData: FormData): Promise<Lectura> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil || !tieneRol(perfil, 'admin', 'administracion')) return fallo('Solo administración puede registrar gastos.');
  if (!configuracionAgente().configurado) return fallo('La lectura con IA no está configurada (falta OPENROUTER_API_KEY).');

  const archivo = formData.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) return fallo('Elige una foto o un PDF de la factura.');
  if (archivo.size > MAXIMO) return fallo('El archivo pesa más de 900 KB. Si es un PDF escaneado, haz una foto de la factura.');
  const tipo = archivo.type as (typeof TIPOS_DOCUMENTO)[number];
  if (!TIPOS_DOCUMENTO.includes(tipo)) return fallo('Formato no admitido: usa JPG, PNG, WebP o PDF.');

  // Queda en el registro del agente, en una conversación de tipo «ocr»
  const { data: conv } = await supabase.from('agente_conversaciones')
    .insert({ canal: 'ocr', titulo: `Factura de proveedor: ${archivo.name}`.slice(0, 80) }).select('id').single();
  const guardar = async (r: Registro) => {
    const { data } = await supabase.from('agente_registros')
      .insert({ ...r, conversacion_id: conv?.id ?? null, usuario_id: perfil.id }).select('id').single();
    return data?.id ?? null;
  };

  try {
    const base64 = Buffer.from(await archivo.arrayBuffer()).toString('base64');
    const { datos, avisos } = await leerFactura({ nombre: archivo.name, tipo, base64 }, guardar);

    // ¿Ya existe el proveedor? Primero por NIF; si no, por nombre
    let proveedor: Lectura['proveedor'] = null;
    if (datos.proveedor_nif) {
      const { data } = await supabase.from('proveedores').select('id, nombre').eq('nif', datos.proveedor_nif).maybeSingle();
      proveedor = data;
    }
    if (!proveedor && datos.proveedor_nombre) {
      const nombre = datos.proveedor_nombre.replace(/[,()"'\\%_*:]/g, ' ').trim();
      const { data } = await supabase.from('proveedores').select('id, nombre').ilike('nombre', `%${nombre}%`).limit(1);
      proveedor = data?.[0] ?? null;
    }
    revalidatePath('/asistente/registro');
    return { ok: true, datos, avisos, proveedor };
  } catch (e) {
    return fallo(e instanceof Error ? e.message : 'No se pudo leer la factura.');
  }
}

/** Alta rápida del proveedor que ha leído la IA (la persona lo pide con un botón). */
export async function crearProveedorLeido(nombre: string, nif: string | null): Promise<Resultado & { id?: string }> {
  const { supabase, perfil } = await sesionActual();
  if (!perfil || !tieneRol(perfil, 'admin', 'administracion')) return fallo('Solo administración puede crear proveedores.');
  const limpio = nombre.trim().slice(0, 160);
  const nifLimpio = nif?.toUpperCase().replace(/[\s.-]/g, '') || null;
  if (limpio.length < 2) return fallo('Falta el nombre del proveedor.');
  if (nifLimpio && !/^[A-Z0-9]{9}$/.test(nifLimpio)) return fallo('El NIF leído no es válido: crea el proveedor a mano.');
  const { data, error } = await supabase.from('proveedores').insert({ nombre: limpio, nif: nifLimpio, notas: 'Creado al leer una factura con IA' }).select('id').single();
  if (error || !data) return fallo(error ? mensajeError(error, 'Ya hay un proveedor con ese NIF.') : 'No se pudo crear.');
  revalidatePath('/facturacion/proveedores');
  return { ok: true, id: data.id, mensaje: `✓ Proveedor ${limpio} creado.` };
}
