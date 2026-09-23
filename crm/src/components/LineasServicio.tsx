'use client';

import { useTransition } from 'react';

import { quitarServicio } from '@/app/actions/oportunidades';
import { Tarjeta, Vacio } from '@/components/ui';
import { euros } from '@/lib/formato';

interface Linea {
  servicio_id: string;
  cantidad: number;
  precio_unitario: number;
  servicios: { id: string; nombre: string; precio_base: number } | null;
}

export function LineasServicio({
  oportunidadId, lineas,
}: {
  oportunidadId: string;
  lineas: Linea[];
}) {
  const [pendiente, startTransition] = useTransition();

  if (lineas.length === 0) {
    return <Vacio>Sin servicios asociados. El valor del negocio será 0 €.</Vacio>;
  }

  const total = lineas.reduce((s, l) => s + l.cantidad * Number(l.precio_unitario), 0);

  return (
    <Tarjeta>
      <table className="w-full">
        <thead>
          <tr className="border-b border-surface-container-high text-left">
            <th className="pb-space-sm font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Servicio</th>
            <th className="pb-space-sm text-center font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Uds.</th>
            <th className="pb-space-sm text-right font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Precio</th>
            <th className="pb-space-sm text-right font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Subtotal</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lineas.map((linea) => (
            <tr key={linea.servicio_id} className="border-b border-surface-container-high/40 last:border-0">
              <td className="py-space-sm font-body-md text-[14px] font-semibold text-on-surface">
                {linea.servicios?.nombre ?? 'Servicio eliminado'}
              </td>
              <td className="py-space-sm text-center font-body-sm text-[13px] text-on-surface-variant">
                {linea.cantidad}
              </td>
              <td className="py-space-sm text-right font-body-sm text-[13px] text-on-surface-variant">
                {euros(linea.precio_unitario)}
              </td>
              <td className="py-space-sm text-right font-title-md text-[14px] font-bold text-primary">
                {euros(linea.cantidad * Number(linea.precio_unitario))}
              </td>
              <td className="py-space-sm pl-space-sm text-right">
                <button
                  type="button"
                  disabled={pendiente}
                  onClick={() =>
                    startTransition(async () => {
                      await quitarServicio(oportunidadId, linea.servicio_id);
                    })
                  }
                  className="rounded px-2 py-1 font-label-sm text-[11px] font-bold text-error transition-colors hover:bg-error-container disabled:opacity-50"
                >
                  Quitar
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="pt-space-md text-right font-label-md text-[13px] font-bold text-on-surface-variant">
              Total
            </td>
            <td className="pt-space-md text-right font-headline-sm text-headline-sm font-bold text-primary">
              {euros(total)}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </Tarjeta>
  );
}
