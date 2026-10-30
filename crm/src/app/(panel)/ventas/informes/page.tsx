import Link from 'next/link';

import { Filtros, Indicador } from '@/components/facturacion/Indicador';
import { BarrasMensuales, EmbudoVentas, RankingHorizontal } from '@/components/graficos-crm';
import { TarjetaGrafico } from '@/components/graficos';
import { CabeceraPagina, claseTh, Tarjeta, Vacio } from '@/components/ui';
import { COLORES_GRAFICO } from '@/lib/colores-grafico';
import { hoyMadrid, importe, plural } from '@/lib/formato';
import { agrupar, porMes, tasa } from '@/lib/informes';
import { clienteSupabase, comprobar } from '@/lib/sesion';

export const dynamic = 'force-dynamic';

interface FilaFactura {
  id: string; tipo: string; mes: string; anio: number; empresa_id: string; empresa_nombre: string;
  comercial_id: string | null; comercial_nombre: string | null; base_imponible: number; total: number;
}
interface FilaEmbudo {
  id: string; anio: number; comercial_id: string | null; comercial_nombre: string | null; estado: string;
  total: number; enviado: boolean; aceptado: boolean; facturado: number; cobrado: number;
}

const SIN_COMERCIAL = 'Sin comercial asignado';

/**
 * Informes de ventas: lo facturado por mes, por comercial y por cliente, y
 * el embudo presupuesto → pedido → factura → cobro. Lo ven admin, comercial
 * y administración (los datos los filtra RLS en las vistas de la migración 019).
 */
