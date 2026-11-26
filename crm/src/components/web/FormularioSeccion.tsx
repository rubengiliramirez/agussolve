'use client';

import { claseBotonSec, claseInput } from '@/components/ui';
import { SelectorImagen, type RecursoEditor } from '@/components/web/SelectorImagen';
import { valoresIniciales, type Campo } from '@/lib/web/secciones';

/**
 * Formulario de una sección, GENERADO a partir de su lista de campos
 * (lib/web/secciones.ts). Añadir un campo allí lo añade aquí sin tocar nada.
 *
 * Fichas de UX: etiqueta siempre encima (3), obligatorios con asterisco,
 * ayuda debajo y el error junto al campo con la solución (4).
 */

export interface PropsCampos {
  campos: readonly Campo[];
  valor: Record<string, unknown>;
  onChange: (nuevo: Record<string, unknown>) => void;
  /** Errores por ruta: «titulo», «elementos.2.nombre»… */
  errores: Record<string, string>;
  /** Prefijo de la ruta de estos campos dentro de la sección («elementos.2.»). */
  ruta?: string;
  recursos: RecursoEditor[];
  sitioId: string;
  onRecurso: (r: RecursoEditor) => void;
}

/** id de HTML seguro a partir de la ruta del campo. */
export function idCampo(ruta: string): string {
  return `c-${ruta.replace(/[^a-z0-9]+/gi, '-')}`;
}

const claseEtiqueta = 'block font-label-md text-[13px] font-bold text-primary';
const claseAyuda = 'font-body-sm text-[12px] text-on-surface-variant';
const claseError = 'font-body-sm text-[12px] font-semibold text-error';

