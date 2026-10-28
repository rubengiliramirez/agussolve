import Link from 'next/link';

import { crearFactura } from '@/app/actions/facturacion';
import { CamposFactura } from '@/components/facturacion/CamposFactura';
import { FormularioModal } from '@/components/FormularioModal';
import {
  CabeceraPagina, ChipEstado, claseInput, claseTh, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio,
} from '@/components/ui';
import { fecha, hoyMadrid, importe } from '@/lib/formato';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { ESTADO_COBRO, type FacturaVista } from '@/types/facturacion';

export const dynamic = 'force-dynamic';

const FILTROS = [
  { valor: '', titulo: 'Todas' },
  { valor: 'borrador', titulo: 'Borradores' },
  { valor: 'pendiente', titulo: 'Por cobrar' },
  { valor: 'vencida', titulo: 'Vencidas' },
  { valor: 'cobrada', titulo: 'Cobradas' },
  { valor: 'rectificativas', titulo: 'Rectificativas y abonos' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];

/** Primer día del mes de una fecha "AAAA-MM-DD", y el del mes anterior. */
function meses(hoy: string) {
  const [a, m] = hoy.split('-').map(Number);
  const inicio = `${a}-${String(m).padStart(2, '0')}-01`;
  const anterior = m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, '0')}-01`;
  return { inicio, anterior };
}

/**
 * Facturas: lo pendiente arriba (ficha 17) y la lista con buscador y filtros.
 * Comerciales: solo lectura (saber si un cliente ha pagado). RLS lo impone.
 */
export default async function FacturasPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; estado?: string; pagina?: string }>;
}) {
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  const p = await searchParams;
  const busqueda = (p.q ?? '').replace(/[,()"'\\%_*:]/g, ' ').trim().slice(0, 60);
  const filtro: Filtro = FILTROS.some((f) => f.valor === p.estado) ? (p.estado as Filtro) : '';
  const pagina = paginaDe(p.pagina);
  const desde = (pagina - 1) * POR_PAGINA;

  let consulta = supabase.from('vista_facturas').select('*', { count: 'exact' })
    .order('estado', { ascending: true })            // borradores primero
    .order('num_registro', { ascending: false, nullsFirst: true })
    .range(desde, desde + POR_PAGINA - 1);
  if (filtro === 'pendiente') consulta = consulta.in('estado_cobro', ['pendiente', 'parcial', 'vencida']);
  else if (filtro === 'rectificativas') consulta = consulta.neq('tipo', 'ordinaria');
  else if (filtro) consulta = consulta.eq('estado_cobro', filtro);
  if (busqueda) consulta = consulta.or(`codigo.ilike.%${busqueda}%,empresa_nombre.ilike.%${busqueda}%`);

  const { inicio, anterior } = meses(hoyMadrid());
  const [listaRes, resumenRes, empresasRes] = await Promise.all([
    consulta,
    supabase.from('vista_facturas').select('estado, estado_cobro, total, pendiente, fecha_expedicion'),
    puedeEditar ? supabase.from('empresas').select('id, nombre, cif').order('nombre') : Promise.resolve({ data: [] }),
  ]);
  const facturas = comprobar(listaRes, 'las facturas') as FacturaVista[];
  const total = listaRes.count ?? facturas.length;

  // Indicadores
  const todas = (resumenRes.data ?? []) as Array<Pick<FacturaVista, 'estado' | 'estado_cobro' | 'total' | 'pendiente' | 'fecha_expedicion'>>;
  const borradores = todas.filter((f) => f.estado === 'borrador').length;
  const porCobrar = todas.filter((f) => ['pendiente', 'parcial', 'vencida'].includes(f.estado_cobro));
  const vencidas = todas.filter((f) => f.estado_cobro === 'vencida');
  const suma = (lista: typeof todas, campo: 'total' | 'pendiente') => lista.reduce((s, f) => s + Number(f[campo]), 0);
  const emitidas = todas.filter((f) => f.estado === 'emitida' && f.fecha_expedicion);
  const esteMes = suma(emitidas.filter((f) => f.fecha_expedicion! >= inicio), 'total');
  const mesPasado = suma(emitidas.filter((f) => f.fecha_expedicion! >= anterior && f.fecha_expedicion! < inicio), 'total');
  const variacion = mesPasado ? Math.round(((esteMes - mesPasado) / Math.abs(mesPasado)) * 100) : null;

  const enlace = (estado?: string) => (estado ? `/facturacion?estado=${estado}` : '/facturacion');

  const nueva = puedeEditar ? (
    <FormularioModal titulo="Nueva factura" etiquetaAbrir="Nueva factura" etiquetaGuardar="Crear borrador" accion={crearFactura}>
      <p className="font-body-sm text-[13px] text-on-surface-variant">
        Para facturar un pedido, ábrelo en Ventas → Pedidos y pulsa «Crear factura»: las líneas se copian solas.
      </p>
      <CamposFactura empresas={(empresasRes.data ?? []) as never} />
    </FormularioModal>
  ) : null;

  return (
    <>
      <CabeceraPagina sobretitulo="Facturación" titulo="Facturas">{nueva}</CabeceraPagina>

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href={enlace('borrador')} valor={String(borradores)} titulo="Borradores por emitir" nota="Revísalos y emítelos" />
        <Indicador href={enlace('pendiente')} valor={importe(suma(porCobrar, 'pendiente'))} titulo="Pendiente de cobro" nota={`${porCobrar.length} facturas`} />
        <Indicador href={enlace('vencida')} valor={importe(suma(vencidas, 'pendiente'))} titulo="Vencido" nota={`${vencidas.length} facturas · reclámalas`} aviso={vencidas.length > 0} />
        <Indicador
          href={enlace()}
          valor={importe(esteMes)}
          titulo="Facturado este mes"
          nota={variacion === null ? 'Sin datos del mes anterior' : `${variacion >= 0 ? '▲' : '▼'} ${Math.abs(variacion)} % frente al mes anterior`}
        />
      </section>

      <form action="/facturacion" className="mb-space-md flex flex-wrap gap-space-sm">
        {filtro && <input type="hidden" name="estado" value={filtro} />}
        <input name="q" type="search" maxLength={60} defaultValue={busqueda} aria-label="Buscar facturas"
          placeholder="Buscar por número o cliente…" className={`${claseInput} max-w-sm`} />
        <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Buscar</button>
      </form>
      <nav aria-label="Filtrar facturas" className="mb-space-md flex flex-wrap gap-1">
        {FILTROS.map((f) => (
          <Link
            key={f.valor || 'todas'}
            href={enlace(f.valor || undefined)}
            aria-current={filtro === f.valor ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[13px] font-bold',
              filtro === f.valor ? 'bg-surface-container-highest text-primary' : 'text-on-surface-variant hover:bg-surface-container-low',
            ].join(' ')}
          >
            {f.titulo}
          </Link>
        ))}
      </nav>

      {facturas.length === 0 ? (
        busqueda || filtro ? (
          <Vacio>Ninguna factura coincide con la búsqueda o el filtro. <Link href="/facturacion" className="font-bold text-secondary underline">Ver todas</Link></Vacio>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-outline-variant/50 p-space-xl text-center">
            <p className="font-title-md text-title-md font-bold text-primary">Todavía no hay facturas</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Aquí aparecerán las facturas que emitas. Lo habitual es crearlas desde un pedido aceptado.
            </p>
            <div className="mt-space-md flex flex-wrap justify-center gap-space-sm">
              <Link href="/ventas/pedidos?facturacion=pendiente" className="inline-flex min-h-11 items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Ver pedidos por facturar</Link>
              {nueva}
            </div>
          </div>
        )
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <caption className="sr-only">Facturas</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Número</th>
                <th scope="col" className={claseTh}>Cliente</th>
                <th scope="col" className={claseTh}>Fecha</th>
                <th scope="col" className={claseTh}>Vence</th>
                <th scope="col" className={`${claseTh} text-right`}>Total</th>
                <th scope="col" className={`${claseTh} text-right`}>Pendiente</th>
                <th scope="col" className={claseTh}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {facturas.map((f) => (
                <tr key={f.id} className="border-b border-surface-container-high/40 last:border-0 hover:bg-surface-container-low">
                  <td className="py-space-sm pr-space-md">
                    <Link href={`/facturacion/facturas/${f.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">
                      {f.codigo ?? 'Borrador'}
                    </Link>
                    {f.tipo !== 'ordinaria' && (
                      <span className="block font-body-sm text-[11px] text-on-surface-variant">
                        {f.tipo === 'abono' ? 'Abono' : 'Rectificativa'} de {f.factura_origen_codigo}
                      </span>
                    )}
                  </td>
                  <td className="py-space-sm pr-space-md font-body-md text-[14px] text-on-surface">{f.empresa_nombre}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(f.fecha_expedicion)}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                    {fecha(f.fecha_vencimiento)}
                    {f.estado_cobro === 'vencida' && <span className="block font-semibold text-error">! hace {f.dias_vencida} días</span>}
                  </td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(f.total)}</td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                    {['pendiente', 'parcial', 'vencida'].includes(f.estado_cobro) ? importe(f.pendiente) : '—'}
                  </td>
                  <td className="py-space-sm"><ChipEstado estado={ESTADO_COBRO[f.estado_cobro]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Paginacion ruta="/facturacion" pagina={pagina} total={total} extra={{ q: busqueda || undefined, estado: filtro || undefined }} />
    </>
  );
}

function Indicador({ href, valor, titulo, nota, aviso = false }: {
  href: string; valor: string; titulo: string; nota: string; aviso?: boolean;
}) {
  return (
    <Link href={href} className="group rounded-xl">
      <Tarjeta className={`h-full transition-shadow group-hover:shadow-tier-2 ${aviso ? 'ring-2 ring-error/40' : ''}`}>
        <p className={`font-headline-sm text-[22px] font-bold tabular-nums ${aviso ? 'text-error' : 'text-primary'}`}>
          {aviso ? '! ' : ''}{valor}
        </p>
        <p className="mt-1 font-label-md text-[13px] font-bold text-on-surface">{titulo}</p>
        <p className="font-body-sm text-[12px] text-on-surface-variant">{nota} →</p>
      </Tarjeta>
    </Link>
  );
}
