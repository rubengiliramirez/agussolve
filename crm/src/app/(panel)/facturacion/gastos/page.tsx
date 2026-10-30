import Link from 'next/link';

import { guardarGasto } from '@/app/actions/finanzas';
import { configuracionAgente } from '@/lib/agente/bucle';
import { CamposGasto, type ProveedorOpcion } from '@/components/facturacion/CamposGasto';
import { Filtros, Indicador } from '@/components/facturacion/Indicador';
import { FormularioModal } from '@/components/FormularioModal';
import { CabeceraPagina, ChipEstado, claseInput, claseTh, Tarjeta, Vacio } from '@/components/ui';
import { ESTADO_GASTO, estadoGasto, type EstadoGasto } from '@/lib/finanzas';
import { fecha, hoyMadrid, importe, plural } from '@/lib/formato';
import { clienteSupabase, comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import type { FacturaRecibida } from '@/types/facturacion';

export const dynamic = 'force-dynamic';
// La lectura de facturas con IA puede tardar hasta 50 s (modelo gratuito)
export const maxDuration = 60;

const FILTROS = [
  { valor: '', titulo: 'Todas' },
  { valor: 'revisar', titulo: 'Por revisar' },
  { valor: 'pendiente', titulo: 'Por pagar' },
  { valor: 'vencido', titulo: 'Vencidas' },
  { valor: 'pagado', titulo: 'Pagadas' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];

/** Gastos: las facturas que nos mandan los proveedores, por revisar, pagar o pagadas. */
export default async function GastosPage({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string }> }) {
  const supabase = await clienteSupabase();
  // Las consultas salen a la vez que se comprueba el perfil (RLS ya las limita a
  // Administración; si no tiene permiso, el resultado se descarta)
  const datosP = Promise.all([
    // Todas las columnas salvo datos_ocr (lo leído por la IA no se enseña en la lista)
    supabase.from('facturas_recibidas')
      .select('id, proveedor_id, numero_proveedor, fecha_expedicion, fecha_vencimiento, concepto, base_imponible, cuota_iva, retencion, total, categoria_gasto, estado, fecha_pago, movimiento_banco_id, archivo_path, origen, revisada_por, fecha_creacion, fecha_actualizacion')
      .order('fecha_expedicion', { ascending: false }),
    supabase.from('proveedores').select('id, nombre, nif, categoria_gasto, activo').order('nombre'),
  ]);
  const { perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  if (!puedeEditar) {
    return (
      <>
        <CabeceraPagina sobretitulo="Facturación" titulo="Gastos" />
        <Vacio>Solo Administración puede ver las facturas de proveedores.</Vacio>
      </>
    );
  }

  const p = await searchParams;
  const filtro: Filtro = FILTROS.some((f) => f.valor === p.estado) ? (p.estado as Filtro) : '';
  const busqueda = (p.q ?? '').trim().toLowerCase().slice(0, 60);
  const hoy = hoyMadrid();
  const inicioMes = `${hoy.slice(0, 7)}-01`;

  const [gastosRes, proveedoresRes] = await datosP;
  const gastos = (comprobar(gastosRes, 'los gastos') as Array<Omit<FacturaRecibida, 'datos_ocr'>>)
    .map((g) => ({ ...g, datos_ocr: null }) as FacturaRecibida);
  const proveedores = (proveedoresRes.data ?? []) as Array<ProveedorOpcion & { activo: boolean }>;
  const nombre = new Map(proveedores.map((x) => [x.id, x.nombre]));

  const conEstado = gastos.map((g) => ({ ...g, situacion: estadoGasto(g, hoy) as EstadoGasto }));
  const porPagar = conEstado.filter((g) => g.situacion === 'pendiente' || g.situacion === 'vencido' || g.situacion === 'revisar');
  const vencidos = conEstado.filter((g) => g.situacion === 'vencido');
  const revisar = conEstado.filter((g) => g.situacion === 'revisar');
  const delMes = conEstado.filter((g) => g.fecha_expedicion >= inicioMes);
  const suma = (lista: typeof conEstado, campo: 'total' | 'base_imponible' = 'total') => lista.reduce((t, g) => t + Number(g[campo]), 0);

  const lista = conEstado
    .filter((g) => !filtro || g.situacion === filtro)
    .filter((g) => !busqueda || `${g.numero_proveedor} ${nombre.get(g.proveedor_id) ?? ''} ${g.concepto ?? ''}`.toLowerCase().includes(busqueda));
  const enlace = (estado: string) => (estado ? `/facturacion/gastos?estado=${estado}` : '/facturacion/gastos');

  const nueva = (
    <FormularioModal titulo="Nueva factura de proveedor" etiquetaAbrir="Registrar gasto" etiquetaGuardar="Guardar gasto" accion={guardarGasto}>
      <CamposGasto proveedores={proveedores.filter((x) => x.activo)} lectorIA={configuracionAgente().configurado} />
    </FormularioModal>
  );

  return (
    <>
      <CabeceraPagina sobretitulo="Facturación" titulo="Gastos">
        <div className="flex flex-wrap gap-space-sm">
          <Link href="/facturacion/proveedores" className="inline-flex min-h-11 items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Proveedores</Link>
          {nueva}
        </div>
      </CabeceraPagina>

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href={enlace('pendiente')} valor={importe(suma(porPagar))} titulo="Por pagar" nota={plural(porPagar.length, 'factura')} />
        <Indicador href={enlace('vencido')} valor={importe(suma(vencidos))} titulo="Vencido" nota={`${plural(vencidos.length, 'factura')} · págalas`} aviso={vencidos.length > 0} />
        <Indicador href={enlace('revisar')} valor={String(revisar.length)} titulo="Por revisar" nota="Comprueba los datos antes de pagar" />
        <Indicador href={enlace('')} valor={importe(suma(delMes, 'base_imponible'))} titulo="Gasto de este mes" nota="Base imponible, sin IVA" />
      </section>

      <form action="/facturacion/gastos" className="mb-space-md flex flex-wrap gap-space-sm">
        {filtro && <input type="hidden" name="estado" value={filtro} />}
        <input name="q" type="search" maxLength={60} defaultValue={p.q ?? ''} aria-label="Buscar gastos"
          placeholder="Buscar por número, proveedor o concepto…" className={`${claseInput} max-w-sm`} />
        <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Buscar</button>
      </form>
      <Filtros etiqueta="Filtrar gastos" opciones={FILTROS} actual={filtro} enlace={enlace} />

      {lista.length === 0 ? (
        gastos.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-outline-variant/50 p-space-xl text-center">
            <p className="font-title-md text-title-md font-bold text-primary">Todavía no hay gastos</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Registra aquí las facturas que te mandan los proveedores para saber qué hay que pagar y cuándo.
            </p>
            <div className="mt-space-md flex justify-center">{nueva}</div>
          </div>
        ) : (
          <Vacio>Ninguna factura coincide. <Link href="/facturacion/gastos" className="font-bold text-secondary underline">Ver todas</Link></Vacio>
        )
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <caption className="sr-only">Facturas de proveedores</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Factura</th>
                <th scope="col" className={claseTh}>Proveedor</th>
                <th scope="col" className={claseTh}>Fecha</th>
                <th scope="col" className={claseTh}>Vence</th>
                <th scope="col" className={claseTh}>Categoría</th>
                <th scope="col" className={`${claseTh} text-right`}>Total</th>
                <th scope="col" className={claseTh}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((g) => (
                <tr key={g.id} className="border-b border-surface-container-high/40 last:border-0 hover:bg-surface-container-low">
                  <td className="py-space-sm pr-space-md">
                    <Link href={`/facturacion/gastos/${g.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">{g.numero_proveedor}</Link>
                    {g.concepto && <span className="block max-w-[16rem] truncate font-body-sm text-[11px] text-on-surface-variant">{g.concepto}</span>}
                  </td>
                  <td className="py-space-sm pr-space-md font-body-md text-[14px]">{nombre.get(g.proveedor_id)}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(g.fecha_expedicion)}</td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                    {g.situacion === 'pagado' ? `Pagada ${fecha(g.fecha_pago)}` : fecha(g.fecha_vencimiento)}
                  </td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">{g.categoria_gasto ?? '—'}</td>
                  <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(g.total)}</td>
                  <td className="py-space-sm"><ChipEstado estado={ESTADO_GASTO[g.situacion]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}
    </>
  );
}
