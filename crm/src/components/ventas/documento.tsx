import { FormularioModal } from '@/components/FormularioModal';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CamposLinea, type DocumentoLinea, type ProductoOpcion } from '@/components/ventas/CamposLinea';
import { claseTh, Tarjeta, Vacio } from '@/components/ui';
import { importe } from '@/lib/formato';
import { cantidad, desgloseImpuestos, porcentaje } from '@/lib/ventas';
import type { Resultado } from '@/lib/sesion';
import type { LineaDocumento, TipoImpuesto } from '@/types/ventas';

/** Lo necesario para editar las líneas de un documento en borrador. */
export interface EdicionLineas {
  documento: DocumentoLinea;
  guardar: (formData: FormData) => Promise<Resultado>;
  quitar: (lineaId: string, documentoId: string) => Promise<Resultado>;
  productos: ProductoOpcion[];
  impuestos: TipoImpuesto[];
  permitirNegativos?: boolean;
}

/**
 * Piezas comunes de los documentos de venta (presupuesto y pedido; en la
 * fase 4, también la factura): barra de estados, tabla de líneas y totales.
 */

/** Barra de pasos como la de Odoo: dónde está el documento en su proceso. */
export function BarraEstados({ pasos, actual }: { pasos: string[]; actual: number }) {
  return (
    <ol aria-label="Estado del documento" className="flex flex-wrap overflow-hidden rounded-lg bg-surface-container font-label-md text-[13px] font-bold">
      {pasos.map((paso, i) => {
        const hecho = i < actual;
        const esActual = i === actual;
        return (
          <li
            key={paso}
            aria-current={esActual ? 'step' : undefined}
            className={[
              'flex min-h-11 items-center gap-1.5 px-space-md',
              esActual ? 'bg-primary-container text-on-primary' : hecho ? 'text-on-surface' : 'text-on-surface-variant',
            ].join(' ')}
          >
            <span aria-hidden>{hecho ? '✓' : esActual ? '●' : '○'}</span>
            {paso}
          </li>
        );
      })}
    </ol>
  );
}

/** Tabla de líneas con secciones y notas, y el IVA desglosado al pie. */
export function TablaLineas({ lineas, edicion }: { lineas: LineaDocumento[]; edicion?: EdicionLineas }) {
  const editable = Boolean(edicion);
  if (lineas.length === 0) {
    return (
      <Vacio>
        {editable
          ? 'Aún no hay líneas. Añade productos o servicios del catálogo, o una sección para agruparlos.'
          : 'Sin líneas.'}
      </Vacio>
    );
  }

  const desglose = desgloseImpuestos(lineas);
  const base = desglose.reduce((s, d) => s + d.base, 0);
  const cuota = desglose.reduce((s, d) => s + d.cuota, 0);

  return (
    <Tarjeta className="overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <caption className="sr-only">Líneas del documento</caption>
        <thead>
          <tr className="border-b border-surface-container-high text-left">
            <th scope="col" className={claseTh}>Descripción</th>
            <th scope="col" className={`${claseTh} text-right`}>Cantidad</th>
            <th scope="col" className={`${claseTh} text-right`}>Precio</th>
            <th scope="col" className={`${claseTh} text-right`}>Dto.</th>
            <th scope="col" className={`${claseTh} text-right`}>IVA</th>
            <th scope="col" className={`${claseTh} text-right`}>Importe</th>
            {editable && <th scope="col" className={claseTh}><span className="sr-only">Acciones</span></th>}
          </tr>
        </thead>
        <tbody>
          {lineas.map((l) => (
            <tr key={l.id} className="border-b border-surface-container-high/40 align-top last:border-0">
              {l.tipo_linea === 'producto' ? (
                <>
                  <td className="whitespace-pre-wrap py-space-sm pr-space-md font-body-md text-[14px] text-on-surface">{l.descripcion}</td>
                  <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums text-on-surface-variant">{cantidad(l.cantidad)}</td>
                  <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums text-on-surface-variant">{importe(l.precio_unitario)}</td>
                  <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums text-on-surface-variant">{Number(l.descuento_pct) ? porcentaje(l.descuento_pct) : '—'}</td>
                  <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums text-on-surface-variant">{porcentaje(l.porcentaje_impuesto)}</td>
                  <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(l.base)}</td>
                </>
              ) : (
                <td
                  colSpan={6}
                  className={l.tipo_linea === 'seccion'
                    ? 'pb-1 pt-space-md font-title-md text-[14px] font-bold text-primary'
                    : 'whitespace-pre-wrap py-space-sm font-body-sm text-[13px] italic text-on-surface-variant'}
                >
                  {l.descripcion}
                </td>
              )}
              {edicion && (
                <td className="py-space-sm pl-space-sm text-right">
                  <div className="flex justify-end gap-1">
                    <FormularioModal
                      titulo="Editar línea"
                      etiquetaAbrir="Editar"
                      etiquetaGuardar="Guardar línea"
                      accion={edicion.guardar}
                      variante="secundario"
                    >
                      <CamposLinea documento={edicion.documento} productos={edicion.productos} impuestos={edicion.impuestos}
                        linea={l} permitirNegativos={edicion.permitirNegativos} />
                    </FormularioModal>
                    <BotonAccion
                      accion={edicion.quitar.bind(null, l.id, edicion.documento.id)}
                      texto="Quitar"
                      textoPendiente="Quitando…"
                      variante="texto"
                      confirmar={`¿Quitar la línea «${l.descripcion.slice(0, 60)}»?`}
                      textoConfirmar="Quitar línea"
                      peligroso
                    />
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto mt-space-md w-full max-w-xs space-y-1 border-t border-surface-container-high pt-space-sm font-body-sm text-[13px]">
        <div className="flex justify-between gap-space-md">
          <dt className="text-on-surface-variant">Base imponible</dt>
          <dd className="tabular-nums text-on-surface">{importe(base)}</dd>
        </div>
        {desglose.map((d) => (
          <div key={d.porcentaje} className="flex justify-between gap-space-md">
            <dt className="text-on-surface-variant">IVA {porcentaje(d.porcentaje)} sobre {importe(d.base)}</dt>
            <dd className="tabular-nums text-on-surface">{importe(d.cuota)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-space-md border-t border-surface-container-high pt-1">
          <dt className="font-bold text-primary">Total</dt>
          <dd className="font-headline-sm text-[18px] font-bold tabular-nums text-primary">{importe(base + cuota)}</dd>
        </div>
      </dl>
    </Tarjeta>
  );
}
