import Link from 'next/link';

import { AvisoSimulacion, Filtros, Indicador } from '@/components/facturacion/Indicador';
import { RankingHorizontal } from '@/components/graficos-crm';
import { IngresosGastos, LeyendaResultado } from '@/components/graficos-informes';
import { TarjetaGrafico } from '@/components/graficos';
import { CabeceraPagina, Campo, claseBoton, claseInput, claseTh, Tarjeta, Vacio } from '@/components/ui';
import { COLORES_GRAFICO } from '@/lib/colores-grafico';
import { hoyMadrid, importe, plural } from '@/lib/formato';
import { agrupar, MESES_CORTOS, MESES_LARGOS, porMes, resumenIva, TIPOS_EXPORTACION, TRAMOS_DEUDA, type Tramo } from '@/lib/informes';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { porcentaje } from '@/lib/ventas';

export const dynamic = 'force-dynamic';

type Deuda = { id: string; codigo: string; empresa_id: string; empresa_nombre: string; pendiente: number; dias: number; tramo: Tramo };
type FilaIva = { tipo: string; trimestre: number; porcentaje: number | null; base: number; cuota: number; retencion: number };

/**
 * Informes financieros (solo admin y administración): ventas frente a
 * gastos, antigüedad de la deuda, IVA por trimestre (orientativo para el
 * modelo 303) y exportaciones en CSV para Excel.
 */
