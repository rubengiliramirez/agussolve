import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  archivarSitio, borrarPagina, borrarSitio, guardarAjustes, guardarPagina, moverPagina, recuperarSitio, restaurarVersion,
} from '@/app/actions/web';
import { FormularioModal } from '@/components/FormularioModal';
import { MenuAcciones } from '@/components/MenuAcciones';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CabeceraPagina, Campo, ChipEstado, claseInput, claseTh, MigasPan, Tarjeta, TituloSeccion } from '@/components/ui';
import { BibliotecaImagenes } from '@/components/web/BibliotecaImagenes';
import { CamposPagina } from '@/components/web/CamposPagina';
import { FormularioDiseno } from '@/components/web/FormularioDiseno';
import { FormularioEnLinea } from '@/components/web/FormularioEnLinea';
import { ListaMensajes, type FilaMensaje } from '@/components/web/ListaMensajes';
import { PublicarWeb } from '@/components/web/PublicarWeb';
import { VistaPrevia } from '@/components/web/VistaPrevia';
import { fecha, plural } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { cargarBorrador } from '@/lib/web/borrador';
import { generarPagina } from '@/lib/web/generar';
import { datosLegalesQueFaltan } from '@/lib/web/legal';
import { existePlantilla } from '@/lib/web/plantillas';
import { cambiaronDatosLegales, comprobarPublicacion, imagenesDeVersion } from '@/lib/web/publicacion';
import type { Instantanea } from '@/lib/web/tipos';
import { urlRecurso } from '@/lib/web/utilidades';
import { ESTADO_SITIO, tieneCambiosSinPublicar } from '@/types/web';

export const dynamic = 'force-dynamic';