function texto(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

export function CamposSeccion({ campos, valor, onChange, errores, ruta = '', recursos, sitioId, onRecurso }: PropsCampos) {
  const cambiar = (nombre: string, nuevo: unknown) => onChange({ ...valor, [nombre]: nuevo });

  return (
    <div className="space-y-space-md">
      {campos.map((campo) => {
        const r = `${ruta}${campo.nombre}`;
        const id = idCampo(r);
        const error = errores[r];
        const idAyuda = `${id}-ayuda`;
        const idError = `${id}-error`;
        const describe = [campo.ayuda ? idAyuda : '', error ? idError : ''].filter(Boolean).join(' ') || undefined;
        const etiqueta = `${campo.etiqueta}${campo.obligatorio ? ' *' : ''}`;
        const ayuda = campo.ayuda && <p id={idAyuda} className={claseAyuda}>{campo.ayuda}</p>;
        const mensajeError = error && <p id={idError} className={claseError}>! {error}</p>;
        const claseCampo = `${claseInput} ${error ? 'ring-2 ring-error' : ''}`;

        if (campo.tipo === 'lista') {
          const elementos = Array.isArray(valor[campo.nombre]) ? (valor[campo.nombre] as Array<Record<string, unknown>>) : [];
          const poner = (lista: Array<Record<string, unknown>>) => cambiar(campo.nombre, lista);
          const mover = (i: number, d: number) => {
            const copia = [...elementos];
            [copia[i], copia[i + d]] = [copia[i + d], copia[i]];
            poner(copia);
          };
          return (
            <fieldset key={r} id={id} aria-describedby={describe} className="space-y-space-sm rounded-xl bg-surface-container-low p-space-md">
              <legend className={`${claseEtiqueta} px-1`}>{campo.etiqueta}{campo.obligatorio || campo.min > 0 ? ' *' : ''}</legend>
              {ayuda}
              {mensajeError}
              <ol className="space-y-space-md">
                {elementos.map((el, i) => (
                  <li key={i} className="rounded-lg bg-surface-container-lowest p-space-md ring-1 ring-surface-container-high">
                    <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-sm">
                      <p className="font-label-md text-[13px] font-bold text-on-surface">
                        {campo.elemento.charAt(0).toUpperCase() + campo.elemento.slice(1)} {i + 1}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        <button type="button" disabled={i === 0} onClick={() => mover(i, -1)}
                          className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low disabled:opacity-40"
                          aria-label={`Subir ${campo.elemento} ${i + 1}`}>↑</button>
                        <button type="button" disabled={i === elementos.length - 1} onClick={() => mover(i, 1)}
                          className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low disabled:opacity-40"
                          aria-label={`Bajar ${campo.elemento} ${i + 1}`}>↓</button>
                        <button type="button" disabled={elementos.length <= campo.min} onClick={() => poner(elementos.filter((_, j) => j !== i))}
                          className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-error hover:bg-error-container disabled:opacity-40"
                          aria-label={`Quitar ${campo.elemento} ${i + 1}`}>Quitar</button>
                      </div>
                    </div>
                    <CamposSeccion
                      campos={campo.campos} valor={el} ruta={`${r}.${i}.`} errores={errores}
                      onChange={(nuevo) => poner(elementos.map((x, j) => (j === i ? nuevo : x)))}
                      recursos={recursos} sitioId={sitioId} onRecurso={onRecurso}
                    />
                  </li>
                ))}
              </ol>
              {elementos.length < campo.max ? (
                <button type="button" onClick={() => poner([...elementos, valoresIniciales(campo.campos)])} className={claseBotonSec}>
                  + Añadir {campo.elemento}
                </button>
              ) : (
                <p className={claseAyuda}>Has llegado al máximo de {campo.max}.</p>
              )}
            </fieldset>
          );
        }

        if (campo.tipo === 'booleano') {
          return (
            <div key={r} className="space-y-1">
              <label className="flex min-h-11 items-center gap-2 font-body-md text-[14px] text-on-surface">
                <input id={id} type="checkbox" checked={valor[campo.nombre] === true}
                  onChange={(e) => cambiar(campo.nombre, e.target.checked)} aria-describedby={describe} className="h-5 w-5 shrink-0 accent-secondary" />
                {campo.etiqueta}
              </label>
              {ayuda}
              {mensajeError}
            </div>
          );
        }

        if (campo.tipo === 'imagen') {
          return (
            <SelectorImagen
              key={r} id={id} etiqueta={etiqueta} valor={typeof valor[campo.nombre] === 'string' ? (valor[campo.nombre] as string) : null}
              onChange={(nuevo) => cambiar(campo.nombre, nuevo)} error={error} ayuda={campo.ayuda}
              recursos={recursos} sitioId={sitioId} onRecurso={onRecurso} obligatorio={campo.obligatorio}
            />
          );
        }

        return (
          <div key={r} className="space-y-1">
            <label htmlFor={id} className={claseEtiqueta}>{etiqueta}</label>
            {campo.tipo === 'opcion' ? (
              <select id={id} value={texto(valor[campo.nombre])} onChange={(e) => cambiar(campo.nombre, e.target.value)}
                aria-describedby={describe} aria-invalid={error ? true : undefined} className={claseCampo}>
                {campo.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
              </select>
            ) : campo.tipo === 'textoLargo' ? (
              <textarea id={id} value={texto(valor[campo.nombre])} onChange={(e) => cambiar(campo.nombre, e.target.value)}
                maxLength={campo.max} rows={campo.max > 600 ? 6 : 3}
                aria-describedby={describe} aria-invalid={error ? true : undefined} className={claseCampo} />
            ) : (
              <input id={id} value={texto(valor[campo.nombre])} onChange={(e) => cambiar(campo.nombre, e.target.value)}
                type={campo.tipo === 'email' ? 'email' : campo.tipo === 'telefono' ? 'tel' : 'text'}
                inputMode={campo.tipo === 'enlace' ? 'url' : undefined}
                maxLength={campo.tipo === 'texto' ? campo.max : 300}
                aria-describedby={describe} aria-invalid={error ? true : undefined} className={claseCampo} />
            )}
            {ayuda}
            {mensajeError}
          </div>
        );
      })}
    </div>
  );
}
