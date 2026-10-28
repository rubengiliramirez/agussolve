import Link from 'next/link';

import { crearPresupuesto } from '@/app/actions/ventas';
import { FormularioModal } from '@/components/FormularioModal';
import { CamposPresupuesto } from '@/components/ventas/CamposPresupuesto';
import {
  CabeceraPagina, ChipEstado, claseInput, claseTh, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio,
} from '@/components/ui';
import { fecha, importe } from '@/lib/formato';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { ESTADO_PRESUPUESTO, type EstadoPresupuestoVisible, type PresupuestoVista } from '@/types/ventas';

export const dynamic = 'force-dynamic';

const FILTROS: Array<{ valor: EstadoPresupuestoVisible | ''; titulo: string }> = [
  { valor: '', titulo: 'Todos' },
  { valor: 'borrador', titulo: 'Borradores' },
  { valor: 'enviado', titulo: 'Enviados' },
  { valor: 'caducado', titulo: 'Caducados' },
  { valor: 'aceptado', titulo: 'Aceptados' },
  { valor: 'rechazado', titulo: 'Rechazados' },
];

function limpiar(texto: string): string {
  return texto.replace(/[,()"'\\%_*:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

/**
 * Presupuestos: la pantalla de inicio de Ventas.
 * Arriba, lo que hay que hacer hoy (ficha 17); debajo, la lista con
 * buscador y filtros (ficha 9).
 */
export default async function PresupuestosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; estado?: string; mios?: string; pagina?: string }>;
}) {
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'comercial');
  const p = await searchParams;
  const busqueda = limpiar(p.q ?? '');
  const estado = FILTROS.some((f) => f.valor === p.estado) ? (p.estado as EstadoPresupuestoVisible) : '';
  const mios = p.mios === '1';
  const pagina = paginaDe(p.pagina);
  const desde = (pagina - 1) * POR_PAGINA;

  let consulta = supabase
    .from('vista_presupuestos')
    .select('*', { count: 'exact' })
    .order('numero', { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);
  if (estado) consulta = consulta.eq('estado_visible', estado);
  if (mios && perfil) consulta = consulta.eq('comercial_id', perfil.id);
  if (busqueda) consulta = consulta.or(`numero.ilike.%${busqueda}%,empresa_nombre.ilike.%${busqueda}%`);

  const [listaRes, contadoresRes, pedidosRes, empresasRes, contactosRes, oportunidadesRes] = await Promise.all([
    consulta,
    supabase.from('vista_presupuestos').select('estado_visible'),
    supabase.from('vista_pedidos').select('estado_facturacion').in('estado_facturacion', ['a_facturar', 'parcial']),
    puedeEditar ? supabase.from('empresas').select('id, nombre, cif, dias_pago').order('nombre') : Promise.resolve({ data: [] }),
    puedeEditar ? supabase.from('contactos').select('id, nombre, apellidos, empresa_id').order('nombre') : Promise.resolve({ data: [] }),
    puedeEditar
      ? supabase.from('oportunidades').select('id, titulo, empresa, empresa_id')
          .in('estado', ['nuevo_lead', 'en_contacto', 'propuesta_enviada', 'negociacion']).order('fecha_creacion', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const presupuestos = comprobar(listaRes, 'los presupuestos') as PresupuestoVista[];
  const total = listaRes.count ?? presupuestos.length;
  const cuenta = (e: EstadoPresupuestoVisible) =>
    ((contadoresRes.data ?? []) as Array<{ estado_visible: string }>).filter((x) => x.estado_visible === e).length;
  const aFacturar = (pedidosRes.data ?? []).length;

  const enlace = (cambios: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const todo = { q: busqueda || undefined, estado: estado || undefined, mios: mios ? '1' : undefined, ...cambios };
    for (const [k, v] of Object.entries(todo)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/ventas?${s}` : '/ventas';
  };

  const nuevo = puedeEditar ? (
    <FormularioModal
      titulo="Nuevo presupuesto"
      etiquetaAbrir="Nuevo presupuesto"
      etiquetaGuardar="Crear presupuesto"
      accion={crearPresupuesto}
    >
      <CamposPresupuesto
        empresas={(empresasRes.data ?? []) as never}
        contactos={(contactosRes.data ?? []) as never}
        oportunidades={(oportunidadesRes.data ?? []) as never}
      />
    </FormularioModal>
  ) : null;

  return (
    <>
      <CabeceraPagina sobretitulo="Ventas" titulo="Presupuestos">{nuevo}</CabeceraPagina>

      {/* Qué hay que hacer hoy: cada tarjeta lleva a su lista */}
      <section aria-label="Pendientes" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href={enlace({ estado: 'borrador', pagina: undefined })} valor={cuenta('borrador')} titulo="Por enviar" nota="Borradores" />
        <Indicador href={enlace({ estado: 'enviado', pagina: undefined })} valor={cuenta('enviado')} titulo="Esperando al cliente" nota="Enviados y en plazo" />
        <Indicador href={enlace({ estado: 'caducado', pagina: undefined })} valor={cuenta('caducado')} titulo="Caducados" nota="Renuévalos o cancélalos" aviso />
        <Indicador href="/ventas/pedidos?facturacion=pendiente" valor={aFacturar} titulo="Pedidos a facturar" nota="Aceptados sin facturar del todo" />
      </section>

      {/* Buscador y filtros */}
      <div className="mb-space-md flex flex-wrap items-center gap-space-sm">
        <form action="/ventas" className="flex flex-1 flex-wrap gap-space-sm">
          {estado && <input type="hidden" name="estado" value={estado} />}
          {mios && <input type="hidden" name="mios" value="1" />}
          <input
            name="q" type="search" maxLength={60} defaultValue={busqueda}
            aria-label="Buscar presupuestos" placeholder="Buscar por número o cliente…"
            className={`${claseInput} max-w-sm`}
          />
          <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
            Buscar
          </button>
        </form>
        <Link
          href={enlace({ mios: mios ? undefined : '1', pagina: undefined })}
          aria-pressed={mios}
          className={[
            'inline-flex min-h-11 items-center rounded-full px-4 font-label-md text-[13px] font-bold',
            mios ? 'bg-primary-container text-on-primary' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high',
          ].join(' ')}
        >
          {mios ? '✓ ' : ''}Solo los míos
        </Link>
      </div>

      <nav aria-label="Filtrar por estado" className="mb-space-md flex flex-wrap gap-1">
        {FILTROS.map((f) => (
          <Link
            key={f.valor || 'todos'}
            href={enlace({ estado: f.valor || undefined, pagina: undefined })}
            aria-current={estado === f.valor ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[13px] font-bold',
              estado === f.valor ? 'bg-surface-container-highest text-primary' : 'text-on-surface-variant hover:bg-surface-container-low',
            ].join(' ')}
          >
            {f.titulo}
          </Link>
        ))}
      </nav>

      {presupuestos.length === 0 ? (
        busqueda || estado || mios ? (
          <Vacio>Ningún presupuesto coincide con la búsqueda o el filtro. <Link href="/ventas" className="font-bold text-secondary underline">Ver todos</Link></Vacio>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-outline-variant/50 p-space-xl text-center">
            <p className="font-title-md text-title-md font-bold text-primary">Todavía no hay presupuestos</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Aquí aparecerán los presupuestos que prepares para tus clientes. Cuando un cliente acepte uno,
              se convertirá en un pedido.
            </p>
            {nuevo && <div className="mt-space-md inline-block">{nuevo}</div>}
          </div>
        )
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <caption className="sr-only">Presupuestos</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Número</th>
                <th scope="col" className={claseTh}>Cliente</th>
                <th scope="col" className={claseTh}>Fecha</th>
                <th scope="col" className={claseTh}>Válido hasta</th>
                <th scope="col" className={claseTh}>Comercial</th>
                <th scope="col" className={`${claseTh} text-right`}>Total</th>
                <th scope="col" className={claseTh}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {presupuestos.map((pr) => (
                <tr key={pr.id} className="border-b border-surface-container-high/40 last:border-0 hover:bg-surface-container-low">
                  <td className="py-space-sm pr-space-md">
                    <Link href={`/ventas/presupuestos/${pr.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">
                      {pr.numero}
                    </Link>
                  </td>
                  <td className="py-space-sm pr-space-md font-body-md text-[14px] text-on-surface">{pr.empresa_nombre}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(pr.fecha_emision)}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(pr.valido_hasta)}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">{pr.comercial_nombre ?? '—'}</td>
                  <td className="py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(pr.total)}</td>
                  <td className="py-space-sm"><ChipEstado estado={ESTADO_PRESUPUESTO[pr.estado_visible]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Paginacion ruta="/ventas" pagina={pagina} total={total}
        extra={{ q: busqueda || undefined, estado: estado || undefined, mios: mios ? '1' : undefined }} />
    </>
  );
}

function Indicador({ href, valor, titulo, nota, aviso = false }: {
  href: string; valor: number; titulo: string; nota: string; aviso?: boolean;
}) {
  const llamaLaAtencion = aviso && valor > 0;
  return (
    <Link href={href} className="group rounded-xl focus-visible:outline-none">
      <Tarjeta className={`h-full transition-shadow group-hover:shadow-tier-2 ${llamaLaAtencion ? 'ring-2 ring-error/40' : ''}`}>
        <p className={`font-headline-md text-headline-md font-bold tabular-nums ${llamaLaAtencion ? 'text-error' : 'text-primary'}`}>
          {llamaLaAtencion ? '! ' : ''}{valor}
        </p>
        <p className="mt-1 font-label-md text-[13px] font-bold text-on-surface">{titulo}</p>
        <p className="font-body-sm text-[12px] text-on-surface-variant">{nota} →</p>
      </Tarjeta>
    </Link>
  );
}
