'use client';

import { useRef, useState, useTransition } from 'react';

import { guardarTextoAlternativo } from '@/app/actions/web';
import { claseBoton, claseBotonSec, claseElegible, claseElegida, claseInput } from '@/components/ui';
import { subirImagenWeb, TIPOS_IMAGEN } from '@/lib/web/subida';

/** Imagen de la biblioteca tal y como la usa el editor. */
export interface RecursoEditor {
  id: string;
  url: string;
  alt: string;
  nombre: string;
  ancho?: number | null;
  alto?: number | null;
}

/**
 * Campo «imagen» de una sección: enseña la elegida y abre la biblioteca de la
 * web en un <dialog> nativo (foco atrapado y Esc para cerrar sin programarlo).
 * Desde ahí se elige una imagen ya subida o se sube una nueva.
 */
export function SelectorImagen({
  id, etiqueta, valor, onChange, error, ayuda, recursos, sitioId, onRecurso, obligatorio,
}: {
  id: string;
  etiqueta: string;
  valor: string | null;
  onChange: (id: string | null) => void;
  error?: string;
  ayuda?: string;
  recursos: RecursoEditor[];
  sitioId: string;
  onRecurso: (r: RecursoEditor) => void;
  obligatorio?: boolean;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [altNuevo, setAltNuevo] = useState('');
  const [altEdicion, setAltEdicion] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const actual = valor ? recursos.find((r) => r.id === valor) ?? null : null;
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;

  function abrir() {
    setEstado(null);
    dialogo.current?.showModal();
  }

  function elegir(r: RecursoEditor) {
    onChange(r.id);
    dialogo.current?.close();
  }

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setEstado('Subiendo la imagen…');
    const r = await subirImagenWeb(sitioId, archivo, altNuevo);
    if (!r.ok) return setEstado(`! ${r.error}`);
    onRecurso(r.imagen);
    setAltNuevo('');
    setEstado(null);
    elegir(r.imagen);
  }

  function guardarAlt() {
    if (!actual || altEdicion === null) return;
    const texto = altEdicion;
    startTransition(async () => {
      const r = await guardarTextoAlternativo(actual.id, texto);
      if (r.ok) {
        onRecurso({ ...actual, alt: texto.trim() });
        setAltEdicion(null);
      }
      setEstado(r.ok ? (r.mensaje ?? null) : `! ${r.error}`);
    });
  }

  return (
    <div className="space-y-1">
      <p id={`${id}-etiqueta`} className="font-label-md text-[13px] font-bold text-primary">{etiqueta}</p>
      <div className={`flex flex-wrap items-center gap-space-md rounded-lg bg-surface-container-low p-space-sm ${error ? 'ring-2 ring-error' : ''}`}>
        {actual ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={actual.url} alt={actual.alt} className="h-16 w-24 rounded object-cover" />
        ) : (
          <span className="font-body-sm text-[13px] text-on-surface-variant">Sin imagen</span>
        )}
        <div className="flex flex-wrap gap-2">
          <button id={id} type="button" onClick={abrir} className={claseBotonSec}
            aria-describedby={[ayuda ? idAyuda : '', error ? idError : ''].filter(Boolean).join(' ') || undefined}>
            {actual ? 'Cambiar imagen' : 'Elegir imagen'}
          </button>
          {actual && !obligatorio && (
            <button type="button" onClick={() => onChange(null)}
              className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-error hover:bg-error-container">
              Quitar
            </button>
          )}
        </div>
      </div>
      {actual && (
        altEdicion === null ? (
          <p className={`font-body-sm text-[12px] ${actual.alt ? 'text-on-surface-variant' : 'font-semibold text-error'}`}>
            {actual.alt ? `Texto alternativo: «${actual.alt}»` : '! Sin texto alternativo: quien no ve la imagen no sabrá qué es.'}{' '}
            <button type="button" onClick={() => setAltEdicion(actual.alt)} className="font-bold text-secondary underline">
              {actual.alt ? 'Cambiar' : 'Escribirlo'}
            </button>
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={`${id}-alt`} className="block font-label-md text-[12px] font-bold text-primary">Texto alternativo</label>
              <input id={`${id}-alt`} value={altEdicion} maxLength={200} onChange={(e) => setAltEdicion(e.target.value)}
                placeholder="Qué se ve: «Mostrador con pan recién hecho»" className={claseInput} />
            </div>
            <button type="button" disabled={pendiente} onClick={guardarAlt} className={claseBoton}>{pendiente ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" onClick={() => setAltEdicion(null)} className={claseBotonSec}>Cancelar</button>
          </div>
        )
      )}
      {ayuda && <p id={idAyuda} className="font-body-sm text-[12px] text-on-surface-variant">{ayuda}</p>}
      {error && <p id={idError} className="font-body-sm text-[12px] font-semibold text-error">! {error}</p>}
      {estado && !estado.startsWith('Subiendo') && (
        <p role="status" className={`font-body-sm text-[12px] font-semibold ${estado.startsWith('!') ? 'text-error' : 'text-on-secondary-fixed-variant'}`}>{estado}</p>
      )}

      <dialog ref={dialogo} aria-labelledby={`${id}-dialogo`}
        className="w-[min(46rem,calc(100vw-2rem))] rounded-xl bg-surface-container-lowest p-0 shadow-flyout backdrop:bg-black/40">
        <div className="space-y-space-md p-space-lg">
          <div className="flex items-start justify-between gap-space-md">
            <h2 id={`${id}-dialogo`} className="font-title-md text-[17px] font-bold text-primary">Elegir imagen: {etiqueta.replace(/ \*$/, '')}</h2>
            <button type="button" onClick={() => dialogo.current?.close()} className={claseBotonSec}>Cerrar</button>
          </div>

          <fieldset className="space-y-2 rounded-lg bg-surface-container-low p-space-md">
            <legend className="px-1 font-label-md text-[13px] font-bold text-primary">Subir una nueva</legend>
            <label htmlFor={`${id}-alt-nuevo`} className="block font-label-md text-[12px] font-bold text-primary">Texto alternativo (qué se ve)</label>
            <input id={`${id}-alt-nuevo`} value={altNuevo} maxLength={200} onChange={(e) => setAltNuevo(e.target.value)}
              placeholder="Mostrador con pan recién hecho" className={claseInput} />
            <label htmlFor={`${id}-archivo`} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary transition-colors hover:bg-surface-container-high">
              Elegir archivo y subir
            </label>
            <input id={`${id}-archivo`} type="file" accept={TIPOS_IMAGEN.join(',')} onChange={subir} className="sr-only" />
            <p className="font-body-sm text-[12px] text-on-surface-variant">JPG, PNG o WebP. Se reduce sola a 1920 px de ancho.</p>
            {estado && (
              <p role="status" className={`font-body-sm text-[12px] font-semibold ${estado.startsWith('!') ? 'text-error' : 'text-on-secondary-fixed-variant'}`}>{estado}</p>
            )}
          </fieldset>

          <div>
            <p className="mb-space-sm font-label-md text-[13px] font-bold text-primary">Biblioteca de la web ({recursos.length})</p>
            {recursos.length === 0 ? (
              <p className="font-body-sm text-[13px] text-on-surface-variant">Todavía no hay imágenes. Sube la primera arriba.</p>
            ) : (
              <ul className="-m-1 grid max-h-[50vh] grid-cols-2 gap-space-sm overflow-y-auto p-1 pr-2 sm:grid-cols-3">
                {recursos.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => elegir(r)} aria-pressed={r.id === valor}
                      className={`block w-full overflow-hidden rounded-lg text-left ${r.id === valor ? claseElegida : claseElegible}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.url} alt="" className="h-28 w-full object-cover" />
                      <span className="block truncate px-2 py-1 font-body-sm text-[12px] text-on-surface">
                        {r.id === valor ? '✓ ' : ''}{r.alt || r.nombre}
                      </span>
                      {!r.alt && <span className="block px-2 pb-1 font-body-sm text-[11px] font-semibold text-error">! Sin texto alternativo</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}
