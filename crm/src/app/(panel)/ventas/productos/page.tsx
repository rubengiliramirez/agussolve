import Link from 'next/link';

import { guardarProducto } from '@/app/actions/ventas';
import { FormularioModal } from '@/components/FormularioModal';
import { CamposProducto } from '@/components/ventas/CamposProducto';
import { CabeceraPagina, Chip, claseInput, claseTh, MigasPan, Tarjeta, Vacio } from '@/components/ui';
import { importe } from '@/lib/formato';
import { clienteSupabase, comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { porcentaje } from '@/lib/ventas';
import type { Servicio } from '@/types/database';
import { ETIQUETAS_PERIODICIDAD, ETIQUETAS_TIPO_PRODUCTO, type TipoImpuesto } from '@/types/ventas';

export const dynamic = 'force-dynamic';

/**
 * Productos: el catálogo de lo que vende AgusSolve (antes «Catálogo»).
 * Lo ve todo el equipo de ventas; lo mantienen admin y administración (RLS).
 */
export default async function ProductosPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const supabase = await clienteSupabase();
  // El perfil (solo para lo que se enseña) se resuelve a la vez que las consultas
  const sesionP = sesionActual();
  const q = ((await searchParams).q ?? '').replace(/[,()"'\\%_*:]/g, ' ').trim().slice(0, 60);

  let consulta = supabase.from('servicios').select('*').order('activo', { ascending: false }).order('nombre');
  if (q) consulta = consulta.or(`nombre.ilike.%${q}%,codigo.ilike.%${q}%`);
  const [productosRes, impuestosRes] = await Promise.all([
    consulta,
    supabase.from('tipos_impuesto').select('*').order('porcentaje', { ascending: false }),
  ]);
  const { perfil } = await sesionP;
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  const productos = comprobar(productosRes, 'los productos') as Servicio[];
  const impuestos = (impuestosRes.data ?? []) as TipoImpuesto[];
  const iva = new Map(impuestos.map((i) => [i.id, i]));

  return (
    <>
      <MigasPan items={[{ texto: 'Ventas', href: '/ventas' }, { texto: 'Productos' }]} />
      <CabeceraPagina sobretitulo="Lo que vendemos" titulo="Productos">
        {puedeEditar && (
          <FormularioModal titulo="Nuevo producto" etiquetaAbrir="Nuevo producto" etiquetaGuardar="Crear producto" accion={guardarProducto}>
            <CamposProducto impuestos={impuestos} />
          </FormularioModal>
        )}
      </CabeceraPagina>

      {!puedeEditar && (
        <p className="mb-space-lg rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
          Solo un administrador o administración puede crear productos o cambiar precios. En cada
          presupuesto puedes ajustar el precio de la línea sin tocar el catálogo.
        </p>
      )}

      <form action="/ventas/productos" className="mb-space-md flex flex-wrap gap-space-sm">
        <input name="q" type="search" maxLength={60} defaultValue={q} aria-label="Buscar productos"
          placeholder="Buscar por nombre o código…" className={`${claseInput} max-w-sm`} />
        <button type="submit" className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">Buscar</button>
        {q && <Link href="/ventas/productos" className="self-center font-label-md text-[13px] text-secondary hover:underline">Limpiar</Link>}
      </form>

      {productos.length === 0 ? (
        <Vacio>
          {q ? `Ningún producto coincide con «${q}».` : 'El catálogo está vacío. Los productos que crees aparecerán aquí y se podrán añadir a los presupuestos.'}
        </Vacio>
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <caption className="sr-only">Productos del catálogo</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Código</th>
                <th scope="col" className={claseTh}>Nombre</th>
                <th scope="col" className={claseTh}>Tipo</th>
                <th scope="col" className={`${claseTh} text-right`}>Precio</th>
                <th scope="col" className={`${claseTh} text-right`}>IVA</th>
                <th scope="col" className={claseTh}>Estado</th>
                {puedeEditar && <th scope="col" className={claseTh}><span className="sr-only">Acciones</span></th>}
              </tr>
            </thead>
            <tbody>
              {productos.map((pr) => (
                <tr key={pr.id} className={`border-b border-surface-container-high/40 last:border-0 ${pr.activo ? '' : 'text-on-surface-variant'}`}>
                  <td className="py-space-sm pr-space-md font-mono text-[12px] text-on-surface-variant">{pr.codigo ?? '—'}</td>
                  <td className="py-space-sm pr-space-md">
                    <span className="font-body-md text-[14px] font-semibold text-on-surface">{pr.nombre}</span>
                    {pr.descripcion && <span className="block font-body-sm text-[12px] text-on-surface-variant">{pr.descripcion}</span>}
                  </td>
                  <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">
                    {ETIQUETAS_TIPO_PRODUCTO[pr.tipo ?? 'servicio']}
                    {pr.periodicidad ? ` · ${ETIQUETAS_PERIODICIDAD[pr.periodicidad].toLowerCase()}` : ''}
                  </td>
                  <td className="py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">
                    {importe(pr.precio_base)}
                    <span className="block font-body-sm text-[11px] font-normal text-on-surface-variant">por {pr.unidad ?? 'unidad'}</span>
                  </td>
                  <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                    {pr.tipo_impuesto_id && iva.get(pr.tipo_impuesto_id) ? porcentaje(iva.get(pr.tipo_impuesto_id)!.porcentaje) : '—'}
                  </td>
                  <td className="py-space-sm pr-space-md">
                    <Chip tono={pr.activo ? 'bg-brand-emerald-tint text-on-secondary-fixed-variant' : 'bg-surface-container-highest text-on-surface-variant'}>
                      {pr.activo ? '✓ Activo' : '– Retirado'}
                    </Chip>
                  </td>
                  {puedeEditar && (
                    <td className="py-space-sm text-right">
                      <FormularioModal titulo={`Editar ${pr.nombre}`} etiquetaAbrir="Editar" etiquetaGuardar="Guardar producto" accion={guardarProducto} variante="secundario">
                        <CamposProducto impuestos={impuestos} producto={pr} />
                      </FormularioModal>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}
    </>
  );
}
