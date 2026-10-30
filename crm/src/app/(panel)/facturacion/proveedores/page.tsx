import Link from 'next/link';

import { cambiarActivoProveedor, guardarProveedor } from '@/app/actions/finanzas';
import { FormularioModal } from '@/components/FormularioModal';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CabeceraPagina, Campo, Chip, claseInput, claseTh, MigasPan, Tarjeta, Vacio } from '@/components/ui';
import { importe } from '@/lib/formato';
import { clienteSupabase, comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import type { FacturaRecibida, Proveedor } from '@/types/facturacion';

export const dynamic = 'force-dynamic';

/** Proveedores: a quién se le compra. No se borran (tienen facturas): se desactivan. */
export default async function ProveedoresPage() {
  const supabase = await clienteSupabase();
  // Las consultas salen a la vez que se comprueba el perfil (RLS ya las limita a Administración)
  const datosP = Promise.all([
    supabase.from('proveedores').select('*').order('activo', { ascending: false }).order('nombre'),
    supabase.from('facturas_recibidas').select('proveedor_id, total, estado'),
  ]);
  const { perfil } = await sesionActual();
  if (!tieneRol(perfil, 'admin', 'administracion')) {
    return (
      <>
        <CabeceraPagina sobretitulo="Facturación" titulo="Proveedores" />
        <Vacio>Solo Administración puede ver los proveedores.</Vacio>
      </>
    );
  }

  const [proveedoresRes, gastosRes] = await datosP;
  const proveedores = comprobar(proveedoresRes, 'los proveedores') as Proveedor[];
  const gastos = (gastosRes.data ?? []) as Array<Pick<FacturaRecibida, 'proveedor_id' | 'total' | 'estado'>>;
  const resumen = (id: string) => {
    const suyos = gastos.filter((g) => g.proveedor_id === id);
    return { n: suyos.length, pendiente: suyos.filter((g) => g.estado !== 'pagada').reduce((t, g) => t + Number(g.total), 0) };
  };

  return (
    <>
      <MigasPan items={[{ texto: 'Facturación', href: '/facturacion' }, { texto: 'Gastos', href: '/facturacion/gastos' }, { texto: 'Proveedores' }]} />
      <CabeceraPagina sobretitulo="Facturación" titulo="Proveedores">
        <FormularioModal titulo="Nuevo proveedor" etiquetaAbrir="Nuevo proveedor" etiquetaGuardar="Crear proveedor" accion={guardarProveedor}>
          <CamposProveedor />
        </FormularioModal>
      </CabeceraPagina>

      {proveedores.length === 0 ? (
        <Vacio>Todavía no hay proveedores. Créalos para poder registrar sus facturas en Gastos.</Vacio>
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <caption className="sr-only">Proveedores</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Proveedor</th>
                <th scope="col" className={claseTh}>Categoría</th>
                <th scope="col" className={claseTh}>Contacto</th>
                <th scope="col" className={`${claseTh} text-right`}>Facturas</th>
                <th scope="col" className={`${claseTh} text-right`}>Por pagar</th>
                <th scope="col" className={claseTh}><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {proveedores.map((x) => {
                const r = resumen(x.id);
                return (
                  <tr key={x.id} className={`border-b border-surface-container-high/40 align-top last:border-0 ${x.activo ? '' : 'opacity-70'}`}>
                    <td className="py-space-sm pr-space-md">
                      <span className="font-title-md text-[14px] font-bold text-primary">{x.nombre}</span>
                      {!x.activo && <> <Chip tono="bg-surface-container-highest text-on-surface-variant">– Inactivo</Chip></>}
                      <span className="block font-body-sm text-[12px] text-on-surface-variant">{x.nif ?? 'Sin NIF'}</span>
                    </td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">{x.categoria_gasto ?? '—'}</td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px]">
                      {x.email ? <a href={`mailto:${x.email}`} className="text-secondary underline">{x.email}</a> : '—'}
                      {x.telefono && <span className="block text-on-surface-variant">{x.telefono}</span>}
                    </td>
                    <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">
                      {r.n > 0 ? <Link href={`/facturacion/gastos?q=${encodeURIComponent(x.nombre)}`} className="font-bold text-secondary hover:underline">{r.n}</Link> : 0}
                    </td>
                    <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{r.pendiente ? importe(r.pendiente) : '—'}</td>
                    <td className="py-space-sm">
                      <div className="flex flex-wrap justify-end gap-space-sm">
                        <FormularioModal titulo={`Editar ${x.nombre}`} etiquetaAbrir="Editar" etiquetaGuardar="Guardar" accion={guardarProveedor} variante="secundario">
                          <CamposProveedor proveedor={x} />
                        </FormularioModal>
                        {x.activo ? (
                          <BotonAccion variante="texto" texto="Desactivar" accion={cambiarActivoProveedor.bind(null, x.id, false)}
                            confirmar={`¿Desactivar ${x.nombre}? Sus facturas se quedan; solo deja de salir al registrar gastos.`} textoConfirmar="Desactivar" />
                        ) : (
                          <BotonAccion variante="texto" texto="Activar" accion={cambiarActivoProveedor.bind(null, x.id, true)} />
                        )}
                      </div>
                    </td>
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

function CamposProveedor({ proveedor }: { proveedor?: Proveedor }) {
  return (
    <>
      {proveedor && <input type="hidden" name="id" value={proveedor.id} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Nombre *" nombre="nombre">
          <input id="nombre" name="nombre" required minLength={2} maxLength={160} defaultValue={proveedor?.nombre ?? ''} className={claseInput} placeholder="Nube Ibérica S.L." />
        </Campo>
        <Campo etiqueta="NIF" nombre="nif">
          <input id="nif" name="nif" maxLength={12} defaultValue={proveedor?.nif ?? ''} className={`${claseInput} uppercase`} placeholder="B12345678" />
        </Campo>
        <Campo etiqueta="Correo" nombre="email">
          <input id="email" name="email" type="email" maxLength={160} defaultValue={proveedor?.email ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Teléfono" nombre="telefono">
          <input id="telefono" name="telefono" type="tel" maxLength={30} defaultValue={proveedor?.telefono ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Dirección" nombre="direccion">
          <input id="direccion" name="direccion" maxLength={200} defaultValue={proveedor?.direccion ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Categoría de gasto" nombre="categoria_gasto">
          <input id="categoria_gasto" name="categoria_gasto" maxLength={80} defaultValue={proveedor?.categoria_gasto ?? ''} className={claseInput} placeholder="Infraestructura" />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">Se propone al registrar sus facturas.</span>
        </Campo>
      </div>
      <Campo etiqueta="Notas" nombre="notas">
        <textarea id="notas" name="notas" rows={2} maxLength={1000} defaultValue={proveedor?.notas ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
    </>
  );
}
