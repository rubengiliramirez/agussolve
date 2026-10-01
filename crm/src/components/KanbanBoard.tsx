'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';

import { actualizarEstadoOportunidad } from '@/app/actions/oportunidades';
import { LeadCard } from '@/components/LeadCard';
import { euros } from '@/lib/formato';
import {
  COLUMNAS_PIPELINE, type EstadoOportunidad, type OportunidadConRelaciones,
} from '@/types/database';

interface Props {
  oportunidadesIniciales: OportunidadConRelaciones[];
}

export function KanbanBoard({ oportunidadesIniciales }: Props) {
  const [oportunidades, setOportunidades] = useState(oportunidadesIniciales);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [columnaActiva, setColumnaActiva] = useState<EstadoOportunidad | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  const [propsPrevias, setPropsPrevias] = useState(oportunidadesIniciales);
  if (propsPrevias !== oportunidadesIniciales) {
    setPropsPrevias(oportunidadesIniciales);
    setOportunidades(oportunidadesIniciales);
  }

  // ------------------------------------------------------------------------
  // Barra de desplazamiento superior
  //
  // La barra nativa del tablero aparece bajo las columnas, que miden 32rem:
  // queda fuera de la pantalla y nadie descubre que hay más fases a la
  // derecha. La solución es un contenedor vacío ARRIBA con la misma anchura
  // de contenido, y sincronizar el desplazamiento en los dos sentidos.
  // ------------------------------------------------------------------------
  const barraRef = useRef<HTMLDivElement>(null);
  const tableroRef = useRef<HTMLDivElement>(null);
  const [anchoContenido, setAnchoContenido] = useState(0);

  useEffect(() => {
    const tablero = tableroRef.current;
    if (!tablero) return;

    // Mismo recorrido en los dos: lo que sobra del tablero, más el ancho
    // visible de la barra. Así el final de la barra es el final del tablero.
    const medir = () => {
      const visibleBarra = barraRef.current?.clientWidth ?? tablero.clientWidth;
      setAnchoContenido(tablero.scrollWidth - tablero.clientWidth + visibleBarra);
    };
    medir();

    // El ancho cambia al redimensionar la ventana o al plegarse la barra
    // lateral, así que hay que volver a medir.
    const observador = new ResizeObserver(medir);
    observador.observe(tablero);
    return () => observador.disconnect();
  }, [oportunidades.length]);

  /**
   * Copia el desplazamiento de un contenedor al otro.
   *
   * Antes iba a trompicones por dos motivos: el tablero tenía
   * `scroll-snap` obligatorio, así que cada vez que la barra lo movía, el
   * navegador lo "imantaba" a la columna más cercana; y un cerrojo con
   * requestAnimationFrame descartaba la mitad de los eventos.
   *
   * Ahora no hay imán y no hay cerrojo: solo se copia si los valores
   * difieren. El eco del otro contenedor llega con el mismo valor y no hace
   * nada, así que no hay bucle y el movimiento sigue al ratón píxel a píxel.
   */
  const espejo = useCallback((origen: HTMLDivElement | null, destino: HTMLDivElement | null) => {
    if (!origen || !destino) return;
    if (Math.abs(destino.scrollLeft - origen.scrollLeft) > 0.5) {
      destino.scrollLeft = origen.scrollLeft;
    }
  }, []);

  const porEstado = useMemo(() => {
    const mapa = new Map<EstadoOportunidad, OportunidadConRelaciones[]>();
    for (const col of COLUMNAS_PIPELINE) mapa.set(col.estado, []);
    for (const o of oportunidades) mapa.get(o.estado)?.push(o);
    return mapa;
  }, [oportunidades]);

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
          className="mb-space-md rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-body-sm font-semibold text-on-error-container"
        >
          {aviso}
        </div>
      )}

      {/* Barra superior: solo controla el desplazamiento, no contiene nada */}
      <div
        ref={barraRef}
        onScroll={() => espejo(barraRef.current, tableroRef.current)}
        aria-hidden
        className="barra-kanban mb-space-sm overflow-x-auto overflow-y-hidden overscroll-x-contain"
      >
        <div style={{ width: anchoContenido, height: 1 }} />
      </div>

      {/* Tablero: su propia barra va oculta, la de arriba hace de mando */}
      <div
        ref={tableroRef}
        onScroll={() => espejo(tableroRef.current, barraRef.current)}
        className="sin-barra -mx-1 flex gap-space-md overflow-x-auto overscroll-x-contain px-1 pb-space-sm"
      >
        {COLUMNAS_PIPELINE.map((columna) => {
          const items = porEstado.get(columna.estado) ?? [];
          const total = items.reduce((s, o) => s + Number(o.valor_estimado ?? 0), 0);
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
                'flex w-[23rem] shrink-0 flex-col rounded-xl p-space-sm',
                'min-h-[28rem] shadow-tier-1 transition-colors',
                esDestino
                  ? 'bg-secondary-container/40 ring-2 ring-secondary'
                  : 'bg-surface-container-low/70',
              ].join(' ')}
            >
              <div className="mb-space-sm flex items-center justify-between gap-2 px-space-sm pt-space-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${columna.punto}`} />
                  <h2 className="truncate font-title-md text-[15px] font-bold text-primary">
                    {columna.titulo}
                  </h2>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-container-highest px-2.5 py-1 font-label-sm text-[11px] font-bold text-on-surface-variant">
                  {items.length}
                </span>
              </div>

              <p className="mb-space-sm px-space-sm font-body-sm text-[12px] text-on-surface-variant">
                {euros(total)}
              </p>

              <div className="flex flex-col gap-space-sm">
                {items.map((oportunidad) => (
                  <LeadCard
                    key={oportunidad.id}
                    oportunidad={oportunidad}
                    chip={columna.chip}
                    seArrastra={arrastrando === oportunidad.id}
                    deshabilitado={pendiente}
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
                  <p className="rounded-lg border-2 border-dashed border-outline-variant/50 py-10 text-center font-body-sm text-[12px] text-on-surface-variant/70">
                    Arrastra una oportunidad aquí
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
