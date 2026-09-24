'use client';

import Link from 'next/link';
import type { DragEvent } from 'react';

import { TONO_PRIORIDAD } from '@/components/ui';
import { euros, iniciales, tiempoRelativo } from '@/lib/formato';
import {
  ESTADOS_VALIDOS, ETIQUETAS_ESTADO, ETIQUETAS_ESTADO_CORTAS,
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

/**
 * Tarjeta de oportunidad.
 *
 * Altura FIJA (`h-[19rem]`) y estructura en filas para que todas las tarjetas
 * midan exactamente lo mismo, independientemente de lo largo que sea el
 * título o de si hay responsable. El bloque de cifras se empuja abajo con
 * `mt-auto`, así los importes quedan alineados entre columnas.
 */
export function LeadCard({
  oportunidad, chip, seArrastra, deshabilitado = false,
  onDragStart, onDragEnd, onCambiarEstado,
}: Props) {
  const contacto = oportunidad.contactos?.nombre ?? oportunidad.nombre;
  const empresa = oportunidad.empresas?.nombre ?? oportunidad.empresa;

  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={[
        'flex h-[19rem] cursor-grab flex-col rounded-xl bg-surface-container-lowest p-space-md',
        'shadow-tier-1 transition-all hover:shadow-tier-2 active:cursor-grabbing',
        seArrastra ? 'rotate-1 opacity-40' : 'opacity-100',
      ].join(' ')}
    >
      {/* Fila 1 · chips — altura fija, sin salto de línea */}
      <div className="flex h-6 shrink-0 items-center justify-between gap-2">
        <span
          title={ETIQUETAS_ESTADO[oportunidad.estado]}
          className={`inline-flex h-6 max-w-[60%] items-center truncate whitespace-nowrap rounded-full px-2.5 font-label-sm text-[11px] font-bold ${chip}`}
        >
          {ETIQUETAS_ESTADO_CORTAS[oportunidad.estado]}
        </span>
        <span
          className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 font-label-sm text-[10px] font-bold uppercase tracking-wide ${TONO_PRIORIDAD[oportunidad.prioridad]}`}
        >
          {oportunidad.prioridad}
        </span>
      </div>

      {/* Fila 2 · título — reserva siempre dos líneas */}
      <Link href={`/oportunidades/${oportunidad.id}`} className="mt-space-sm block shrink-0">
        <h3 className="line-clamp-2 h-[2.75rem] font-title-md text-[15px] font-bold leading-snug text-on-surface hover:text-secondary">
          {oportunidad.titulo ?? empresa}
        </h3>
      </Link>

      {/* Fila 3 · empresa */}
      <p className="mt-1 shrink-0 truncate font-body-sm text-[12px] text-on-surface-variant">
        {empresa}
      </p>

      {/* Fila 4 · contacto */}
      <div className="mt-space-sm flex h-8 shrink-0 items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-container text-[10px] font-bold text-surface">
          {iniciales(contacto)}
        </span>
        <span className="truncate font-body-sm text-[12px] text-on-surface-variant">
          {contacto}
        </span>
      </div>

      {/* Fila 5 · cifras — empujada al fondo para que quede alineada */}
      <div className="mt-auto flex shrink-0 items-end justify-between border-t border-surface-container-high/60 pt-space-sm">
        <div className="min-w-0">
          <p className="font-title-md text-[16px] font-bold leading-tight text-primary">
            {euros(oportunidad.valor_estimado)}
          </p>
          <p className="mt-0.5 font-body-sm text-[11px] text-on-surface-variant">
            {oportunidad.probabilidad}% · {euros(oportunidad.valor_ponderado)}
          </p>
        </div>
        <span className="shrink-0 whitespace-nowrap font-body-sm text-[11px] text-on-surface-variant">
          {tiempoRelativo(oportunidad.fecha_creacion)}
        </span>
      </div>

      {/* Fila 6 · alternativa accesible al arrastrar */}
      <div className="mt-space-sm shrink-0">
        <label htmlFor={`estado-${oportunidad.id}`} className="sr-only">
          Mover {oportunidad.titulo ?? empresa} a otra fase
        </label>
        <select
          id={`estado-${oportunidad.id}`}
          value={oportunidad.estado}
          disabled={deshabilitado}
          onChange={(e) => onCambiarEstado(e.target.value as EstadoOportunidad)}
          className="h-9 w-full cursor-pointer rounded-lg border border-surface-container-highest bg-surface-container-low px-2 font-label-md text-[12px] font-semibold text-primary outline-none transition-all focus:border-brand-teal focus:ring-[3px] focus:ring-brand-teal/15 disabled:opacity-60"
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
