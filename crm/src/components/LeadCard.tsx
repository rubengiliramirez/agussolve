'use client';

import Link from 'next/link';
import type { DragEvent } from 'react';

import { euros, iniciales, tiempoRelativo } from '@/lib/formato';
import { TONO_PRIORIDAD } from '@/components/ui';
import {
  ESTADOS_VALIDOS, ETIQUETAS_ESTADO,
  type EstadoOportunidad, type OportunidadConRelaciones,
} from '@/types/database';

interface Props {
  oportunidad: OportunidadConRelaciones;
  chip: string;
  seArrastra: boolean;
  deshabilitado?: boolean;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onCambiarEstado: (estado: EstadoOportunidad) => void;
}

export function LeadCard({
  oportunidad, chip, seArrastra, deshabilitado = false,
  onDragStart, onDragEnd, onCambiarEstado,
}: Props) {
  const responsable = oportunidad.perfiles?.nombre_completo;

  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={[
        'group cursor-grab rounded-xl bg-surface-container-lowest p-space-sm shadow-tier-1 transition-all',
        'hover:shadow-tier-2 active:cursor-grabbing',
        seArrastra ? 'rotate-1 opacity-40' : 'opacity-100',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-1">
        <span className={`rounded-full px-2 py-0.5 font-label-sm text-[10px] font-bold ${chip}`}>
          {ETIQUETAS_ESTADO[oportunidad.estado]}
        </span>
        <span className={`rounded px-1.5 py-0.5 font-label-sm text-[10px] font-bold uppercase ${TONO_PRIORIDAD[oportunidad.prioridad]}`}>
          {oportunidad.prioridad}
        </span>
      </div>

      <Link href={`/oportunidades/${oportunidad.id}`} className="mt-space-sm block">
        <h3 className="line-clamp-2 font-title-md text-[14px] font-bold text-on-surface hover:text-secondary">
          {oportunidad.titulo ?? oportunidad.empresa}
        </h3>
        <p className="mt-0.5 truncate font-body-sm text-[12px] text-on-surface-variant">
          {oportunidad.empresas?.nombre ?? oportunidad.empresa}
        </p>
      </Link>

      <div className="mt-space-sm flex items-center gap-space-xs">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-[10px] font-bold text-surface">
          {iniciales(oportunidad.contactos?.nombre ?? oportunidad.nombre)}
        </span>
        <span className="truncate font-body-sm text-[11px] text-on-surface-variant">
          {oportunidad.contactos?.nombre ?? oportunidad.nombre}
        </span>
      </div>

      <div className="mt-space-sm flex items-end justify-between border-t border-surface-container-high/60 pt-space-xs">
        <div>
          <p className="font-title-md text-[14px] font-bold text-primary">
            {euros(oportunidad.valor_estimado)}
          </p>
          <p className="font-body-sm text-[10px] text-on-surface-variant">
            {oportunidad.probabilidad}% · {euros(oportunidad.valor_ponderado)}
          </p>
        </div>
        <span className="font-body-sm text-[10px] text-on-surface-variant">
          {tiempoRelativo(oportunidad.fecha_creacion)}
        </span>
      </div>

      {responsable && (
        <p className="mt-1 truncate font-body-sm text-[10px] text-on-surface-variant">
          Responsable: {responsable}
        </p>
      )}

      {/* Alternativa accesible al arrastrar: el drag&drop no va con teclado. */}
      <div className="mt-space-sm">
        <label htmlFor={`estado-${oportunidad.id}`} className="sr-only">
          Mover {oportunidad.titulo ?? oportunidad.empresa} a otra fase
        </label>
        <select
          id={`estado-${oportunidad.id}`}
          value={oportunidad.estado}
          disabled={deshabilitado}
          onChange={(e) => onCambiarEstado(e.target.value as EstadoOportunidad)}
          className="w-full cursor-pointer rounded-lg border border-surface-container-highest bg-surface-container-low px-2 py-1 font-label-md text-[11px] font-semibold text-primary outline-none transition-all focus:border-brand-teal focus:ring-[3px] focus:ring-brand-teal/15 disabled:opacity-60"
        >
          {ESTADOS_VALIDOS.map((estado) => (
            <option key={estado} value={estado}>
              {ETIQUETAS_ESTADO[estado]}
            </option>
          ))}
        </select>
      </div>
    </article>
  );
}
