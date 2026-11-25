import Link from 'next/link';

import { Filtros, Indicador } from '@/components/facturacion/Indicador';
import { CabeceraPagina, ChipEstado, claseBoton, claseInput, claseTh, Tarjeta, Vacio } from '@/components/ui';
import { fecha } from '@/lib/formato';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { coincide } from '@/lib/web/utilidades';
import { ESTADO_SITIO, tieneCambiosSinPublicar, type EstadoSitio, type SitioWeb } from '@/types/web';

export const dynamic = 'force-dynamic';

type FilaSitio = Pick<SitioWeb, 'id' | 'nombre' | 'direccion' | 'estado' | 'fecha_publicacion' | 'fecha_edicion'> & {
  empresa: { nombre: string } | null;
  plantilla_web: { nombre: string } | null;
};

const FILTROS: ReadonlyArray<{ valor: EstadoSitio | ''; titulo: string }> = [
  { valor: '', titulo: 'Todas' },
  { valor: 'publicada', titulo: 'Publicadas' },
  { valor: 'borrador', titulo: 'Borradores' },
  { valor: 'archivada', titulo: 'Archivadas' },
];

function limpiar(texto: string): string {
  return texto.replace(/[,()"'\\%_*:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

/**
 * Webs: la pantalla de inicio del módulo Web (pantalla 1 del plan).
 * Arriba, lo pendiente (ficha 17); debajo, la lista con buscador y filtros (ficha 9).
 * Quién ve qué lo decide RLS: administración solo consulta y no ve los mensajes.
 */
export default async function WebsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; estado?: string; mensajes?: string }>;
}) {
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');
  const p = await searchParams;
  const busqueda = limpiar(p.q ?? '');
  const estado = FILTROS.some((f) => f.valor === p.estado) ? (p.estado as EstadoSitio) : '';
  const soloConMensajes = p.mensajes === '1';

  let consulta = supabase
    .from('sitios_web')
    .select('id, nombre, direccion, estado, fecha_publicacion, fecha_edicion, empresa:empresas(nombre), plantilla_web:plantillas_web(nombre)')
    .order('fecha_edicion', { ascending: false });
  if (estado) consulta = consulta.eq('estado', estado);

  const [listaRes, estadosRes, mensajesRes] = await Promise.all([
    consulta,
    supabase.from('sitios_web').select('estado'),
    // Administración no tiene permiso sobre los mensajes: RLS devuelve 0 filas
    supabase.from('mensajes_web').select('sitio_id').eq('leido', false),
  ]);

  const noLeidos = new Map<string, number>();
  for (const m of (mensajesRes.data ?? []) as Array<{ sitio_id: string }>) {
    noLeidos.set(m.sitio_id, (noLeidos.get(m.sitio_id) ?? 0) + 1);
  }
  let sitios = comprobar(listaRes, 'las webs') as FilaSitio[];
  if (soloConMensajes) sitios = sitios.filter((s) => noLeidos.has(s.id));
  // La búsqueda se hace aquí y no en la consulta para que no importen las
  // tildes («panaderia» encuentra «Panadería»). Son pocas webs: no pesa.
  if (busqueda) sitios = sitios.filter((s) => coincide(busqueda, s.nombre, s.direccion, s.empresa?.nombre));

  const estados = (estadosRes.data ?? []) as Array<{ estado: EstadoSitio }>;
  const cuenta = (e: EstadoSitio) => estados.filter((x) => x.estado === e).length;
  const totalNoLeidos = [...noLeidos.values()].reduce((a, b) => a + b, 0);
  const hayFiltro = Boolean(busqueda || estado || soloConMensajes);

  const enlace = (cambios: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const todo = { q: busqueda || undefined, estado: estado || undefined, mensajes: soloConMensajes ? '1' : undefined, ...cambios };
    for (const [k, v] of Object.entries(todo)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/web?${s}` : '/web';
  };

  return (
    <>
      <CabeceraPagina sobretitulo="Web" titulo="Webs de los clientes">
        {puedeEditar && <Link href="/web/nueva" className={claseBoton}>Crear web</Link>}
      </CabeceraPagina>

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Indicador href={enlace({ estado: 'publicada', mensajes: undefined })} valor={String(cuenta('publicada'))}
          titulo="Publicadas" nota="Se ven en internet" />
        <Indicador href={enlace({ estado: 'borrador', mensajes: undefined })} valor={String(cuenta('borrador'))}
          titulo="Borradores" nota="Todavía no se han publicado" />
        {puedeEditar && (
          <Indicador href={enlace({ estado: undefined, mensajes: '1' })} valor={String(totalNoLeidos)}
            titulo="Mensajes sin leer" nota="Del formulario de contacto" aviso={totalNoLeidos > 0} />
        )}
      </section>

      {!puedeEditar && (
        <p className="mb-space-lg rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
          Puedes consultar las webs y su estado. Crearlas y editarlas lo hace el equipo comercial, y publicarlas, un administrador.
        </p>
      )}

      <form action="/web" className="mb-space-md flex flex-wrap gap-space-sm">
        {estado && <input type="hidden" name="estado" value={estado} />}
        {soloConMensajes && <input type="hidden" name="mensajes" value="1" />}
        <input name="q" type="search" maxLength={60} defaultValue={busqueda} aria-label="Buscar webs"
          placeholder="Buscar por web, dirección o cliente…" className={`${claseInput} max-w-sm`} />
        <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
          Buscar
        </button>
        {hayFiltro && (
          <Link href="/web" className="self-center font-label-md text-[13px] text-secondary hover:underline">Quitar filtros</Link>
        )}
      </form>

      <Filtros etiqueta="Filtrar por estado" opciones={FILTROS} actual={estado}
        enlace={(valor) => enlace({ estado: valor || undefined, mensajes: undefined })} />

      {sitios.length === 0 ? (
        hayFiltro ? (
          <Vacio>
            Ninguna web coincide con la búsqueda o el filtro.{' '}
            <Link href="/web" className="font-bold text-secondary underline">Ver todas</Link>
          </Vacio>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-outline-variant/50 p-space-xl text-center">
            <p className="font-title-md text-title-md font-bold text-primary">Todavía no hay webs</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Aquí aparecerán las webs de las empresas cliente: su estado, cuándo se publicaron y los mensajes
              que lleguen por su formulario de contacto.
            </p>
            {puedeEditar && <Link href="/web/nueva" className={`${claseBoton} mt-space-md`}>Crear la primera web</Link>}
          </div>
        )
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <caption className="sr-only">Webs de los clientes</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Web</th>
                <th scope="col" className={claseTh}>Cliente</th>
                <th scope="col" className={claseTh}>Plantilla</th>
                <th scope="col" className={claseTh}>Estado</th>
                <th scope="col" className={claseTh}>Publicada el</th>
                {puedeEditar && <th scope="col" className={`${claseTh} text-right`}>Mensajes nuevos</th>}
              </tr>
            </thead>
            <tbody>
              {sitios.map((s) => {
                const nuevos = noLeidos.get(s.id) ?? 0;
                const cambios = s.estado === 'publicada' && tieneCambiosSinPublicar(s);
                return (
                  <tr key={s.id} className="border-b border-surface-container-high/40 last:border-0 hover:bg-surface-container-low">
                    <td className="py-space-sm pr-space-md">
                      <Link href={`/web/${s.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">{s.nombre}</Link>
                      <span className="block font-mono text-[12px] text-on-surface-variant">/w/{s.direccion}</span>
                    </td>
                    <td className="py-space-sm pr-space-md font-body-md text-[14px] text-on-surface">{s.empresa?.nombre ?? '—'}</td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">{s.plantilla_web?.nombre ?? '—'}</td>
                    <td className="py-space-sm pr-space-md">
                      <ChipEstado estado={ESTADO_SITIO[s.estado]} />
                      {cambios && <span className="mt-1 block font-body-sm text-[12px] text-on-surface-variant">Hay cambios sin publicar</span>}
                    </td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(s.fecha_publicacion)}</td>
                    {puedeEditar && (
                      <td className="py-space-sm text-right font-title-md text-[14px] font-bold tabular-nums text-primary">
                        {nuevos > 0 ? nuevos : <span className="font-normal text-on-surface-variant">—</span>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Tarjeta>
      )}
    </>
  );
}
