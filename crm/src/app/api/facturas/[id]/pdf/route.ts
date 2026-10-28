import { generarPdf } from '@/lib/pdf/documento';
import { datosPdfFactura } from '@/lib/pdf/cargar';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/** PDF de una factura (se genera al pedirlo; RLS decide si se puede ver). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const datos = await datosPdfFactura(supabase, id);
  if (!datos) return new Response('Factura no encontrada.', { status: 404 });
  const pdf = await generarPdf(datos);
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${datos.numero}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
