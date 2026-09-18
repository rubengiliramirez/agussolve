'use client';

import type { DragEvent } from 'react';

import { ESTADOS_VALIDOS, ETIQUETAS_ESTADO, type EstadoOportunidad, type Oportunidad } from '@/types/database';

interface Props {
  oportunidad: Oportunidad;
  chip: string;
  seArrastra: boolean;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onCambiarEstado: (estado: EstadoOportunidad) => void;
}

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function formatearFecha(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function LeadCard({
  oportunidad,
  chip,
  seArrastra,
  onDragStart,
  onDragEnd,
  onCambiarEstado,
}: Props) {
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={[
        'group cursor-grab rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1 transition-all',
        'hover:shadow-tier-2 active:cursor-grabbing',
        seArrastra ? 'rotate-1 opacity-40' : 'opacity-100',
      ].join(' ')}
    >
      {/* Chip de fase + fecha */}
      <div className="flex items-start justify-between">
        <span
          className={`rounded-full px-2 py-0.5 font-label-sm text-[11px] font-bold tracking-wide ${chip}`}
        >
          {ETIQUETAS_ESTADO[oportunidad.estado]}
        </span>
        <span className="font-body-sm text-[11px] text-on-surface-variant">
          {formatearFecha(oportunidad.fecha_creacion)}
        </span>
      </div>

      {/* Identidad */}
      <div className="mt-space-sm flex items-center gap-space-sm">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-xs font-bold text-surface">
          {iniciales(oportunidad.nombre)}
        </span>
        <div className="flex min-w-0 flex-col">
          <h3 className="truncate font-title-md text-title-md font-bold text-on-surface">
            {oportunidad.nombre}
          </h3>
          <span className="truncate font-body-sm text-[12px] text-on-surface-variant">
            {oportunidad.empresa}
          </span>
        </div>
      </div>

      {/* Mensaje del lead */}
      {oportunidad.mensaje && (
        <p className="mt-space-sm line-clamp-2 rounded-lg bg-surface-container-low px-2 py-1.5 font-body-sm text-[12px] font-medium text-on-surface-variant">
          {oportunidad.mensaje}
        </p>
      )}

      {/* Contacto */}
      <div className="mt-space-sm flex flex-col gap-0.5">
        <a
          href={`mailto:${oportunidad.email}`}
          className="truncate font-body-sm text-[12px] text-secondary hover:underline"
        >
          {oportunidad.email}
        </a>
        {oportunidad.telefono && (
          <a
            href={`tel:${oportunidad.telefono}`}
            className="font-body-sm text-[12px] text-on-surface-variant hover:underline"
          >
            {oportunidad.telefono}
          </a>
        )}
      </div>

      {/* Fallback accesible al drag & drop */}
      <div className="mt-space-md border-t border-surface-container-high/60 pt-space-sm">
        <label
          htmlFor={`estado-${oportunidad.id}`}
          className="font-label-sm text-[10px] uppercase tracking-[0.08em] text-on-surface-variant"
        >
          Mover a fase
        </label>
        <select
          id={`estado-${oportunidad.id}`}
          value={oportunidad.estado}
          onChange={(e) => onCambiarEstado(e.target.value as EstadoOportunidad)}
          className="mt-1 w-full cursor-pointer rounded-lg border border-surface-container-highest bg-surface-container-low px-2 py-1.5 font-label-md text-[13px] font-semibold text-primary outline-none transition-all focus:border-brand-teal focus:ring-[3px] focus:ring-brand-teal/15"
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
