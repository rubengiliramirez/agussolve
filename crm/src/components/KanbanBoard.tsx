'use client';

import { useCallback, useMemo, useState, useTransition } from 'react';

import { actualizarEstadoOportunidad } from '@/app/actions';
import { LeadCard } from '@/components/LeadCard';
import { COLUMNAS, type EstadoOportunidad, type Oportunidad } from '@/types/database';

interface Props {
  oportunidadesIniciales: Oportunidad[];
}

export function KanbanBoard({ oportunidadesIniciales }: Props) {
  // Copia local para poder aplicar actualizaciones optimistas.
  const [oportunidades, setOportunidades] = useState(oportunidadesIniciales);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [columnaActiva, setColumnaActiva] = useState<EstadoOportunidad | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Cuando el Server Component se revalida y llega una lista nueva,
  // sincronizamos el estado local (patrón oficial de React para ajustar
  // estado derivado de props, sin useEffect).
  const [propsPrevias, setPropsPrevias] = useState(oportunidadesIniciales);
  if (propsPrevias !== oportunidadesIniciales) {
    setPropsPrevias(oportunidadesIniciales);
    setOportunidades(oportunidadesIniciales);
  }

  const porEstado = useMemo(() => {
    const mapa = new Map<EstadoOportunidad, Oportunidad[]>();
    for (const col of COLUMNAS) mapa.set(col.estado, []);
    for (const o of oportunidades) mapa.get(o.estado)?.push(o);
    return mapa;
  }, [oportunidades]);

  /**
   * Cambio de fase con actualización optimista:
   * 1. Pintamos el cambio al instante.
   * 2. Lanzamos la Server Action.
   * 3. Si falla, revertimos y avisamos.
   */
  const mover = useCallback(
    (id: string, nuevoEstado: EstadoOportunidad) => {
      const anterior = oportunidades.find((o) => o.id === id);
      if (!anterior || anterior.estado === nuevoEstado) return;

      setAviso(null);
      setOportunidades((prev) =>
        prev.map((o) => (o.id === id ? { ...o, estado: nuevoEstado } : o)),
      );

      startTransition(async () => {
        const resultado = await actualizarEstadoOportunidad(id, nuevoEstado);
        if (!resultado.ok) {
          setOportunidades((prev) =>
            prev.map((o) => (o.id === id ? { ...o, estado: anterior.estado } : o)),
          );
          setAviso(resultado.error ?? 'No se pudo guardar el cambio.');
        }
      });
    },
    [oportunidades],
  );

  return (
    <>
      {aviso && (
        <div
          role="alert"
          className="mb-space-md flex items-center gap-2 rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-body-sm font-semibold text-on-error-container"
        >
          {aviso}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-space-lg md:grid-cols-2 xl:grid-cols-4">
        {COLUMNAS.map((columna) => {
          const items = porEstado.get(columna.estado) ?? [];
          const esDestino = columnaActiva === columna.estado;

          return (
            <section
              key={columna.estado}
              aria-label={columna.titulo}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setColumnaActiva(columna.estado);
              }}
              onDragLeave={() => setColumnaActiva((c) => (c === columna.estado ? null : c))}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain');
                setColumnaActiva(null);
                setArrastrando(null);
                if (id) mover(id, columna.estado);
              }}
              className={[
                'flex min-h-[640px] flex-col rounded-xl p-space-sm shadow-tier-1 transition-colors',
                esDestino
                  ? 'bg-secondary-container/40 ring-2 ring-secondary'
                  : 'bg-surface-container-low/70',
              ].join(' ')}
            >
              {/* Cabecera de columna */}
              <div className="mb-space-sm flex items-center justify-between p-space-sm">
                <div className="flex items-center gap-space-xs">
                  <span className={`h-3 w-3 rounded-full ${columna.punto}`} />
                  <h2 className="font-title-md text-title-md font-bold text-primary">
                    {columna.titulo}
                  </h2>
                </div>
                <span className="rounded-md bg-surface-container-highest px-2 py-0.5 font-label-sm text-[11px] font-bold text-on-surface-variant">
                  {items.length} {items.length === 1 ? 'lead' : 'leads'}
                </span>
              </div>

              {/* Tarjetas */}
              <div className="flex flex-col gap-space-sm">
                {items.map((oportunidad) => (
                  <LeadCard
                    key={oportunidad.id}
                    oportunidad={oportunidad}
                    chip={columna.chip}
                    seArrastra={arrastrando === oportunidad.id}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', oportunidad.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setArrastrando(oportunidad.id);
                    }}
                    onDragEnd={() => {
                      setArrastrando(null);
                      setColumnaActiva(null);
                    }}
                    onCambiarEstado={(estado) => mover(oportunidad.id, estado)}
                  />
                ))}

                {items.length === 0 && (
                  <p className="rounded-lg border-2 border-dashed border-outline-variant/50 py-6 text-center font-body-sm text-[12px] text-on-surface-variant/70">
                    Sin oportunidades en esta fase
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
