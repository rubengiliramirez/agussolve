import Link from 'next/link';
import { notFound } from 'next/navigation';

import { deshacerPagoGasto, guardarGasto, marcarGastoPagado, marcarGastoRevisado } from '@/app/actions/finanzas';
import { CamposGasto, type ProveedorOpcion } from '@/components/facturacion/CamposGasto';
import { FormularioModal } from '@/components/FormularioModal';
import { MenuAcciones } from '@/components/MenuAcciones';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CabeceraPagina, Campo, ChipEstado, claseInput, MigasPan, Tarjeta, Vacio } from '@/components/ui';
import { ESTADO_GASTO, estadoGasto } from '@/lib/finanzas';
import { fecha, fechaYHora, hoyMadrid, importe } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import type { FacturaRecibida, MovimientoBanco } from '@/types/facturacion';

export const dynamic = 'force-dynamic';

/** Ficha de una factura de proveedor: datos, archivo y pago. */
export default async function FichaGastoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  if (!tieneRol(perfil, 'admin', 'administracion')) {
    return (
      <>
        <CabeceraPagina sobretitulo="Facturación" titulo="Gasto" />
        <Vacio>Solo Administración puede ver las facturas de proveedores.</Vacio>
      </>
    );
  }
  const hoy = hoyMadrid();

  // La factura trae su proveedor y su movimiento del banco en la misma consulta,
  // y la lista de proveedores se pide a la vez
  const [{ data }, proveedoresRes] = await Promise.all([
    supabase.from('facturas_recibidas')
      .select('*, proveedor_ficha:proveedor_id(id, nombre, nif, email), movimiento_ficha:movimiento_banco_id(*)')
      .eq('id', id).maybeSingle(),
    supabase.from('proveedores').select('id, nombre, nif, categoria_gasto').eq('activo', true).order('nombre'),
  ]);
  if (!data) notFound();
  const { proveedor_ficha: proveedorFicha, movimiento_ficha: movimientoFicha, ...fila } = data as unknown as FacturaRecibida & {
    proveedor_ficha: { id: string; nombre: string; nif: string | null; email: string | null } | null;
    movimiento_ficha: MovimientoBanco | null;
  };
  const g = fila as FacturaRecibida;
  const proveedor = proveedorFicha ?? null;
  const movimiento = g.movimiento_banco_id ? movimientoFicha ?? null : null;
  const situacion = estadoGasto(g, hoy);
  const pagada = g.estado === 'pagada';

  const principal = g.estado === 'pendiente_revision' ? (
    <BotonAccion variante="principal" texto="Marcar como revisada" textoPendiente="Guardando…" accion={marcarGastoRevisado.bind(null, g.id)} />
  ) : !pagada ? (
    <FormularioModal titulo={`Pagar ${g.numero_proveedor}`} etiquetaAbrir="Marcar como pagada" etiquetaGuardar="Marcar como pagada" accion={marcarGastoPagado}>
      <input type="hidden" name="id" value={g.id} />
      <p className="font-body-sm text-[13px] text-on-surface-variant">
        Si el pago ya está en el extracto del banco, mejor concílialo desde Banco: así queda enlazado con el movimiento.
      </p>
      <Campo etiqueta="Fecha del pago *" nombre="fecha_pago">
        <input id="fecha_pago" name="fecha_pago" type="date" required max={hoy} defaultValue={hoy} className={`${claseInput} max-w-xs`} />
      </Campo>
    </FormularioModal>
  ) : null;

  return (
    <>
      <MigasPan items={[{ texto: 'Facturación', href: '/facturacion' }, { texto: 'Gastos', href: '/facturacion/gastos' }, { texto: g.numero_proveedor }]} />
      <CabeceraPagina sobretitulo={`Factura de proveedor · ${proveedor?.nombre ?? ''}`} titulo={g.numero_proveedor}>
        <div className="flex flex-wrap items-start gap-space-sm">
          <ChipEstado estado={ESTADO_GASTO[situacion]} />
          {principal}
        </div>
      </CabeceraPagina>

      <div className="mb-space-lg flex justify-end">
        <MenuAcciones>
          {!pagada && (
            <FormularioModal titulo={`Editar ${g.numero_proveedor}`} etiquetaAbrir="Editar datos" etiquetaGuardar="Guardar" accion={guardarGasto} variante="secundario">
              <CamposGasto proveedores={(proveedoresRes.data ?? []) as ProveedorOpcion[]} gasto={g} />
            </FormularioModal>
          )}
          {pagada && !g.movimiento_banco_id && (
            <BotonAccion texto="Deshacer el pago" accion={deshacerPagoGasto.bind(null, g.id)}
              confirmar="La factura volverá a estar pendiente de pago." textoConfirmar="Deshacer el pago" />
          )}
          {pagada && g.movimiento_banco_id && (
            <Link href="/facturacion/banco?estado=conciliado" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
              Deshacer desde Banco
            </Link>
          )}
        </MenuAcciones>
      </div>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        <Tarjeta className="xl:col-span-2">
          <dl className="grid grid-cols-1 gap-x-space-lg gap-y-space-sm font-body-sm text-[13px] sm:grid-cols-2">
            <Dato titulo="Proveedor">
              <Link href="/facturacion/proveedores" className="font-semibold text-secondary hover:underline">{proveedor?.nombre}</Link>
              {proveedor?.nif && <span className="text-on-surface-variant"> · {proveedor.nif}</span>}
            </Dato>
            <Dato titulo="Categoría">{g.categoria_gasto ?? '—'}</Dato>
            <Dato titulo="Fecha de la factura">{fecha(g.fecha_expedicion)}</Dato>
            <Dato titulo="Vence">
              {fecha(g.fecha_vencimiento)}
              {situacion === 'vencido' && <strong className="text-error"> · ! vencida</strong>}
            </Dato>
            <Dato titulo="Concepto">{g.concepto ?? '—'}</Dato>
            <Dato titulo="Registrada">{fechaYHora(g.fecha_creacion)}{g.origen === 'ocr' ? ' · leída con IA' : ''}</Dato>
          </dl>
          <dl className="mt-space-md ml-auto max-w-xs space-y-1 border-t border-surface-container-high pt-space-sm font-body-sm text-[13px]">
            <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Base imponible</dt><dd className="tabular-nums">{importe(g.base_imponible)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">IVA</dt><dd className="tabular-nums">{importe(g.cuota_iva)}</dd></div>
            {Number(g.retencion) > 0 && (
              <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Retención</dt><dd className="tabular-nums">−{importe(g.retencion)}</dd></div>
            )}
            <div className="flex justify-between gap-2 border-t border-surface-container-high pt-1 font-title-md text-[16px] font-bold text-primary"><dt>Total</dt><dd className="tabular-nums">{importe(g.total)}</dd></div>
          </dl>
        </Tarjeta>

        <aside className="space-y-space-lg">
          <Tarjeta>
            <p className="font-label-md text-[13px] font-bold text-primary">Pago</p>
            {pagada ? (
              <p className="mt-space-sm font-body-sm text-[13px] text-on-surface">
                ✓ Pagada el {fecha(g.fecha_pago)}
                {movimiento
                  ? <span className="block text-on-surface-variant">Con el movimiento del banco «{movimiento.concepto}» ({importe(movimiento.importe)}).</span>
                  : <span className="block text-on-surface-variant">Marcada a mano.</span>}
              </p>
            ) : (
              <p className="mt-space-sm font-body-sm text-[13px] text-on-surface-variant">
                {g.estado === 'pendiente_revision'
                  ? 'Primero revisa que los datos coinciden con el PDF.'
                  : 'Pendiente. Cuando salga en el extracto, concílialo desde Banco o márcala como pagada.'}
              </p>
            )}
          </Tarjeta>
          <Tarjeta>
            <p className="font-label-md text-[13px] font-bold text-primary">Archivo</p>
            {g.archivo_path ? (
              <a href={`/api/gastos/${g.id}/archivo`} target="_blank" rel="noopener" className="mt-space-sm inline-flex min-h-11 items-center font-bold text-secondary underline">
                Abrir el PDF o la foto ↗
              </a>
            ) : (
              <p className="mt-space-sm font-body-sm text-[13px] text-on-surface-variant">Sin archivo. Puedes añadirlo en «Editar datos».</p>
            )}
          </Tarjeta>
        </aside>
      </div>
    </>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-on-surface-variant">{titulo}:</dt>
      <dd className="text-on-surface">{children}</dd>
    </div>
  );
}
