import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CabeceraPagina, MigasPan } from '@/components/ui';
import { EditorPagina } from '@/components/web/EditorPagina';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { cargarBorrador } from '@/lib/web/borrador';
import { urlRecurso } from '@/lib/web/utilidades';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pantalla 4 del plan: editor de las secciones de una página. */
export default async function EditorPaginaPage({
  params,
}: {
  params: Promise<{ id: string; pagina: string }>;
}) {
  const { id, pagina: paginaId } = await params;
  if (!UUID.test(id) || !UUID.test(paginaId)) notFound();

  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');

  const borrador = await cargarBorrador(supabase, id);
  if (!borrador) notFound();
  const { sitio, paginas, secciones, recursos, instantanea } = borrador;
  const pagina = paginas.find((p) => p.id === paginaId);
  if (!pagina) notFound();

  const normales = paginas.filter((p) => p.tipo === 'normal');
  const ficha = `/web/${sitio.id}?pestana=paginas&pagina=${pagina.id}`;

  return (
    <>
      <MigasPan items={[
        { texto: 'Web', href: '/web' },
        { texto: sitio.nombre, href: `/web/${sitio.id}` },
        { texto: pagina.titulo },
      ]} />
      <CabeceraPagina sobretitulo={`Contenido de la web ${sitio.nombre}`} titulo={pagina.titulo}>
        <Link href={ficha} className="inline-flex min-h-11 items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary hover:bg-surface-container-high">
          ← Volver a la web
        </Link>
      </CabeceraPagina>

      {/* Saltar a otra página sin volver a la ficha */}
      {normales.length > 1 && (
        <nav aria-label="Páginas de la web" className="mb-space-lg flex flex-wrap gap-1">
          {normales.map((p) => (
            <Link key={p.id} href={`/web/${sitio.id}/paginas/${p.id}`} aria-current={p.id === pagina.id ? 'page' : undefined}
              className={[
                'inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[13px] font-bold',
                p.id === pagina.id ? 'bg-surface-container-highest text-primary' : 'text-secondary hover:bg-surface-container-low',
              ].join(' ')}>
              {p.titulo}
            </Link>
          ))}
        </nav>
      )}

      {pagina.tipo !== 'normal' ? (
        <p className="max-w-2xl rounded-lg bg-surface-container-low p-space-md font-body-md text-[14px] text-on-surface">
          «{pagina.titulo}» se genera sola con los datos de {sitio.empresa.nombre} y no tiene secciones que editar.
          Para cambiarla, completa la <Link href={`/empresas/${sitio.empresa.id}`} className="font-bold text-secondary underline">ficha de la empresa</Link>.
        </p>
      ) : (
        <EditorPagina
          // key: al cambiar de página se empieza de cero (sin arrastrar el estado de la anterior)
          key={pagina.id}
          sitioId={sitio.id}
          paginaId={pagina.id}
          paginaTitulo={pagina.titulo}
          paginaRuta={pagina.ruta}
          seccionesIniciales={secciones.filter((s) => s.pagina_id === pagina.id)}
          instantanea={instantanea}
          recursosIniciales={recursos.map((r) => ({
            id: r.id, url: urlRecurso(r.ruta), alt: r.texto_alternativo ?? '', nombre: r.nombre_original, ancho: r.ancho, alto: r.alto,
          }))}
          puedeEditar={puedeEditar && sitio.estado !== 'archivada'}
        />
      )}
    </>
  );
}