export default async function InformesVentasPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const supabase = await clienteSupabase();
  const p = await searchParams;
  const anioActual = Number(hoyMadrid().slice(0, 4));

  const [aniosFactRes, aniosPresRes] = await Promise.all([
    supabase.from('vista_informe_facturas').select('anio'),
    supabase.from('vista_informe_embudo').select('anio'),
  ]);
  const anios = [...new Set([anioActual, ...((aniosFactRes.data ?? []) as Array<{ anio: number }>).map((x) => x.anio), ...((aniosPresRes.data ?? []) as Array<{ anio: number }>).map((x) => x.anio)])]
    .filter(Boolean).sort((a, b) => b - a);
  const anio = anios.includes(Number(p.anio)) ? Number(p.anio) : anioActual;

  const [facturasRes, embudoRes] = await Promise.all([
    supabase.from('vista_informe_facturas').select('id, tipo, mes, anio, empresa_id, empresa_nombre, comercial_id, comercial_nombre, base_imponible, total').eq('anio', anio),
    supabase.from('vista_informe_embudo').select('id, anio, comercial_id, comercial_nombre, estado, total, enviado, aceptado, facturado, cobrado').eq('anio', anio),
  ]);
  const facturas = comprobar(facturasRes, 'las ventas') as FilaFactura[];
  const embudo = comprobar(embudoRes, 'los presupuestos') as FilaEmbudo[];

  // Indicadores
  const ventas = facturas.reduce((s, f) => s + Number(f.base_imponible), 0);
  const ordinarias = facturas.filter((f) => f.tipo === 'ordinaria');
  const enviados = embudo.filter((e) => e.enviado);
  const aceptados = embudo.filter((e) => e.aceptado);
  const meses = porMes(anio, facturas.map((f) => ({ mes: f.mes, valor: f.base_imponible })));
  const porComercial = agrupar(facturas, (f) => f.comercial_nombre ?? SIN_COMERCIAL, (f) => f.base_imponible);
  const porCliente = agrupar(facturas, (f) => f.empresa_nombre, (f) => f.base_imponible).filter((c) => c.valor > 0).slice(0, 8);
  const idCliente = new Map(facturas.map((f) => [f.empresa_nombre, f.empresa_id]));

  const fases = [
    { nombre: 'Presupuestos enviados', valor: enviados.length, importe: enviados.reduce((s, e) => s + Number(e.total), 0), color: COLORES_GRAFICO.rampa[0] },
    { nombre: 'Aceptados', valor: aceptados.length, importe: aceptados.reduce((s, e) => s + Number(e.total), 0), color: COLORES_GRAFICO.rampa[1] },
    { nombre: 'Facturados', valor: aceptados.filter((e) => Number(e.facturado) > 0).length, importe: aceptados.reduce((s, e) => s + Number(e.facturado), 0), color: COLORES_GRAFICO.rampa[3] },
    { nombre: 'Cobrados del todo', valor: aceptados.filter((e) => Number(e.facturado) > 0 && Number(e.cobrado) >= Number(e.facturado)).length, importe: aceptados.reduce((s, e) => s + Number(e.cobrado), 0), color: COLORES_GRAFICO.rampa[4] },
  ];

  // Embudo por comercial
  const comerciales = [...new Set(embudo.map((e) => e.comercial_nombre ?? SIN_COMERCIAL))].sort();
  const filasComercial = comerciales.map((nombre) => {
    const suyos = embudo.filter((e) => (e.comercial_nombre ?? SIN_COMERCIAL) === nombre);
    const env = suyos.filter((e) => e.enviado).length;
    const acep = suyos.filter((e) => e.aceptado).length;
    return {
      nombre, enviados: env, aceptados: acep, tasa: tasa(acep, env),
      facturado: suyos.reduce((s, e) => s + Number(e.facturado), 0),
      cobrado: suyos.reduce((s, e) => s + Number(e.cobrado), 0),
    };
  });

  const enlace = (a: string) => `/ventas/informes?anio=${a}`;
  const hayDatos = facturas.length > 0 || embudo.length > 0;

  return (
    <>
      <CabeceraPagina sobretitulo="Ventas" titulo={`Informes de ${anio}`} />
      <Filtros etiqueta="Elegir el año" opciones={anios.map((a) => ({ valor: String(a), titulo: String(a) }))} actual={String(anio)} enlace={enlace} />

      {!hayDatos ? (
        <Vacio>En {anio} todavía no hay presupuestos ni facturas.</Vacio>
      ) : (
        <>
          <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
            <Indicador href={`/facturacion`} valor={importe(ventas)} titulo="Ventas netas" nota="Sin IVA, con abonos restados" />
            <Indicador href={`/facturacion`} valor={String(ordinarias.length)} titulo="Facturas emitidas" nota={plural(facturas.length - ordinarias.length, 'rectificativa o abono', 'rectificativas o abonos')} />
            <Indicador href={`/facturacion`} valor={importe(ordinarias.length ? ordinarias.reduce((s, f) => s + Number(f.base_imponible), 0) / ordinarias.length : 0)} titulo="Factura media" nota="Base imponible por factura" />
            <Indicador href="/ventas" valor={`${tasa(aceptados.length, enviados.length)} %`} titulo="Presupuestos aceptados" nota={`${aceptados.length} de ${plural(enviados.length, 'enviado')}`} />
          </section>

          <div className="mb-space-lg grid grid-cols-1 gap-space-lg xl:grid-cols-2">
            <TarjetaGrafico titulo="Ventas por mes" subtitulo="Base imponible de las facturas emitidas, sin IVA">
              <BarrasMensuales datos={meses} etiquetaSerie="Ventas" color={COLORES_GRAFICO.web} />
            </TarjetaGrafico>
            <TarjetaGrafico titulo="Del presupuesto al cobro" subtitulo="Cuántos presupuestos llegan a cada paso (importes con IVA)">
              <EmbudoVentas fases={fases} href="/ventas" etiquetaSerie="Presupuestos" />
            </TarjetaGrafico>
          </div>

          <div className="mb-space-lg grid grid-cols-1 gap-space-lg xl:grid-cols-2">
            <TarjetaGrafico titulo="Ventas por comercial" subtitulo="Facturas que vienen de sus pedidos; las sueltas van aparte">
              {porComercial.length ? (
                <RankingHorizontal filas={porComercial.map((c) => ({ nombre: c.nombre, valor: c.valor }))} unidad="euros" etiquetaSerie="Ventas" color={COLORES_GRAFICO.crm} />
              ) : <Vacio>Sin facturas este año.</Vacio>}
            </TarjetaGrafico>
            <TarjetaGrafico titulo="Mejores clientes" subtitulo="Los 8 que más han comprado este año, sin IVA">
              {porCliente.length ? (
                <RankingHorizontal
                  filas={porCliente.map((c, i) => ({ nombre: c.nombre, valor: c.valor, resaltado: i === 0, href: `/empresas/${idCliente.get(c.nombre)}` }))}
                  unidad="euros" etiquetaSerie="Ventas" color={COLORES_GRAFICO.crm}
                />
              ) : <Vacio>Sin facturas este año.</Vacio>}
            </TarjetaGrafico>
          </div>

          <section>
            <h2 className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">Presupuestos por comercial</h2>
            <Tarjeta className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <caption className="sr-only">Presupuestos, aceptación, facturado y cobrado por comercial en {anio}</caption>
                <thead>
                  <tr className="border-b border-surface-container-high text-left">
                    <th scope="col" className={claseTh}>Comercial</th>
                    <th scope="col" className={`${claseTh} text-right`}>Enviados</th>
                    <th scope="col" className={`${claseTh} text-right`}>Aceptados</th>
                    <th scope="col" className={`${claseTh} text-right`}>Aceptación</th>
                    <th scope="col" className={`${claseTh} text-right`}>Facturado</th>
                    <th scope="col" className={`${claseTh} text-right`}>Cobrado</th>
                  </tr>
                </thead>
                <tbody>
                  {filasComercial.map((c) => (
                    <tr key={c.nombre} className="border-b border-surface-container-high/40 last:border-0">
                      <td className="py-space-sm pr-space-md font-body-md text-[14px] font-semibold text-on-surface">{c.nombre}</td>
                      <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{c.enviados}</td>
                      <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{c.aceptados}</td>
                      <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] font-bold tabular-nums text-primary">{c.tasa} %</td>
                      <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{importe(c.facturado)}</td>
                      <td className="whitespace-nowrap py-space-sm text-right font-body-sm text-[13px] tabular-nums">{importe(c.cobrado)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Tarjeta>
            <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
              Facturado y cobrado, con IVA. Más detalle del dinero en <Link href="/facturacion/informes" className="font-bold text-secondary underline">Facturación → Informes</Link> (solo administración).
            </p>
          </section>
        </>
      )}
    </>
  );
}
