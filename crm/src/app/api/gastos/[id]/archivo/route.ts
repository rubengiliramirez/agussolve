import { NextResponse } from 'next/server';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { BUCKET_GASTOS } from '@/types/facturacion';

/**
 * Abre el PDF o la foto de una factura de proveedor con un enlace firmado de
 * un minuto. El bucket es privado: RLS de la tabla y del bucket deciden si
 * se puede ver (solo admin y administración).
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from('facturas_recibidas').select('archivo_path').eq('id', id).maybeSingle();
  const ruta = (data as { archivo_path: string | null } | null)?.archivo_path;
  if (!ruta) return new Response('Archivo no encontrado.', { status: 404 });

  const { data: firmado } = await supabase.storage.from(BUCKET_GASTOS).createSignedUrl(ruta, 60);
  if (!firmado?.signedUrl) return new Response('Archivo no encontrado.', { status: 404 });
  return NextResponse.redirect(firmado.signedUrl, { headers: { 'Cache-Control': 'private, no-store' } });
}
