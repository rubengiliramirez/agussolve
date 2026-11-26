import { Filtros } from '@/components/facturacion/Indicador';
import { CabeceraPagina, claseInput, MigasPan, Paginacion, paginaDe, POR_PAGINA } from '@/components/ui';
import { ListaMensajes, type FilaMensaje } from '@/components/web/ListaMensajes';
import { sesionActual, tieneRol } from '@/lib/sesion';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESTADOS = [
  { valor: '', titulo: 'Todos' },
  { valor: 'sin-leer', titulo: 'Sin leer' },
  { valor: 'leidos', titulo: 'Leídos' },
] as const;

/**
 * Pantalla 5 del plan: los mensajes del formulario de contacto de todas las
 * webs (DW7). Filtro por web y por leído / sin leer. RLS: solo admin y comercial.
 */
export default async function MensajesWebPage({
  searchParams,
}: {
  searchParams: Promise<{ web?: string; estado?: string; pagina?: string; mensaje?: string }>;
}) {
  const p = await searchParams;
  const { supabase, perfil } = await sesionActual();
  const puedeVer = tieneRol(perfil, 'admin', 'comercial');
  const esAdmin = tieneRol(perfil, 'admin');
  const web = p.web && UUID.test(p.web) ? p.web : '';
  const estado = ESTADOS.some((e) => e.valor === p.estado) ? (p.estado as string) : '';
  const pagina = paginaDe(p.pagina);

  const enlace = (cambios: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ web: web || undefined, estado: estado || undefined, pagina: pagina > 1 ? String(pagina) : undefined, ...cambios })) {
      if (v) q.set(k, v);
    }
    const s = q.toString();
    return s ? `/web/mensajes?${s}` : '/web/mensajes';
  };

  if (!puedeVer) {
    return (
      <>
        <MigasPan items={[{ texto: 'Web', href: '/web' }, { texto: 'Mensajes' }]} />
        <CabeceraPagina sobretitulo="Web" titulo="Mensajes de las webs" />
        <p className="max-w-2xl rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
          Los mensajes del formulario de contacto los gestionan el equipo comercial y los administradores.
        </p>
      </>
    );
  }

  let consulta = supabase.from('mensajes_web')
    .select('id, sitio_id, nombre, email, telefono, mensaje, leido, fecha, sitio:sitios_web(nombre, direccion)', { count: 'exact' })
    .order('fecha', { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (web) consulta = consulta.eq('sitio_id', web);
  if (estado === 'sin-leer') consulta = consulta.eq('leido', false);
  if (estado === 'leidos') consulta = consulta.eq('leido', true);

  const [mensajesRes, websRes, abiertoRes, sinLeerRes] = await Promise.all([
    consulta,
    supabase.from('sitios_web').select('id, nombre').order('nombre'),
    p.mensaje && UUID.test(p.mensaje)
      ? supabase.from('mensajes_web').select('id, sitio_id, nombre, email, telefono, mensaje, leido, fecha, sitio:sitios_web(nombre, direccion)').eq('id', p.mensaje).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('mensajes_web').select('id', { count: 'exact', head: true }).eq('leido', false),
  ]);
  const mensajes = (mensajesRes.data ?? []) as unknown as FilaMensaje[];
  const webs = (websRes.data ?? []) as Array<{ id: string; nombre: string }>;
  const abierto = (abiertoRes.data ?? null) as unknown as FilaMensaje | null;
  const sinLeer = sinLeerRes.count ?? 0;
  const hayFiltro = Boolean(web || estado);

  return (
    <>
      <MigasPan items={[{ texto: 'Web', href: '/web' }, { texto: 'Mensajes' }]} />
      <CabeceraPagina sobretitulo="Web" titulo="Mensajes de las webs">
        <p className="font-body-sm text-[13px] text-on-surface-variant">
          {sinLeer === 0 ? 'No hay mensajes sin leer.' : sinLeer === 1 ? '1 mensaje sin leer.' : `${sinLeer} mensajes sin leer.`}
        </p>
      </CabeceraPagina>

      <form action="/web/mensajes" className="mb-space-md flex flex-wrap items-end gap-space-sm">
        {estado && <input type="hidden" name="estado" value={estado} />}
        <div>
          <label htmlFor="m-web" className="block font-label-md text-[13px] font-bold text-primary">Web</label>
          <select id="m-web" name="web" defaultValue={web} className={`${claseInput} min-w-[16rem]`}>
            <option value="">Todas las webs</option>
            {webs.map((w) => <option key={w.id} value={w.id}>{w.nombre}</option>)}
          </select>
        </div>
        <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Filtrar</button>
      </form>
      <Filtros etiqueta="Filtrar por estado" opciones={ESTADOS} actual={estado}
        enlace={(valor) => enlace({ estado: valor || undefined, pagina: undefined, mensaje: undefined })} />

      <ListaMensajes
        mensajes={mensajes} abierto={abierto} esAdmin={esAdmin} conWeb={!web}
        enlace={(id) => enlace({ mensaje: id ?? undefined })}
        vacio={hayFiltro
          ? 'Ningún mensaje con este filtro.'
          : 'Todavía no ha llegado ningún mensaje. Aparecerán aquí cuando alguien escriba desde el formulario de contacto de una web publicada.'}
      />
      <Paginacion ruta="/web/mensajes" pagina={pagina} total={mensajesRes.count ?? 0}
        extra={{ web: web || undefined, estado: estado || undefined }} />
    </>
  );
}