export default async function InformesFinancierosPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const { supabase, perfil } = await sesionActual();
  if (!tieneRol(perfil, 'admin', 'administracion')) {
    return (
      <>
        <CabeceraPagina sobretitulo="Facturación" titulo="Informes financieros" />
        <Vacio>
          Solo Administración puede ver los informes financieros. Las ventas están en{' '}
          <Link href="/ventas/informes" className="font-bold text-secondary underline">Ventas → Informes</Link>.
        </Vacio>
      </>
    );
  }

  const p = await searchParams;
  const hoy = hoyMadrid();
  const anioActual = Number(hoy.slice(0, 4));
  const { data: aniosRes } = await supabase.from('vista_informe_facturas').select('anio');
  const anios = [...new Set([anioActual, ...((aniosRes ?? []) as Array<{ anio: number }>).map((x) => x.anio)])].sort((a, b) => b - a);
  const anio = anios.includes(Number(p.anio)) ? Number(p.anio) : anioActual;
  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;

  const [ventasRes, gastosRes, deudaRes, ivaRes] = await Promise.all([
    supabase.from('vista_informe_facturas').select('mes, base_imponible').eq('anio', anio),
    supabase.from('facturas_recibidas').select('fecha_expedicion, base_imponible, categoria_gasto, estado').gte('fecha_expedicion', desde).lte('fecha_expedicion', hasta).neq('estado', 'pendiente_revision'),
    supabase.from('vista_antiguedad_deuda').select('id, codigo, empresa_id, empresa_nombre, pendiente, dias, tramo').order('dias', { ascending: false }),
    supabase.from('vista_iva_trimestral').select('tipo, trimestre, porcentaje, base, cuota, retencion').eq('anio', anio),
  ]);
  const ventas = comprobar(ventasRes, 'las ventas') as Array<{ mes: string; base_imponible: number }>;
  const gastos = comprobar(gastosRes, 'los gastos') as Array<{ fecha_expedicion: string; base_imponible: number; categoria_gasto: string | null }>;
  const deuda = comprobar(deudaRes, 'la deuda') as Deuda[];
  const iva = comprobar(ivaRes, 'el IVA') as FilaIva[];

  const mesesVentas = porMes(anio, ventas.map((v) => ({ mes: v.mes, valor: v.base_imponible })));
  const mesesGastos = porMes(anio, gastos.map((g) => ({ mes: g.fecha_expedicion.slice(0, 7), valor: g.base_imponible })));
  const resultadoMes = mesesVentas.map((m, i) => ({ etiqueta: m.etiqueta, titulo: m.titulo, ingresos: m.valor, gastos: mesesGastos[i].valor }));
  const totalVentas = mesesVentas.reduce((s, m) => s + m.valor, 0);
  const totalGastos = mesesGastos.reduce((s, m) => s + m.valor, 0);
  const totalDeuda = deuda.reduce((s, d) => s + Number(d.pendiente), 0);
  const deudaVieja = deuda.filter((d) => d.tramo === '61_90' || d.tramo === 'mas_90');

  // Deuda por tramo y por cliente
  const porTramo = TRAMOS_DEUDA.map((t) => ({
    ...t, valor: Math.round(deuda.filter((d) => d.tramo === t.clave).reduce((s, d) => s + Number(d.pendiente), 0) * 100) / 100,
  }));
  const clientes = [...new Set(deuda.map((d) => d.empresa_nombre))].map((nombre) => {
    const suyas = deuda.filter((d) => d.empresa_nombre === nombre);
    const tramo = (t: Tramo) => suyas.filter((d) => d.tramo === t).reduce((s, d) => s + Number(d.pendiente), 0);
    return {
      nombre, id: suyas[0].empresa_id, facturas: suyas.length,
      tramos: Object.fromEntries(TRAMOS_DEUDA.map((t) => [t.clave, tramo(t.clave)])) as Record<Tramo, number>,
      total: suyas.reduce((s, d) => s + Number(d.pendiente), 0),
    };
  }).sort((a, b) => b.total - a.total);

  const categorias = agrupar(gastos, (g) => g.categoria_gasto ?? 'Sin categoría', (g) => g.base_imponible);
  const trimestres = [1, 2, 3, 4].map((t) => ({ t, ...resumenIva(iva, t) }));
  const enlace = (a: string) => `/facturacion/informes?anio=${a}`;
  const trimestreDe = (t: number) => `${MESES_LARGOS[(t - 1) * 3]} a ${MESES_LARGOS[t * 3 - 1]}`;

  return (
    <>
      <CabeceraPagina sobretitulo="Facturación" titulo={`Informes financieros de ${anio}`} />
      <Filtros etiqueta="Elegir el año" opciones={anios.map((a) => ({ valor: String(a), titulo: String(a) }))} actual={String(anio)} enlace={enlace} />

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href="/ventas/informes" valor={importe(totalVentas)} titulo="Ventas" nota="Sin IVA, con abonos restados" />
        <Indicador href="/facturacion/gastos" valor={importe(totalGastos)} titulo="Gastos" nota="Facturas de proveedor revisadas, sin IVA" />
        <Indicador href="#resultado" valor={importe(totalVentas - totalGastos)} titulo="Ventas menos gastos" nota="Orientativo: sin nóminas ni amortizaciones" aviso={totalVentas - totalGastos < 0} />
        <Indicador href="#deuda" valor={importe(totalDeuda)} titulo="Pendiente de cobro hoy" nota={`${plural(deudaVieja.length, 'factura')} con más de 60 días`} aviso={deudaVieja.length > 0} />
      </section>

      <div id="resultado" className="mb-space-lg grid scroll-mt-space-lg grid-cols-1 gap-space-lg xl:grid-cols-3">
        <TarjetaGrafico className="xl:col-span-2" titulo="Ventas y gastos por mes" subtitulo="Base imponible, sin IVA" extra={<LeyendaResultado />}>
          <IngresosGastos datos={resultadoMes} />
        </TarjetaGrafico>
        <TarjetaGrafico titulo="Gastos por categoría" subtitulo={`${anio}, sin IVA`}>
          {categorias.length ? (
            <RankingHorizontal filas={categorias.map((c) => ({ nombre: c.nombre, valor: c.valor }))} unidad="euros" etiquetaSerie="Gasto" color={COLORES_GRAFICO.crm} />
          ) : <Vacio>Sin gastos revisados este año.</Vacio>}
        </TarjetaGrafico>
      </div>

      {/* ------------------------------------------------ deuda */}
      <section id="deuda" className="mb-space-xl scroll-mt-space-lg">
        <h2 className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">Antigüedad de la deuda</h2>
        <p className="-mt-space-sm mb-space-md font-body-sm text-[13px] text-on-surface-variant">Lo que falta por cobrar hoy, según los días que lleva vencido (no depende del año elegido).</p>
        {deuda.length === 0 ? (
          <Vacio>✓ No hay nada pendiente de cobro.</Vacio>
        ) : (
          <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
            <TarjetaGrafico titulo="Por tramo" subtitulo="En naranja, lo de más de 60 días">
              <RankingHorizontal
                filas={porTramo.map((t) => ({ nombre: t.titulo, valor: t.valor, resaltado: (t.clave === '61_90' || t.clave === 'mas_90') && t.valor > 0 }))}
                unidad="euros" etiquetaSerie="Pendiente" color={COLORES_GRAFICO.crm}
              />
            </TarjetaGrafico>
            <Tarjeta className="overflow-x-auto xl:col-span-2">
              <table className="w-full min-w-[720px]">
                <caption className="sr-only">Deuda pendiente por cliente y tramo de antigüedad</caption>
                <thead>
                  <tr className="border-b border-surface-container-high text-left">
                    <th scope="col" className={claseTh}>Cliente</th>
                    {TRAMOS_DEUDA.map((t) => <th key={t.clave} scope="col" className={`${claseTh} text-right`}>{t.titulo}</th>)}
                    <th scope="col" className={`${claseTh} text-right`}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {clientes.map((c) => (
                    <tr key={c.nombre} className="border-b border-surface-container-high/40 last:border-0">
                      <td className="py-space-sm pr-space-md">
                        <Link href={`/empresas/${c.id}`} className="font-semibold text-secondary hover:underline">{c.nombre}</Link>
                        <span className="block font-body-sm text-[11px] text-on-surface-variant">{plural(c.facturas, 'factura')}</span>
                      </td>
                      {TRAMOS_DEUDA.map((t) => (
                        <td key={t.clave} className={`whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums ${c.tramos[t.clave] && (t.clave === '61_90' || t.clave === 'mas_90') ? 'font-bold text-error' : ''}`}>
                          {c.tramos[t.clave] ? importe(c.tramos[t.clave]) : '—'}
                        </td>
                      ))}
                      <td className="whitespace-nowrap py-space-sm text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(c.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Tarjeta>
          </div>
        )}
      </section>

      {/* ------------------------------------------------ IVA */}
      <section id="iva" className="mb-space-xl scroll-mt-space-lg">
        <h2 className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">IVA por trimestre</h2>
        <AvisoSimulacion>
          Orientativo, como ayuda para el modelo 303: el CRM no presenta nada a la AEAT. Cuenta las facturas emitidas y las de proveedor ya revisadas; la gestoría hace la declaración.
        </AvisoSimulacion>
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <caption className="sr-only">IVA repercutido y soportado por trimestre de {anio}</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Trimestre</th>
                <th scope="col" className={`${claseTh} text-right`}>Base de ventas</th>
                <th scope="col" className={`${claseTh} text-right`}>IVA repercutido</th>
                <th scope="col" className={`${claseTh} text-right`}>Base de gastos</th>
                <th scope="col" className={`${claseTh} text-right`}>IVA soportado</th>
                <th scope="col" className={`${claseTh} text-right`}>Retenciones</th>
                <th scope="col" className={`${claseTh} text-right`}>Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {trimestres.map((r) => (
                <tr key={r.t} className="border-b border-surface-container-high/40 align-top last:border-0">
                  <td className="py-space-sm pr-space-md">
                    <span className="font-title-md text-[14px] font-bold text-primary">{r.t}T</span>
                    <span className="block font-body-sm text-[11px] text-on-surface-variant">{trimestreDe(r.t)}</span>
                  </td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{importe(r.baseRepercutida)}</td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">
                    {importe(r.totalRepercutido)}
                    {r.repercutido.map((x) => (
                      <span key={x.porcentaje} className="block text-[11px] text-on-surface-variant">{porcentaje(x.porcentaje)}: {importe(x.cuota)}</span>
                    ))}
                  </td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{importe(r.baseSoportada)}</td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{importe(r.totalSoportado)}</td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{importe(r.retenciones)}</td>
                  <td className="whitespace-nowrap py-space-sm text-right">
                    <span className="font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(r.resultado)}</span>
                    <span className="block font-body-sm text-[11px] text-on-surface-variant">
                      {r.resultado > 0 ? 'a ingresar' : r.resultado < 0 ? 'a compensar' : 'sin diferencia'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
        <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
          Las retenciones son el IRPF que retienes a profesionales: se declaran aparte (modelo 111).
        </p>
      </section>

      {/* ------------------------------------------------ exportar */}
      <section id="exportar" className="scroll-mt-space-lg">
        <h2 className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">Exportar a Excel</h2>
        <Tarjeta>
          <form action="/api/exportar" method="get" className="grid grid-cols-1 items-end gap-space-md md:grid-cols-4">
            <Campo etiqueta="Qué" nombre="tipo">
              <select id="tipo" name="tipo" className={claseInput} defaultValue="facturas-emitidas">
                {Object.entries(TIPOS_EXPORTACION).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Desde" nombre="desde">
              <input id="desde" name="desde" type="date" required defaultValue={desde} className={claseInput} />
            </Campo>
            <Campo etiqueta="Hasta" nombre="hasta">
              <input id="hasta" name="hasta" type="date" required defaultValue={hasta > hoy ? hoy : hasta} className={claseInput} />
            </Campo>
            <button type="submit" className={`${claseBoton} min-h-11`}>Descargar CSV</button>
          </form>
          <p className="mt-space-md font-body-sm text-[12px] text-on-surface-variant">
            Archivo CSV con punto y coma y coma decimal: Excel y LibreOffice en español lo abren directamente. La deuda es la de hoy, sin importar las fechas.
          </p>
          <ul className="mt-space-sm flex flex-wrap gap-x-space-md gap-y-1 font-body-sm text-[13px]">
            {[1, 2, 3, 4].map((t) => (
              <li key={t}>
                <a href={`/api/exportar?tipo=facturas-emitidas&desde=${anio}-${String((t - 1) * 3 + 1).padStart(2, '0')}-01&hasta=${anio}-${String(t * 3).padStart(2, '0')}-${t === 1 || t === 4 ? '31' : '30'}`}
                  className="inline-flex min-h-11 items-center font-bold text-secondary underline">
                  Facturas emitidas del {t}T ({MESES_CORTOS[(t - 1) * 3]}–{MESES_CORTOS[t * 3 - 1]})
                </a>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </section>
    </>
  );
}
