import Link from 'next/link';

import { CabeceraPagina, MigasPan, Tarjeta } from '@/components/ui';
import { AsistenteNuevaWeb, type EmpresaOpcion, type PlantillaOpcion } from '@/components/web/AsistenteNuevaWeb';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { existePlantilla } from '@/lib/web/plantillas';

export const dynamic = 'force-dynamic';

/** Pantalla 2 del plan: asistente «Nueva web» en tres pasos. */
export default async function NuevaWebPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');
  const { empresa } = await searchParams;

  const migas = <MigasPan items={[{ texto: 'Web', href: '/web' }, { texto: 'Webs', href: '/web' }, { texto: 'Nueva web' }]} />;

  if (!puedeEditar) {
    return (
      <>
        {migas}
        <CabeceraPagina sobretitulo="Web" titulo="Nueva web" />
        <p className="rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
          Crear webs lo hace el equipo comercial o un administrador. <Link href="/web" className="font-bold text-secondary underline">Volver a las webs</Link>
        </p>
      </>
    );
  }

  const [empresasRes, plantillasRes] = await Promise.all([
    supabase.from('empresas')
      .select('id, nombre, cif, ciudad, direccion, codigo_postal, provincia, telefono, email_facturacion')
      .order('nombre'),
    supabase.from('plantillas_web').select('clave, nombre, descripcion, sector').eq('activa', true).order('orden'),
  ]);
  const empresas = comprobar(empresasRes, 'las empresas') as EmpresaOpcion[];
  // Solo las del catálogo que también existen en el código (DW4)
  const plantillas = (comprobar(plantillasRes, 'las plantillas') as PlantillaOpcion[]).filter((p) => existePlantilla(p.clave));

  return (
    <>
      {migas}
      <CabeceraPagina sobretitulo="Web" titulo="Nueva web" />
      <Tarjeta className="p-space-lg">
        <AsistenteNuevaWeb empresas={empresas} plantillas={plantillas} empresaInicial={empresa} />
      </Tarjeta>
    </>
  );
}
