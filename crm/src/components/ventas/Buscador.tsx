'use client';

import { useId, useMemo, useRef, useState } from 'react';

import { claseInput } from '@/components/ui';

export interface OpcionBuscador {
  id: string;
  texto: string;
  /** Dato extra para distinguir nombres parecidos (CIF, código…), ficha 11. */
  detalle?: string | null;
}

interface Props {
  /** Nombre del campo oculto que viaja en el formulario (el id elegido). */
  nombre: string;
  etiqueta: string;
  opciones: OpcionBuscador[];
  valorInicial?: string | null;
  requerido?: boolean;
  placeholder?: string;
  ayuda?: string;
  onElegir?: (opcion: OpcionBuscador | null) => void;
}

/**
 * Buscador con sugerencias en lugar de un desplegable (ficha 11).
 *
 * Patrón «combobox» de WAI-ARIA: se escribe, aparecen hasta 8 sugerencias,
 * se elige con el ratón o con ↑ ↓ y Enter, y Escape cierra la lista. El id
 * elegido va en un <input type="hidden"> para que el formulario lo envíe.
 */
export function Buscador({
  nombre, etiqueta, opciones, valorInicial, requerido, placeholder, ayuda, onElegir,
}: Props) {
  const inicial = opciones.find((o) => o.id === valorInicial) ?? null;
  const [elegida, setElegida] = useState<OpcionBuscador | null>(inicial);
  const [texto, setTexto] = useState(inicial?.texto ?? '');
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(0);
  const idInput = useId();
  const idLista = useId();
  const cerrarTras = useRef<ReturnType<typeof setTimeout>>(undefined);

  const sugerencias = useMemo(() => {
    const q = texto.trim().toLowerCase();
    const filtradas = q
      ? opciones.filter((o) => `${o.texto} ${o.detalle ?? ''}`.toLowerCase().includes(q))
      : opciones;
    return filtradas.slice(0, 8);
  }, [texto, opciones]);

  function elegir(opcion: OpcionBuscador | null) {
    setElegida(opcion);
    setTexto(opcion?.texto ?? '');
    setAbierta(false);
    onElegir?.(opcion);
  }

  function alPulsar(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAbierta(true);
      setActiva((a) => Math.min(a + 1, sugerencias.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiva((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && abierta && sugerencias[activa]) {
      e.preventDefault();
      elegir(sugerencias[activa]);
    } else if (e.key === 'Escape') {
      setAbierta(false);
    }
  }

  return (
    <div className="relative space-y-1">
      <label htmlFor={idInput} className="font-label-md text-[13px] font-bold text-primary">
        {etiqueta}{requerido ? ' *' : ''}
      </label>
      <input type="hidden" name={nombre} value={elegida?.id ?? ''} />
      <input
        id={idInput}
        type="text"
        role="combobox"
        aria-expanded={abierta}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierta && sugerencias[activa] ? `${idLista}-${activa}` : undefined}
        autoComplete="off"
        required={requerido}
        value={texto}
        placeholder={placeholder ?? 'Escribe para buscar…'}
        onChange={(e) => {
          setTexto(e.target.value);
          setActiva(0);
          setAbierta(true);
          // Si se cambia el texto, la opción elegida deja de valer
          if (elegida && e.target.value !== elegida.texto) {
            setElegida(null);
            onElegir?.(null);
          }
        }}
        onFocus={() => setAbierta(true)}
        onBlur={() => { cerrarTras.current = setTimeout(() => setAbierta(false), 150); }}
        onKeyDown={alPulsar}
        className={claseInput}
      />
      {ayuda && <span className="block font-body-sm text-[12px] text-on-surface-variant">{ayuda}</span>}

      {abierta && (
        <ul
          id={idLista}
          role="listbox"
          aria-label={etiqueta}
          className="absolute left-0 right-0 z-10 mt-1 max-h-72 overflow-y-auto rounded-lg bg-surface-container-lowest p-1 shadow-flyout"
        >
          {sugerencias.length === 0 ? (
            <li className="px-3 py-2 font-body-sm text-[13px] text-on-surface-variant">
              Sin resultados para «{texto}».
            </li>
          ) : (
            sugerencias.map((o, i) => (
              <li
                key={o.id}
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={elegida?.id === o.id}
                onMouseDown={(e) => { e.preventDefault(); elegir(o); }}
                onMouseEnter={() => setActiva(i)}
                className={[
                  'flex min-h-11 cursor-pointer items-center justify-between gap-space-sm rounded-md px-3 py-1.5',
                  i === activa ? 'bg-surface-container-high' : '',
                ].join(' ')}
              >
                <span className="font-body-md text-[14px] text-on-surface">{o.texto}</span>
                {o.detalle && <span className="shrink-0 font-body-sm text-[12px] text-on-surface-variant">{o.detalle}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