const PESTANAS = [
  { valor: 'paginas', titulo: 'Páginas' },
  { valor: 'diseno', titulo: 'Diseño' },
  { valor: 'imagenes', titulo: 'Imágenes' },
  { valor: 'versiones', titulo: 'Versiones' },
  { valor: 'mensajes', titulo: 'Mensajes' },
  { valor: 'ajustes', titulo: 'Ajustes' },
] as const;
type Pestana = (typeof PESTANAS)[number]['valor'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function unir(lista: string[]): string {
  return lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
}

/** Pantalla 3 del plan: ficha de una web con sus pestañas. */
export default async function FichaWebPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pestana?: string; pagina?: string; version?: string; vpagina?: string; mensaje?: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const p = await searchParams;
  const pestana: Pestana = PESTANAS.some((x) => x.valor === p.pestana) ? (p.pestana as Pestana) : 'paginas';

  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');
  const esAdmin = tieneRol(perfil, 'admin');

  const borrador = await cargarBorrador(supabase, id);
  if (!borrador) notFound();
  const { sitio, paginas, secciones, recursos, instantanea, imagenes } = borrador;

  const [versionesRes, mensajesRes, suscripcionesRes, plantillasRes, publicadaRes] = await Promise.all([
    supabase.from('versiones_web').select('id, numero, nota, fecha, autor:perfiles(nombre_completo)')
      .eq('sitio_id', id).order('numero', { ascending: false }),
    supabase.from('mensajes_web').select('id, sitio_id, nombre, email, telefono, mensaje, leido, fecha', { count: 'exact' })
      .eq('sitio_id', id).order('fecha', { ascending: false }).limit(pestana === 'mensajes' ? 100 : 1),
    pestana === 'ajustes'
      ? supabase.from('suscripciones').select('id, descripcion, estado').eq('empresa_id', sitio.empresa.id).order('fecha_creacion', { ascending: false })
      : Promise.resolve({ data: [] }),
    pestana === 'ajustes'
      ? supabase.from('plantillas_web').select('clave, nombre, activa').order('orden')
      : Promise.resolve({ data: [] }),
    // La versión que ve el visitante: para saber si los datos legales han cambiado desde entonces
    sitio.version_publicada
      ? supabase.from('versiones_web').select('instantanea').eq('sitio_id', id).eq('numero', sitio.version_publicada).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const versiones = (versionesRes.data ?? []) as unknown as Array<{
    id: string; numero: number; nota: string | null; fecha: string; autor: { nombre_completo: string } | null;
  }>;
  const numVersiones = versiones.length;
  const instPublicada = (publicadaRes.data as { instantanea: Instantanea } | null)?.instantanea ?? null;
  const numMensajes = mensajesRes.count ?? 0;
  const mensajes = ((mensajesRes.data ?? []) as unknown as FilaMensaje[]).map((m) => ({ ...m, sitio: { nombre: sitio.nombre, direccion: sitio.direccion } }));
  const mensajeAbierto = pestana === 'mensajes' ? mensajes.find((m) => m.id === p.mensaje) ?? null : null;

  const normales = paginas.filter((x) => x.tipo === 'normal');
  const legales = paginas.filter((x) => x.tipo !== 'normal');
  const seleccionada = paginas.find((x) => x.id === p.pagina) ?? paginas.find((x) => x.es_inicio) ?? paginas[0];
  const enlace = (cambios: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ pestana, pagina: p.pagina, ...cambios })) if (v) q.set(k, v);
    return `/web/${id}?${q.toString()}`;
  };

  const faltanLegales = datosLegalesQueFaltan(instantanea.empresa);
  const cambiosSinPublicar = sitio.estado === 'publicada' && tieneCambiosSinPublicar(sitio);
  const legalesCambiados = sitio.estado === 'publicada' && !!instPublicada && cambiaronDatosLegales(instPublicada.empresa, instantanea.empresa);
  const comprobacion = comprobarPublicacion(instantanea, imagenes, !!sitio.suscripcion_id, sitio.empresa.id);
  // Hay algo que publicar si nunca se publicó, si está como borrador o si cambió algo desde la última versión
  const hayQuePublicar = sitio.estado === 'borrador' || cambiosSinPublicar || legalesCambiados;
  const siguienteVersion = (versiones[0]?.numero ?? 0) + 1;

  // Pestaña Versiones: la versión que se está mirando (por defecto, la publicada)
  const numeroVista = Number.parseInt(p.version ?? '', 10) || sitio.version_publicada || versiones[0]?.numero || 0;
  const versionVista = pestana === 'versiones' ? versiones.find((v) => v.numero === numeroVista) ?? null : null;
  const instVista = versionVista
    ? versionVista.numero === sitio.version_publicada && instPublicada
      ? instPublicada
      : ((await supabase.from('versiones_web').select('instantanea').eq('id', versionVista.id).maybeSingle()).data?.instantanea as Instantanea | undefined) ?? null
    : null;
  const sinSuscripcion = sitio.estado === 'publicada' && !sitio.suscripcion_id;
  const urlWeb = `/w/${sitio.direccion}`;

  const confirmarBorrado = [
    `¿Borrar la web «${sitio.nombre}»?`,
    sitio.estado === 'publicada' ? `Está publicada en ${urlWeb} y dejará de verse.` : '',
    `También se borrarán ${plural(paginas.length, 'página')}, ${plural(numVersiones, 'versión', 'versiones')}, ${plural(numMensajes, 'mensaje')} y sus imágenes.`,
    'No se puede deshacer.',
  ].filter(Boolean).join(' ');

  return (
    <>
      <MigasPan items={[{ texto: 'Web', href: '/web' }, { texto: 'Webs', href: '/web' }, { texto: sitio.nombre }]} />
      <CabeceraPagina sobretitulo={`Web de ${sitio.empresa.nombre}`} titulo={sitio.nombre}>
        <div className="flex flex-wrap items-center gap-space-sm">
        {sitio.estado === 'publicada' && (
          <a href={urlWeb} target="_blank" rel="noopener"
            className="inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[14px] font-bold text-secondary hover:bg-surface-container-low">
            Ver web publicada ↗
          </a>
        )}
        {puedeEditar && sitio.estado !== 'archivada' && (hayQuePublicar ? (
          <PublicarWeb
            sitioId={sitio.id} esAdmin={esAdmin} comprobacion={comprobacion} siguienteVersion={siguienteVersion}
            textoBoton={esAdmin ? (sitio.version_publicada ? 'Publicar cambios' : 'Publicar web') : 'Solicitar publicación'}
          />
        ) : (
          <span className="font-body-sm text-[13px] font-semibold text-on-secondary-fixed-variant">✓ Publicada y al día</span>
        ))}
        {esAdmin && (
          <MenuAcciones>
            {sitio.estado === 'publicada' && (
              <BotonAccion
                accion={archivarSitio.bind(null, sitio.id)}
                texto="Archivar web" textoPendiente="Archivando…" peligroso
                confirmar={`¿Archivar «${sitio.nombre}»? Dejará de verse en ${urlWeb} hasta que se recupere y se publique otra vez. No se borra nada.`}
                textoConfirmar="Archivar web"
              />
            )}
            {sitio.estado === 'archivada' && (
              <BotonAccion accion={recuperarSitio.bind(null, sitio.id)} texto="Recuperar como borrador" textoPendiente="Recuperando…" />
            )}
            <BotonAccion
              accion={borrarSitio.bind(null, sitio.id)}
              texto="Borrar web" textoPendiente="Borrando…" peligroso irAlTerminar
              confirmar={confirmarBorrado} textoConfirmar="Borrar web"
            />
          </MenuAcciones>
        )}
        </div>
      </CabeceraPagina>

      {/* Estado y avisos que llevan a la acción (ficha 17) */}
      <div className="mb-space-lg flex flex-wrap items-center gap-x-space-md gap-y-space-sm">
        <ChipEstado estado={ESTADO_SITIO[sitio.estado]} />
        <span className="font-mono text-[12px] text-on-surface-variant">{urlWeb}</span>
        <span className="font-body-sm text-[13px] text-on-surface-variant">
          Plantilla {sitio.plantilla.charAt(0).toUpperCase() + sitio.plantilla.slice(1)} · {sitio.version_publicada ? `versión ${sitio.version_publicada} publicada el ${fecha(sitio.fecha_publicacion)}` : 'sin publicar todavía'}
        </span>
      </div>
      {(cambiosSinPublicar || faltanLegales.length > 0 || sinSuscripcion || legalesCambiados || sitio.estado === 'archivada') && (
        <ul className="mb-space-lg space-y-space-sm">
          {sitio.estado === 'archivada' && (
            <li className="rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface ring-1 ring-outline-variant">
              ▪ Archivada: no se ve en internet y no se puede editar.{esAdmin ? ' Para cambiarla, «Más acciones › Recuperar como borrador».' : ' Solo un administrador puede recuperarla.'}
            </li>
          )}
          {legalesCambiados && (
            <li className="rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface ring-1 ring-outline-variant">
              ! Los datos legales de {sitio.empresa.nombre} han cambiado desde que se publicó: vuelve a publicar para actualizar el aviso legal y la privacidad.
            </li>
          )}
          {cambiosSinPublicar && (
            <li className="rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface ring-1 ring-outline-variant">
              ! Hay cambios sin publicar: los visitantes siguen viendo la versión {sitio.version_publicada}.
            </li>
          )}
          {faltanLegales.length > 0 && (
            <li className="rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface ring-1 ring-outline-variant">
              ! {faltanLegales.length > 1 ? 'Faltan' : 'Falta'} {unir(faltanLegales)} de {sitio.empresa.nombre}: el aviso legal y la privacidad saldrán con «[pendiente]».{' '}
              <Link href={`/empresas/${sitio.empresa.id}`} className="font-bold text-secondary underline">Completar la ficha de la empresa</Link>
            </li>
          )}
          {sinSuscripcion && (
            <li className="rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface ring-1 ring-outline-variant">
              ! Publicada sin suscripción de mantenimiento.{' '}
              <Link href={enlace({ pestana: 'ajustes', pagina: undefined })} className="font-bold text-secondary underline">Enlazar una suscripción</Link>
            </li>
          )}
        </ul>
      )}

      {/* Pestañas: la URL guarda la pestaña (se puede compartir y volver atrás) */}
      <nav aria-label="Secciones de la web" className="mb-space-lg flex flex-wrap gap-1 border-b border-surface-container-high">
        {PESTANAS.map((t) => (
          <Link key={t.valor} href={enlace({ pestana: t.valor })} aria-current={pestana === t.valor ? 'page' : undefined}
            className={[
              '-mb-px inline-flex min-h-11 items-center border-b-[3px] px-4 font-label-md text-[14px] font-bold',
              pestana === t.valor ? 'border-brand-teal text-primary' : 'border-transparent text-on-surface-variant hover:text-primary',
            ].join(' ')}>
            {t.titulo}
          </Link>
        ))}
      </nav>

      {pestana === 'paginas' && (
        <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
          <div className="space-y-space-lg">
            <Tarjeta>
              <TituloSeccion accion={puedeEditar && (
                <FormularioModal titulo="Nueva página" etiquetaAbrir="Añadir página" etiquetaGuardar="Crear página" accion={guardarPagina}>
                  <CamposPagina sitioId={sitio.id} direccionWeb={sitio.direccion} />
                </FormularioModal>
              )}>
                Páginas
              </TituloSeccion>
              <table className="w-full">
                <caption className="sr-only">Páginas de la web, en el orden del menú</caption>
                <thead>
                  <tr className="border-b border-surface-container-high text-left">
                    <th scope="col" className={claseTh}>Página</th>
                    <th scope="col" className={`${claseTh} text-right`}>Secciones</th>
                    <th scope="col" className={claseTh}><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {normales.map((pg, i) => {
                    const n = secciones.filter((s) => s.pagina_id === pg.id).length;
                    const activa = pg.id === seleccionada?.id;
                    return (
                      <tr key={pg.id} className={`border-b border-surface-container-high/40 last:border-0 ${activa ? 'bg-surface-container-low' : ''}`}>
                        <td className="py-space-sm pr-space-md align-top">
                          <Link href={enlace({ pagina: pg.id })} aria-current={activa ? 'true' : undefined}
                            className="font-title-md text-[14px] font-bold text-secondary hover:underline">
                            {pg.titulo}
                          </Link>
                          <span className="block font-mono text-[12px] text-on-surface-variant">/{pg.ruta}</span>
                          <span className="block font-body-sm text-[12px] text-on-surface-variant">
                            {pg.es_inicio ? '⌂ Página de inicio' : pg.en_menu ? 'En el menú' : 'Fuera del menú'}
                          </span>
                        </td>
                        <td className="py-space-sm pr-space-md text-right align-top font-body-sm text-[13px] tabular-nums text-on-surface-variant">{n}</td>
                        <td className="py-space-sm text-right align-top">
                          <div className="flex flex-wrap justify-end gap-1">
                            <Link href={`/web/${sitio.id}/paginas/${pg.id}`}
                              className="inline-flex min-h-11 items-center rounded-lg bg-brand-navy px-3 font-label-md text-[13px] font-bold text-on-primary hover:bg-brand-navy-hover">
                              {puedeEditar ? 'Editar contenido' : 'Ver contenido'}
                            </Link>
                            {puedeEditar && (<>
                              <FormularioModal titulo={`Datos de «${pg.titulo}»`} etiquetaAbrir="Datos" etiquetaGuardar="Guardar página" accion={guardarPagina} variante="secundario">
                                <CamposPagina sitioId={sitio.id} direccionWeb={sitio.direccion} pagina={pg} />
                              </FormularioModal>
                              <MenuAcciones etiqueta="Más">
                                {i > 0 && <BotonAccion accion={moverPagina.bind(null, pg.id, 'arriba')} texto="↑ Subir en el menú" textoPendiente="Moviendo…" />}
                                {i < normales.length - 1 && <BotonAccion accion={moverPagina.bind(null, pg.id, 'abajo')} texto="↓ Bajar en el menú" textoPendiente="Moviendo…" />}
                                {!pg.es_inicio && (
                                  <BotonAccion accion={borrarPagina.bind(null, pg.id)} texto="Borrar página" textoPendiente="Borrando…" peligroso
                                    confirmar={`¿Borrar la página «${pg.titulo}» y sus ${n} secciones? No se puede deshacer.`} textoConfirmar="Borrar página" />
                                )}
                              </MenuAcciones>
                            </>)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Tarjeta>
            <Tarjeta>
              <h2 className="mb-space-sm font-title-md text-[15px] font-bold text-primary">Páginas legales</h2>
              <p className="mb-space-sm font-body-sm text-[12px] text-on-surface-variant">
                Se generan solas con los datos de la empresa y salen en el pie de la web.
              </p>
              <ul className="space-y-1">
                {legales.map((pg) => (
                  <li key={pg.id}>
                    <Link href={enlace({ pagina: pg.id })} aria-current={pg.id === seleccionada?.id ? 'true' : undefined}
                      className="inline-flex min-h-11 items-center font-body-md text-[14px] font-semibold text-secondary hover:underline">
                      {pg.titulo} <span className="ml-2 font-mono text-[12px] font-normal text-on-surface-variant">/{pg.ruta}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          </div>
          {seleccionada && (
            <div className="xl:sticky xl:top-space-md xl:self-start">
              <VistaPrevia
                html={generarPagina(instantanea, seleccionada.ruta, { imagenes, modo: 'vista-previa' }) ?? ''}
                titulo={seleccionada.titulo}
              />
            </div>
          )}
        </div>
      )}

      {pestana === 'diseno' && (
        <FormularioDiseno
          sitioId={sitio.id} nombreWeb={sitio.empresa.nombre} diseno={sitio.diseno ?? {}}
          instantanea={instantanea} imagenes={imagenes} puedeEditar={puedeEditar}
        />
      )}

      {pestana === 'imagenes' && (
        <BibliotecaImagenes
          sitioId={sitio.id} puedeEditar={puedeEditar}
          recursosIniciales={recursos.map((r) => ({
            id: r.id, url: urlRecurso(r.ruta), alt: r.texto_alternativo ?? '', nombre: r.nombre_original,
            ancho: r.ancho, alto: r.alto, bytes: r.bytes,
          }))}
        />
      )}

      {pestana === 'versiones' && (
        <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
          <Tarjeta>
            <TituloSeccion>Versiones publicadas</TituloSeccion>
            <p className="mb-space-md font-body-sm text-[12px] text-on-surface-variant">
              Cada vez que se publica se guarda una copia que ya no cambia. «Restaurar» la copia al borrador para seguir
              desde ahí: la web publicada no cambia hasta que se vuelva a publicar.
            </p>
            {versiones.length === 0 ? (
              <p className="font-body-sm text-[13px] text-on-surface-variant">Todavía no se ha publicado ninguna versión.</p>
            ) : (
              <ol className="space-y-space-sm">
                {versiones.map((v) => {
                  const enLaWeb = v.numero === sitio.version_publicada && sitio.estado === 'publicada';
                  const vista = v.numero === versionVista?.numero;
                  return (
                    <li key={v.id} className={`rounded-lg p-space-sm ring-1 ${vista ? 'bg-surface-container-low ring-secondary' : 'ring-surface-container-high'}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <Link href={enlace({ version: String(v.numero), vpagina: undefined })} aria-current={vista ? 'true' : undefined}
                          className="font-title-md text-[14px] font-bold text-secondary hover:underline">
                          Versión {v.numero}
                        </Link>
                        {enLaWeb && <ChipEstado estado={{ titulo: 'En la web', simbolo: '●', tono: ESTADO_SITIO.publicada.tono }} />}
                      </div>
                      <p className="font-body-sm text-[12px] text-on-surface-variant">
                        {fecha(v.fecha)}{v.autor ? ` · ${v.autor.nombre_completo}` : ''}
                      </p>
                      {v.nota && <p className="mt-1 font-body-sm text-[13px] text-on-surface">«{v.nota}»</p>}
                      {puedeEditar && sitio.estado !== 'archivada' && (
                        <div className="mt-1">
                          <BotonAccion
                            accion={restaurarVersion.bind(null, v.id)}
                            texto="Restaurar al borrador" textoPendiente="Restaurando…"
                            confirmar={`¿Copiar la versión ${v.numero} al borrador? Se perderán los cambios del borrador que no estén publicados, incluidas las secciones ocultas. La web publicada no cambia.`}
                            textoConfirmar={`Restaurar versión ${v.numero}`}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Tarjeta>
          {versionVista && instVista && (() => {
            const paginasVista = instVista.paginas;
            const rutaVista = paginasVista.some((x) => x.ruta === p.vpagina) ? p.vpagina! : '';
            return (
              <div className="xl:sticky xl:top-space-md xl:self-start">
                <nav aria-label={`Páginas de la versión ${versionVista.numero}`} className="mb-space-sm flex flex-wrap gap-1">
                  {paginasVista.map((x) => (
                    <Link key={x.id} href={enlace({ version: String(versionVista.numero), vpagina: x.ruta || undefined })}
                      aria-current={x.ruta === rutaVista ? 'page' : undefined}
                      className={`inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[13px] font-bold ${x.ruta === rutaVista ? 'bg-surface-container-highest text-primary' : 'text-secondary hover:bg-surface-container-low'}`}>
                      {x.titulo}
                    </Link>
                  ))}
                </nav>
                <VistaPrevia
                  html={generarPagina(instVista, rutaVista, { imagenes: { ...imagenes, ...imagenesDeVersion(instVista) }, modo: 'vista-previa' }) ?? ''}
                  titulo={`versión ${versionVista.numero}`}
                  nota={`Versión ${versionVista.numero} tal y como se publicó. Los enlaces y el formulario no funcionan aquí.`}
                />
              </div>
            );
          })()}
        </div>
      )}

      {pestana === 'mensajes' && (
        puedeEditar ? (
          <>
            <p className="mb-space-md font-body-sm text-[13px] text-on-surface-variant">
              Lo que escriben los visitantes en el formulario de contacto de esta web.{' '}
              {numMensajes > 100 && 'Aquí salen los 100 últimos. '}
              <Link href={`/web/mensajes?web=${sitio.id}`} className="font-bold text-secondary underline">Abrir en la bandeja de mensajes</Link>
            </p>
            <ListaMensajes
              mensajes={mensajes} abierto={mensajeAbierto} esAdmin={esAdmin} conWeb={false}
              enlace={(m) => enlace({ mensaje: m ?? undefined })}
              vacio="Todavía no ha llegado ningún mensaje por el formulario de contacto de esta web."
            />
          </>
        ) : (
          <p className="max-w-2xl rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
            Los mensajes del formulario de contacto los gestionan el equipo comercial y los administradores.
          </p>
        )
      )}

      {pestana === 'ajustes' && (
        <Tarjeta className="max-w-2xl p-space-lg">
          <FormularioEnLinea accion={guardarAjustes} etiquetaGuardar="Guardar ajustes" deshabilitado={!puedeEditar}>
            <input type="hidden" name="sitio_id" value={sitio.id} />
            <Campo etiqueta="Nombre de la web *" nombre="a-nombre">
              <input id="a-nombre" name="nombre" required maxLength={120} defaultValue={sitio.nombre} className={claseInput} />
            </Campo>
            <Campo etiqueta="Dirección *" nombre="a-direccion">
              <div className="flex items-center gap-1">
                <span className="shrink-0 font-mono text-[12px] text-on-surface-variant">/w/</span>
                <input id="a-direccion" name="direccion" required maxLength={40} defaultValue={sitio.direccion} className={claseInput}
                  aria-describedby="a-direccion-ayuda" />
              </div>
              <p id="a-direccion-ayuda" className={`font-body-sm text-[12px] ${sitio.estado === 'publicada' ? 'font-semibold text-error' : 'text-on-surface-variant'}`}>
                {sitio.estado === 'publicada'
                  ? '! La web está publicada: si cambias la dirección, los enlaces que ya se hayan compartido dejarán de funcionar.'
                  : 'Minúsculas sin tilde, números y guiones.'}
              </p>
            </Campo>
            <Campo etiqueta="Plantilla *" nombre="a-plantilla">
              <select id="a-plantilla" name="plantilla" defaultValue={sitio.plantilla} className={claseInput} aria-describedby="a-plantilla-ayuda">
                {((plantillasRes.data ?? []) as Array<{ clave: string; nombre: string; activa: boolean }>)
                  .filter((x) => existePlantilla(x.clave) && (x.activa || x.clave === sitio.plantilla))
                  .map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}
              </select>
              <p id="a-plantilla-ayuda" className="font-body-sm text-[12px] text-on-surface-variant">
                Cambiar de plantilla cambia el aspecto, no el contenido: las páginas y secciones se conservan.
              </p>
            </Campo>
            <Campo etiqueta="Suscripción de mantenimiento" nombre="a-suscripcion">
              <select id="a-suscripcion" name="suscripcion_id" defaultValue={sitio.suscripcion_id ?? ''} className={claseInput} aria-describedby="a-suscripcion-ayuda">
                <option value="">Sin suscripción</option>
                {((suscripcionesRes.data ?? []) as Array<{ id: string; descripcion: string; estado: string }>).map((s) => (
                  <option key={s.id} value={s.id}>{s.descripcion} ({s.estado})</option>
                ))}
              </select>
              <p id="a-suscripcion-ayuda" className="font-body-sm text-[12px] text-on-surface-variant">
                Las suscripciones de {sitio.empresa.nombre}. Se crean en{' '}
                <Link href="/facturacion/suscripciones" className="font-bold text-secondary underline">Facturación › Suscripciones</Link>.
              </p>
            </Campo>
            <fieldset className="space-y-space-md rounded-lg bg-surface-container-low p-space-md">
              <legend className="px-1 font-label-md text-[13px] font-bold text-primary">Para buscadores (opcional)</legend>
              <Campo etiqueta="Título en Google" nombre="a-seo-titulo">
                <input id="a-seo-titulo" name="seo_titulo" maxLength={70} defaultValue={sitio.seo?.titulo ?? ''} className={claseInput} />
              </Campo>
              <Campo etiqueta="Descripción en Google" nombre="a-seo-descripcion">
                <textarea id="a-seo-descripcion" name="seo_descripcion" maxLength={160} rows={2} defaultValue={sitio.seo?.descripcion ?? ''} className={claseInput} />
              </Campo>
            </fieldset>
          </FormularioEnLinea>
        </Tarjeta>
      )}
    </>
  );
}
