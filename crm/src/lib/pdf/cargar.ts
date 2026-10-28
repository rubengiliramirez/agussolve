import 'server-only';

import { fecha } from '@/lib/formato';
import type { DocumentoPdf, Parte } from '@/lib/pdf/documento';
import { textoQr } from '@/lib/qr';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AVISO_VERIFACTU, ETIQUETAS_TIPO_FACTURA, type FacturaLinea, type FacturaVista } from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO, type PresupuestoLinea, type PresupuestoVista } from '@/types/ventas';

/**
 * Prepara los datos de un PDF con la sesión de quien lo pide: si RLS no le
 * deja ver la factura o el presupuesto, no hay PDF.
 */
type Cliente = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Ficha = Record<string, string | null | undefined>;

function parte(datos: Ficha | null | undefined, clave: 'razon_social' | 'nombre'): Parte {
  const d = datos ?? {};
  return {
    nombre: d[clave] ?? '',
    nif: d.nif ?? d.cif ?? null,
    // (la provincia solo si no es la misma ciudad: «Zaragoza Zaragoza» no)
    lineas: [d.direccion, [d.codigo_postal, d.ciudad, d.provincia !== d.ciudad ? d.provincia : null].filter(Boolean).join(' '), d.email, d.telefono],
  };
}

export async function datosPdfFactura(supabase: Cliente, id: string): Promise<DocumentoPdf | null> {
  const { data } = await supabase.from('vista_facturas').select('*').eq('id', id).maybeSingle();
  if (!data) return null;
  const f = data as FacturaVista;
  const { data: lineas } = await supabase.from('factura_lineas').select('*').eq('factura_id', id).order('orden').order('fecha_creacion');

  // Emitida: los datos copiados al emitir (no cambian). Borrador: los de ahora.
  let emisor = f.emisor as Ficha | null;
  let receptor = f.receptor as Ficha | null;
  if (f.estado === 'borrador') {
    const [{ data: d }, { data: e }] = await Promise.all([
      supabase.from('datos_emisor').select('*').eq('id', 1).maybeSingle(),
      supabase.from('empresas').select('nombre, cif, direccion, codigo_postal, ciudad, provincia, email_facturacion').eq('id', f.empresa_id).single(),
    ]);
    emisor = d as Ficha | null;
    receptor = e ? { ...e, nif: e.cif, email: e.email_facturacion } as Ficha : null;
  }

  const titulo = f.tipo === 'ordinaria' ? 'FACTURA' : f.tipo === 'abono' ? 'FACTURA DE ABONO' : 'FACTURA RECTIFICATIVA';
  return {
    titulo,
    numero: f.codigo ?? 'BORRADOR',
    datos: [
      ['Fecha de factura', f.fecha_expedicion ? fecha(f.fecha_expedicion) : 'al emitir'],
      ...(f.fecha_operacion && f.fecha_operacion !== f.fecha_expedicion ? [['Fecha de operación', fecha(f.fecha_operacion)] as [string, string]] : []),
      ...(f.fecha_vencimiento ? [['Vencimiento', fecha(f.fecha_vencimiento)] as [string, string]] : []),
      ['Forma de pago', ETIQUETAS_FORMA_PAGO[f.forma_pago]],
    ],
    emisor: { ...parte(emisor, 'razon_social'), lineas: [...parte(emisor, 'razon_social').lineas, emisor?.iban && f.forma_pago === 'transferencia' ? `IBAN ${emisor.iban}` : null] },
    receptor: parte(receptor, 'nombre'),
    lineas: (lineas ?? []) as FacturaLinea[],
    rectifica: f.factura_origen_codigo ? { codigo: f.factura_origen_codigo, motivo: f.motivo_rectificacion ?? '' } : null,
    notas: f.notas,
    pie: emisor?.pie_factura ?? null,
    qr: f.estado === 'emitida' ? {
      texto: textoQr(f),
      leyenda: [
        `${ETIQUETAS_TIPO_FACTURA[f.tipo]} ${f.codigo} · registro n.º ${f.num_registro}`,
        `Huella: ${f.huella}`,
        AVISO_VERIFACTU,
      ],
    } : null,
    marcaAgua: f.estado === 'borrador' ? 'BORRADOR · SIN VALIDEZ' : null,
  };
}

export async function datosPdfPresupuesto(supabase: Cliente, id: string): Promise<DocumentoPdf | null> {
  const { data } = await supabase.from('vista_presupuestos').select('*').eq('id', id).maybeSingle();
  if (!data) return null;
  const p = data as PresupuestoVista;
  const [{ data: lineas }, { data: emisor }, { data: empresa }] = await Promise.all([
    supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', id).order('orden').order('fecha_creacion'),
    supabase.from('datos_emisor').select('*').eq('id', 1).maybeSingle(),
    supabase.from('empresas').select('nombre, cif, direccion, codigo_postal, ciudad, provincia').eq('id', p.empresa_id).single(),
  ]);
  return {
    titulo: 'PRESUPUESTO',
    numero: p.numero,
    datos: [
      ['Fecha', fecha(p.fecha_emision)],
      ['Válido hasta', fecha(p.valido_hasta)],
      ['Pago', p.dias_pago === 0 ? 'al contado' : `a ${p.dias_pago} días`],
      ...(p.fecha_entrega_prevista ? [['Entrega prevista', fecha(p.fecha_entrega_prevista)] as [string, string]] : []),
    ],
    emisor: parte(emisor as Ficha | null, 'razon_social'),
    receptor: parte(empresa ? { ...empresa, nif: empresa.cif } as Ficha : null, 'nombre'),
    lineas: (lineas ?? []) as PresupuestoLinea[],
    condiciones: p.condiciones,
    pie: (emisor as Ficha | null)?.pie_factura ?? null,
    marcaAgua: p.estado === 'borrador' ? 'BORRADOR' : null,
  };
}
