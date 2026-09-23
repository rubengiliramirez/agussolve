'use client';

import Link from 'next/link';
import { useTransition } from 'react';

import { cambiarEstadoTarea, eliminarTarea } from '@/app/actions/crm';
import { Chip, Tarjeta, TONO_PRIORIDAD, Vacio } from '@/components/ui';
import { estaVencida, fechaHora, tiempoRelativo } from '@/lib/formato';
import { ETIQUETAS_TAREA, type TareaConRelaciones } from '@/types/database';

export function ListaTareas({ tareas }: { tareas: TareaConRelaciones[] }) {
  const [pendiente, startTransition] = useTransition();

  if (tareas.length === 0) return <Vacio>No hay tareas en esta vista.</Vacio>;

  return (
    <ul className="space-y-space-sm">
      {tareas.map((tarea) => {
        const vencida = estaVencida(tarea.fecha_vencimiento, tarea.estado);
        const completada = tarea.estado === 'completada';

        return (
          <li key={tarea.id}>
            <Tarjeta className={completada ? 'opacity-60' : ''}>
              <div className="flex items-start gap-space-sm">
                <input
                  type="checkbox"
                  checked={completada}
                  disabled={pendiente}
                  aria-label={`Marcar "${tarea.titulo}" como ${completada ? 'pendiente' : 'completada'}`}
                  onChange={() =>
                    startTransition(async () => {
                      await cambiarEstadoTarea(tarea.id, completada ? 'pendiente' : 'completada');
                    })
                  }
                  className="mt-1 h-5 w-5 shrink-0 cursor-pointer rounded accent-brand-emerald"
                />

                <div className="min-w-0 flex-1">
                  <p className={`font-title-md text-title-md font-bold text-on-surface ${completada ? 'line-through' : ''}`}>
                    {tarea.titulo}
                  </p>

                  {tarea.descripcion && (
                    <p className="mt-0.5 font-body-sm text-[13px] text-on-surface-variant">
                      {tarea.descripcion}
                    </p>
                  )}

                  <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
                    <span className={vencida ? 'font-bold text-error' : ''}>
                      {fechaHora(tarea.fecha_vencimiento)} ({tiempoRelativo(tarea.fecha_vencimiento)})
                    </span>
                    {tarea.perfiles && ` · ${tarea.perfiles.nombre_completo}`}
                  </p>

                  {tarea.oportunidades && (
                    <Link
                      href={`/oportunidades/${tarea.oportunidades.id}`}
                      className="mt-1 inline-block font-label-md text-[12px] text-secondary hover:underline"
                    >
                      {tarea.oportunidades.titulo ?? tarea.oportunidades.empresa}
                    </Link>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Chip tono={TONO_PRIORIDAD[tarea.prioridad]}>{tarea.prioridad}</Chip>
                  <Chip tono="bg-surface-container text-on-surface-variant">
                    {ETIQUETAS_TAREA[tarea.tipo]}
                  </Chip>
                  <button
                    type="button"
                    disabled={pendiente}
                    onClick={() =>
                      startTransition(async () => {
                        await eliminarTarea(tarea.id);
                      })
                    }
                    className="rounded px-1.5 py-0.5 font-label-sm text-[10px] font-bold text-error transition-colors hover:bg-error-container disabled:opacity-50"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </Tarjeta>
          </li>
        );
      })}
    </ul>
  );
}
