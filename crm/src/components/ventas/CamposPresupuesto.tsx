'use client';

import { useState } from 'react';

import { Buscador } from '@/components/ventas/Buscador';
import { Campo, claseInput } from '@/components/ui';
import type { Presupuesto } from '@/types/ventas';

export interface EmpresaOpcion { id: string; nombre: string; cif: string | null; dias_pago?: number | null }
export interface ContactoOpcion { id: string; nombre: string; apellidos: string | null; empresa_id: string | null }
export interface OportunidadOpcion { id: string; titulo: string | null; empresa: string; empresa_id: string | null }

/** Fecha de hoy + n días, en el formato de <input type="date">. */
function dentroDe(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Campos del presupuesto (alta y edición en borrador).
 * Al elegir el cliente, los contactos y oportunidades se filtran a los suyos.
 * Valores por defecto (ficha 12): validez 30 días y los días de pago del cliente.
 */
export function CamposPresupuesto({
  empresas, contactos, oportunidades, presupuesto, inicial,
}: {
  empresas: EmpresaOpcion[];
  contactos: ContactoOpcion[];
  oportunidades: OportunidadOpcion[];
  presupuesto?: Presupuesto;
  inicial?: { empresa_id?: string | null; oportunidad_id?: string | null; contacto_id?: string | null };
}) {
  const [empresa, setEmpresa] = useState<string | null>(presupuesto?.empresa_id ?? inicial?.empresa_id ?? null);
  const suyos = contactos.filter((c) => c.empresa_id === empresa);
  const susOportunidades = oportunidades.filter((o) => o.empresa_id === empresa);
  const diasCliente = empresas.find((e) => e.id === empresa)?.dias_pago;

  return (
    <>
      {presupuesto && <input type="hidden" name="id" value={presupuesto.id} />}

      <fieldset className="space-y-space-md">
        <legend className="mb-space-sm font-label-md text-[13px] font-bold text-on-surface-variant">Para quién</legend>
        {presupuesto ? (
          <p className="font-body-md text-[14px] text-on-surface">
            {empresas.find((e) => e.id === presupuesto.empresa_id)?.nombre ?? 'Cliente'}
            <span className="block font-body-sm text-[12px] text-on-surface-variant">
              El cliente no se cambia: si te has equivocado, cancela este y haz otro.
            </span>
          </p>
        ) : (
          <Buscador
            nombre="empresa_id"
            etiqueta="Cliente"
            requerido
            opciones={empresas.map((e) => ({ id: e.id, texto: e.nombre, detalle: e.cif }))}
            valorInicial={empresa}
            placeholder="Busca por nombre o CIF…"
            onElegir={(o) => setEmpresa(o?.id ?? null)}
          />
        )}

        <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
          <Campo etiqueta="Persona de contacto" nombre="contacto_id">
            <select
              id="contacto_id"
              name="contacto_id"
              key={`c-${empresa}`}
              defaultValue={presupuesto?.contacto_id ?? inicial?.contacto_id ?? suyos[0]?.id ?? ''}
              disabled={!empresa}
              className={claseInput}
            >
              <option value="">{empresa ? 'Sin contacto' : 'Elige antes el cliente'}</option>
              {suyos.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre} {c.apellidos ?? ''}</option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Oportunidad" nombre="oportunidad_id">
            <select
              id="oportunidad_id"
              name="oportunidad_id"
              key={`o-${empresa}`}
              defaultValue={presupuesto?.oportunidad_id ?? inicial?.oportunidad_id ?? ''}
              disabled={!empresa}
              className={claseInput}
            >
              <option value="">Sin oportunidad</option>
              {susOportunidades.map((o) => (
                <option key={o.id} value={o.id}>{o.titulo ?? o.empresa}</option>
              ))}
            </select>
          </Campo>
        </div>
      </fieldset>

      <fieldset className="space-y-space-md">
        <legend className="mb-space-sm font-label-md text-[13px] font-bold text-on-surface-variant">Condiciones</legend>
        <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
          <Campo etiqueta="Válido hasta *" nombre="valido_hasta">
            <input
              id="valido_hasta" name="valido_hasta" type="date" required
              defaultValue={presupuesto?.valido_hasta ?? dentroDe(30)}
              className={claseInput}
            />
          </Campo>
          <Campo etiqueta="Días para pagar" nombre="dias_pago">
            <input
              id="dias_pago" name="dias_pago" type="number" min="0" max="365"
              key={`d-${empresa}`}
              defaultValue={presupuesto?.dias_pago ?? diasCliente ?? ''}
              placeholder="Los del cliente"
              className={claseInput}
            />
          </Campo>
          <Campo etiqueta="Entrega prevista" nombre="fecha_entrega_prevista">
            <input
              id="fecha_entrega_prevista" name="fecha_entrega_prevista" type="date"
              defaultValue={presupuesto?.fecha_entrega_prevista ?? ''}
              className={claseInput}
            />
          </Campo>
        </div>
        <Campo etiqueta="Términos y condiciones" nombre="condiciones">
          <textarea
            id="condiciones" name="condiciones" rows={3} maxLength={4000}
            defaultValue={presupuesto?.condiciones ?? ''}
            placeholder="Forma de pago, plazos, qué incluye y qué no…"
            className={`${claseInput} resize-none`}
          />
          <span className="block font-body-sm text-[12px] text-on-surface-variant">El cliente las verá en el presupuesto.</span>
        </Campo>
        {presupuesto && (
          <Campo etiqueta="Notas internas" nombre="notas_internas">
            <textarea
              id="notas_internas" name="notas_internas" rows={2} maxLength={4000}
              defaultValue={presupuesto.notas_internas ?? ''}
              className={`${claseInput} resize-none`}
            />
            <span className="block font-body-sm text-[12px] text-on-surface-variant">Solo las ve el equipo.</span>
          </Campo>
        )}
      </fieldset>
    </>
  );
}
