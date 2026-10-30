import Link from 'next/link';

import {
  CabeceraPagina, ChipEstado, claseInput, claseTh, MigasPan, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio,
} from '@/components/ui';
import { fecha, importe } from '@/lib/formato';
import { clienteSupabase, comprobar } from '@/lib/sesion';
import {
  ESTADO_FACTURACION_PEDIDO, ESTADO_PEDIDO, type EstadoFacturacionPedido, type PedidoVista,
} from '@/types/ventas';

export const dynamic = 'force-dynamic';

/** «Por facturar» junta los que no tienen ninguna factura y los facturados en parte. */
const FILTROS: Array<{ valor: 'pendiente' | 'facturado' | ''; titulo: string; estados: EstadoFacturacionPedido[] }> = [
  { valor: '', titulo: 'Todos', estados: [] },
  { valor: 'pendiente', titulo: 'Por facturar', estados: ['a_facturar', 'parcial'] },
  { valor: 'facturado', titulo: 'Facturados', estados: ['facturado'] },
];

/** Pedidos de venta: nacen solos cuando un cliente acepta un presupuesto. */
export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; facturacion?: string; pagina?: string }>;
}) {
  const supabase = await clienteSupabase();
  const p = await searchParams;
  const busqueda = (p.q ?? '').replace(/[,()"'\\%_*:]/g, ' ').trim().slice(0, 60);
  const filtro = FILTROS.find((f) => f.valor === p.facturacion) ?? FILTROS[0];
  const facturacion = filtro.valor;
  const pagina = paginaDe(p.pagina);
  const desde = (pagina - 1) * POR_PAGINA;

  let consulta = supabase.from('vista_pedidos').select('*', { count: 'exact' })
    .order('numero', { ascending: false }).range(desde, desde + POR_PAGINA - 1);
  if (filtro.estados.length) consulta = consulta.in('estado_facturacion', filtro.estados);
  if (busqueda) consulta = consulta.or(`numero.ilike.%${busqueda}%,empresa_nombre.ilike.%${busqueda}%,presupuesto_numero.ilike.%${busqueda}%`);

  const res = await consulta;
  const pedidos = comprobar(res, 'los pedidos') as PedidoVista[];
  const total = res.count ?? pedidos.length;

  return (
    <>
      <MigasPan items={[{ texto: 'Ventas', href: '/ventas' }, { texto: 'Pedidos' }]} />
      <CabeceraPagina sobretitulo="Ventas" titulo="Pedidos" />

      <div className="mb-space-md flex flex-wrap items-center gap-space-sm">
        <form action="/ventas/pedidos" className="flex flex-wrap gap-space-sm">
          {facturacion && <input type="hidden" name="facturacion" value={facturacion} />}
          <input name="q" type="search" maxLength={60} defaultValue={busqueda} aria-label="Buscar pedidos"
            placeholder="Buscar por pedido, presupuesto o cliente…" className={`${claseInput} max-w-sm`} />
          <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Buscar</button>
        </form>
      </div>
      <nav aria-label="Filtrar por facturación" className="mb-space-md flex flex-wrap gap-1">
        {FILTROS.map((f) => (
          <Link
            key={f.valor || 'todos'}
            href={f.valor ? `/ventas/pedidos?facturacion=${f.valor}` : '/ventas/pedidos'}
            aria-current={facturacion === f.valor ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[13px] font-bold',
              facturacion === f.valor ? 'bg-surface-container-highest text-primary' : 'text-on-surface-variant hover:bg-surface-container-low',
            ].join(' ')}
          >
            {f.titulo}
          </Link>
        ))}
      </nav>

      {pedidos.length === 0 ? (
        <Vacio>
          {busqueda || facturacion
            ? 'Ningún pedido coincide con la búsqueda o el filtro.'
            : 'Todavía no hay pedidos. Se crean solos cuando un cliente acepta un presupuesto (desde su enlace o con «Marcar como aceptado»).'}
          {' '}<Link href={busqueda || facturacion ? '/ventas/pedidos' : '/ventas'} className="font-bold text-secondary underline">
            {busqueda || facturacion ? 'Ver todos' : 'Ir a presupuestos'}
          </Link>
        </Vacio>
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <caption className="sr-only">Pedidos de venta</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Número</th>
                <th scope="col" className={claseTh}>Cliente</th>
                <th scope="col" className={claseTh}>Fecha</th>
                <th scope="col" className={claseTh}>Entrega prevista</th>
                <th scope="col" className={`${claseTh} text-right`}>Total</th>
                <th scope="col" className={claseTh}>Estado</th>
                <th scope="col" className={claseTh}>Facturación</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((pv) => (
                <tr key={pv.id} className="border-b border-surface-container-high/40 last:border-0 hover:bg-surface-container-low">
                  <td className="py-space-sm pr-space-md">
                    <Link href={`/ventas/pedidos/${pv.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">{pv.numero}</Link>
                    <span className="block font-body-sm text-[11px] text-on-surface-variant">de {pv.presupuesto_numero}</span>
                  </td>
                  <td className="py-space-sm pr-space-md font-body-md text-[14px] text-on-surface">{pv.empresa_nombre}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(pv.fecha)}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(pv.fecha_entrega_prevista)}</td>
                  <td className="py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(pv.total)}</td>
                  <td className="py-space-sm pr-space-md"><ChipEstado estado={ESTADO_PEDIDO[pv.estado]} /></td>
                  <td className="py-space-sm"><ChipEstado estado={ESTADO_FACTURACION_PEDIDO[pv.estado_facturacion]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Paginacion ruta="/ventas/pedidos" pagina={pagina} total={total}
        extra={{ q: busqueda || undefined, facturacion: facturacion || undefined }} />
    </>
  );
}
