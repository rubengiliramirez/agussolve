import Link from 'next/link';
import { notFound } from 'next/navigation';

import { cambiarEstadoSuscripcion, facturarSuscripciones, guardarConsumo, guardarSuscripcion, quitarConsumo } from '@/app/actions/finanzas';
import { CamposSuscripcion, type ProductoSuscripcion } from '@/components/facturacion/CamposSuscripcion';
import { FormularioModal } from '@/components/FormularioModal';
import { MenuAcciones } from '@/components/MenuAcciones';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import {
  CabeceraPagina, Campo, ChipEstado, claseInput, claseTh, MigasPan, Tarjeta, TituloSeccion, Vacio,
} from '@/components/ui';
import { cuotaMensual, ESTADO_SUSCRIPCION } from '@/lib/finanzas';
import { fecha, hoyMadrid, importe } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { cantidad as fmtCantidad } from '@/lib/ventas';
import { ESTADO_COBRO, type Consumo, type FacturaVista, type Suscripcion } from '@/types/facturacion';
import { ETIQUETAS_PERIODICIDAD, type TipoImpuesto } from '@/types/ventas';

export const dynamic = 'force-dynamic';

/** Ficha de una suscripción: condiciones, consumos del periodo y sus facturas. */
export default async function FichaSuscripcionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  const hoy = hoyMadrid();

  // La suscripción trae su empresa y su producto en la misma consulta; lo demás
  // depende solo del id y se pide a la vez
  const [{ data }, consumosRes, facturasRes, productosRes, impuestosRes] = await Promise.all([
    supabase.from('suscripciones')
      .select('*, empresa_ficha:empresa_id(id, nombre, cif), producto_ficha:producto_id(nombre, codigo)')
      .eq('id', id).maybeSingle(),
    supabase.from('consumos').select('*').eq('suscripcion_id', id).order('fecha', { ascending: false }),
    supabase.from('vista_facturas').select('id, codigo, estado, estado_cobro, total, fecha_expedicion, fecha_operacion').eq('suscripcion_id', id).order('fecha_operacion', { ascending: false }),
    puedeEditar ? supabase.from('servicios').select('id, nombre, codigo, precio_base, tipo_impuesto_id, periodicidad').eq('activo', true).order('nombre') : Promise.resolve({ data: [] }),
    puedeEditar ? supabase.from('tipos_impuesto').select('*').eq('activo', true).order('porcentaje', { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  if (!data) notFound();
  const { empresa_ficha: empresaFicha, producto_ficha: productoFicha, ...fila } = data as unknown as Suscripcion & {
    empresa_ficha: { id: string; nombre: string; cif: string | null } | null;
    producto_ficha: { nombre: string; codigo: string | null } | null;
  };
  const s = fila as Suscripcion;
  const empresa = empresaFicha ?? null;
  const producto = productoFicha ?? null;
  const consumos = (consumosRes.data ?? []) as Consumo[];
  const facturas = (facturasRes.data ?? []) as Array<Pick<FacturaVista, 'id' | 'codigo' | 'estado' | 'estado_cobro' | 'total' | 'fecha_expedicion' | 'fecha_operacion'>>;
  const pendientes = consumos.filter((c) => !c.factura_id);
  const cancelada = s.estado === 'cancelada';
  const titulo = empresa?.nombre ?? 'Suscripción';

  return (
    <>
      <MigasPan items={[{ texto: 'Facturación', href: '/facturacion' }, { texto: 'Suscripciones', href: '/facturacion/suscripciones' }, { texto: titulo }]} />
      <CabeceraPagina sobretitulo={`Suscripción ${ETIQUETAS_PERIODICIDAD[s.periodicidad].toLowerCase()}`} titulo={titulo}>
        <div className="flex flex-wrap items-start gap-space-sm">
          <ChipEstado estado={ESTADO_SUSCRIPCION[s.estado]} />
          {puedeEditar && !cancelada && (
            <FormularioModal titulo="Añadir consumo" etiquetaAbrir="Añadir consumo" etiquetaGuardar="Añadir consumo" accion={guardarConsumo}>
              <input type="hidden" name="suscripcion_id" value={s.id} />
              <p className="font-body-sm text-[13px] text-on-surface-variant">Lo que se ha hecho aparte de la cuota (horas extra, una restauración…). Irá en la próxima factura.</p>
              <Campo etiqueta="Concepto *" nombre="concepto">
                <input id="concepto" name="concepto" required minLength={2} maxLength={300} className={claseInput} placeholder="Horas extra de soporte" />
              </Campo>
              <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
                <Campo etiqueta="Fecha *" nombre="fecha">
                  <input id="fecha" name="fecha" type="date" required defaultValue={hoy} className={claseInput} />
                </Campo>
                <Campo etiqueta="Cantidad *" nombre="cantidad">
                  <input id="cantidad" name="cantidad" type="number" inputMode="decimal" min="0.001" step="0.001" required defaultValue={1} className={`${claseInput} text-right tabular-nums`} />
                </Campo>
                <Campo etiqueta="Precio por unidad (€) *" nombre="precio_unitario">
                  <input id="precio_unitario" name="precio_unitario" type="number" inputMode="decimal" min="0" step="0.01" required className={`${claseInput} text-right tabular-nums`} />
                </Campo>
              </div>
            </FormularioModal>
          )}
        </div>
      </CabeceraPagina>

      {puedeEditar && !cancelada && (
        <div className="mb-space-lg flex justify-end">
          <MenuAcciones>
            <FormularioModal titulo="Editar suscripción" etiquetaAbrir="Editar condiciones" etiquetaGuardar="Guardar" accion={guardarSuscripcion} variante="secundario">
              <CamposSuscripcion suscripcion={s} productos={(productosRes.data ?? []) as ProductoSuscripcion[]} impuestos={(impuestosRes.data ?? []) as TipoImpuesto[]} hoy={hoy} />
            </FormularioModal>
            {s.estado === 'activa' ? (
              <BotonAccion texto="Poner en pausa" accion={cambiarEstadoSuscripcion.bind(null, s.id, 'pausada')}
                confirmar="Mientras esté en pausa no se prepararán sus facturas. Puedes reanudarla cuando quieras." textoConfirmar="Poner en pausa" />
            ) : (
              <BotonAccion texto="Reanudar" accion={cambiarEstadoSuscripcion.bind(null, s.id, 'activa')} />
            )}
            <BotonAccion
              texto="Cancelar suscripción" textoPendiente="Cancelando…" peligroso
              accion={cambiarEstadoSuscripcion.bind(null, s.id, 'cancelada')}
              confirmar={`¿Cancelar la suscripción de ${titulo}? No se prepararán más facturas y no se puede reactivar. Las facturas ya hechas no cambian.`}
              textoConfirmar="Cancelar suscripción"
            />
          </MenuAcciones>
        </div>
      )}

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-3">
        <div className="space-y-space-lg xl:col-span-2">
          <Tarjeta>
            <dl className="grid grid-cols-1 gap-x-space-lg gap-y-space-sm font-body-sm text-[13px] sm:grid-cols-2">
              <Dato titulo="Cliente">
                <Link href={`/empresas/${s.empresa_id}`} className="font-semibold text-secondary hover:underline">{titulo}</Link>
                {empresa?.cif && <span className="text-on-surface-variant"> · {empresa.cif}</span>}
              </Dato>
              <Dato titulo="Producto">{producto ? `${producto.codigo ? `${producto.codigo} · ` : ''}${producto.nombre}` : '—'}</Dato>
              <Dato titulo="Texto en la factura">{s.descripcion}</Dato>
              <Dato titulo="Importe">{fmtCantidad(s.cantidad)} × {importe(s.precio)} = <strong>{importe(Number(s.precio) * Number(s.cantidad))}</strong> sin IVA</Dato>
              <Dato titulo="Se factura">{ETIQUETAS_PERIODICIDAD[s.periodicidad]} · {importe(cuotaMensual(s))} al mes</Dato>
              <Dato titulo="Empezó">{fecha(s.fecha_inicio)}</Dato>
              <Dato titulo="Próxima factura">
                {cancelada ? '—' : fecha(s.proxima_facturacion)}
                {s.estado === 'activa' && s.proxima_facturacion <= hoy && <strong className="text-error"> · ! toca facturar</strong>}
                {puedeEditar && s.estado === 'activa' && s.proxima_facturacion <= hoy && (
                  <span className="mt-1 block">
                    <BotonAccion texto="Preparar la factura" textoPendiente="Creando borrador…" accion={facturarSuscripciones} />
                  </span>
                )}
              </Dato>
              <Dato titulo="Termina">{s.fecha_fin ? fecha(s.fecha_fin) : 'Hasta que se cancele'}</Dato>
            </dl>
          </Tarjeta>

          <section>
            <TituloSeccion>Consumos</TituloSeccion>
            {consumos.length === 0 ? (
              <Vacio>Sin consumos aparte de la cuota.</Vacio>
            ) : (
              <Tarjeta className="overflow-x-auto">
                <table className="w-full min-w-[600px]">
                  <caption className="sr-only">Consumos de la suscripción</caption>
                  <thead>
                    <tr className="border-b border-surface-container-high text-left">
                      <th scope="col" className={claseTh}>Fecha</th>
                      <th scope="col" className={claseTh}>Concepto</th>
                      <th scope="col" className={`${claseTh} text-right`}>Importe</th>
                      <th scope="col" className={claseTh}>Factura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consumos.map((c) => (
                      <tr key={c.id} className="border-b border-surface-container-high/40 last:border-0">
                        <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums">{fecha(c.fecha)}</td>
                        <td className="py-space-sm pr-space-md font-body-sm text-[13px]">{c.concepto} <span className="text-on-surface-variant">· {fmtCantidad(c.cantidad)} × {importe(c.precio_unitario)}</span></td>
                        <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-body-sm text-[13px] font-bold tabular-nums">{importe(Number(c.cantidad) * Number(c.precio_unitario))}</td>
                        <td className="py-space-sm font-body-sm text-[13px]">
                          {c.factura_id ? (
                            <Link href={`/facturacion/facturas/${c.factura_id}`} className="font-semibold text-secondary hover:underline">
                              {facturas.find((f) => f.id === c.factura_id)?.codigo ?? 'Borrador'}
                            </Link>
                          ) : puedeEditar ? (
                            <BotonAccion variante="texto" texto="Quitar" textoPendiente="Quitando…" accion={quitarConsumo.bind(null, c.id, s.id)}
                              confirmar={`¿Quitar «${c.concepto}»? No llegará a facturarse.`} textoConfirmar="Quitar consumo" />
                          ) : 'Próxima factura'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Tarjeta>
            )}
          </section>
        </div>

        <aside className="space-y-space-lg">
          <Tarjeta>
            <p className="font-label-md text-[13px] font-bold text-primary">Facturas de esta suscripción</p>
            {facturas.length === 0 ? (
              <p className="mt-space-sm font-body-sm text-[13px] text-on-surface-variant">Todavía ninguna. Se preparan desde Suscripciones → «Facturar periodos pendientes».</p>
            ) : (
              <ul className="mt-space-sm space-y-space-sm">
                {facturas.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 font-body-sm text-[13px]">
                    <span>
                      <Link href={`/facturacion/facturas/${f.id}`} className="font-semibold text-secondary hover:underline">{f.codigo ?? 'Borrador'}</Link>
                      <span className="text-on-surface-variant"> · periodo del {fecha(f.fecha_operacion)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{importe(f.total)}</span>
                      <ChipEstado estado={ESTADO_COBRO[f.estado_cobro]} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          {pendientes.length > 0 && (
            <Tarjeta>
              <p className="font-label-md text-[13px] font-bold text-primary">En la próxima factura</p>
              <p className="mt-space-sm font-body-sm text-[13px] text-on-surface-variant">
                Cuota {importe(Number(s.precio) * Number(s.cantidad))} + {pendientes.length} {pendientes.length === 1 ? 'consumo' : 'consumos'} por{' '}
                {importe(pendientes.reduce((t, c) => t + Number(c.cantidad) * Number(c.precio_unitario), 0))}, sin IVA.
              </p>
            </Tarjeta>
          )}
          {!puedeEditar && <Vacio>Solo lectura: las suscripciones las gestiona Administración.</Vacio>}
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
