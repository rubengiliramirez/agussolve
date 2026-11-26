'use client';

import { useState, useTransition } from 'react';

import { borrarImagen, guardarTextoAlternativo } from '@/app/actions/web';
import { claseBoton, claseBotonSec, claseInput } from '@/components/ui';
import type { RecursoEditor } from '@/components/web/SelectorImagen';
import { subirImagenWeb, TIPOS_IMAGEN } from '@/lib/web/subida';

type Aviso = { id: string | null; tipo: 'ok' | 'error'; texto: string } | null;

function tamano(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/**
 * Pestaña «Imágenes» de la ficha: la biblioteca de la web. Se suben varias a
 * la vez, se escribe su texto alternativo y se borran las que no se usan (la
 * API comprueba que no estén en el logo ni en ninguna sección).
 */
export function BibliotecaImagenes({
  sitioId, recursosIniciales, puedeEditar,
}: {
  sitioId: string;
  recursosIniciales: Array<RecursoEditor & { bytes: number }>;
  puedeEditar: boolean;
}) {
  const [recursos, setRecursos] = useState(recursosIniciales);
  const [subida, setSubida] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const sinAlt = recursos.filter((r) => !r.alt).length;

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!archivos.length) return;
    setAviso(null);
    const fallos: string[] = [];
    let subidas = 0;
    for (const [i, archivo] of archivos.entries()) {
      setSubida(`Subiendo ${i + 1} de ${archivos.length}: ${archivo.name}…`);
      const r = await subirImagenWeb(sitioId, archivo, '');
      if (r.ok) {
        subidas++;
        setRecursos((lista) => [{ ...r.imagen, bytes: 0 }, ...lista]);
      } else {
        fallos.push(`${archivo.name}: ${r.error}`);
      }
    }
    setSubida(null);
    setAviso(fallos.length
      ? { id: null, tipo: 'error', texto: `${subidas ? `Se subieron ${subidas}. ` : ''}No se pudo subir ${fallos.join(' · ')}` }
      : { id: null, tipo: 'ok', texto: `✓ ${subidas === 1 ? 'Imagen subida' : `${subidas} imágenes subidas`}. Escribe su texto alternativo.` });
  }

  function guardarAlt() {
    if (!editando) return;
    const { id, texto } = editando;
    startTransition(async () => {
      const r = await guardarTextoAlternativo(id, texto);
      if (r.ok) {
        setRecursos((lista) => lista.map((x) => (x.id === id ? { ...x, alt: texto.trim() } : x)));
        setEditando(null);
      }
      setAviso({ id, tipo: r.ok ? 'ok' : 'error', texto: r.ok ? (r.mensaje ?? '✓ Guardado.') : (r.error ?? 'No se pudo guardar.') });
    });
  }

  function borrar(id: string) {
    startTransition(async () => {
      const r = await borrarImagen(id);
      setBorrando(null);
      if (r.ok) setRecursos((lista) => lista.filter((x) => x.id !== id));
      setAviso({ id: r.ok ? null : id, tipo: r.ok ? 'ok' : 'error', texto: r.ok ? (r.mensaje ?? '✓ Borrada.') : (r.error ?? 'No se pudo borrar.') });
    });
  }

  const textoAviso = (a: NonNullable<Aviso>) => (
    <p role={a.tipo === 'ok' ? 'status' : 'alert'}
      className={`font-body-sm text-[12px] font-semibold ${a.tipo === 'ok' ? 'text-on-secondary-fixed-variant' : 'text-error'}`}>
      {a.tipo === 'error' ? '! ' : ''}{a.texto}
    </p>
  );

  return (
    <div className="space-y-space-lg">
      <div className="flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h2 className="font-title-md text-[15px] font-bold text-primary">Biblioteca de imágenes ({recursos.length})</h2>
          <p className="font-body-sm text-[12px] text-on-surface-variant">
            JPG, PNG o WebP. Se reducen solas a 1920 px de ancho y se guardan en WebP.
            {sinAlt > 0 && <span className="font-semibold text-error"> ! {sinAlt === 1 ? '1 imagen no tiene' : `${sinAlt} imágenes no tienen`} texto alternativo.</span>}
          </p>
        </div>
        {puedeEditar && (
          <>
            <label htmlFor="b-subir" className={`${claseBoton} min-h-11 cursor-pointer ${subida ? 'pointer-events-none opacity-60' : ''}`}>
              Subir imágenes
            </label>
            <input id="b-subir" type="file" multiple accept={TIPOS_IMAGEN.join(',')} onChange={subir} disabled={!!subida} className="sr-only" />
          </>
        )}
      </div>
      {subida && <p role="status" className="font-body-sm text-[13px] font-semibold text-on-surface">{subida}</p>}
      {aviso && aviso.id === null && textoAviso(aviso)}

      {recursos.length === 0 ? (
        <p className="rounded-lg border-2 border-dashed border-outline-variant/50 py-8 text-center font-body-sm text-[13px] text-on-surface-variant">
          Todavía no hay imágenes. También se pueden subir desde el editor de cada página.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {recursos.map((r) => (
            <li key={r.id} className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-tier-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.url} alt={r.alt} className="h-40 w-full bg-surface-container object-cover" />
              <div className="space-y-space-sm p-space-md">
                <p className="truncate font-body-sm text-[12px] text-on-surface-variant" title={r.nombre}>
                  {r.nombre}{r.ancho && r.alto ? ` · ${r.ancho}×${r.alto}` : ''}{r.bytes ? ` · ${tamano(r.bytes)}` : ''}
                </p>
                {editando?.id === r.id ? (
                  <div className="space-y-1">
                    <label htmlFor={`b-alt-${r.id}`} className="block font-label-md text-[12px] font-bold text-primary">Texto alternativo</label>
                    <input id={`b-alt-${r.id}`} value={editando.texto} maxLength={200} autoFocus
                      onChange={(e) => setEditando({ id: r.id, texto: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') guardarAlt(); if (e.key === 'Escape') setEditando(null); }}
                      placeholder="Qué se ve en la imagen" className={claseInput} />
                    <div className="flex gap-1">
                      <button type="button" disabled={pendiente} onClick={guardarAlt} className={claseBoton}>{pendiente ? 'Guardando…' : 'Guardar'}</button>
                      <button type="button" onClick={() => setEditando(null)} className={claseBotonSec}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <p className={`font-body-sm text-[13px] ${r.alt ? 'text-on-surface' : 'font-semibold text-error'}`}>
                    {r.alt ? `«${r.alt}»` : '! Sin texto alternativo'}
                  </p>
                )}
                {borrando === r.id ? (
                  <div role="group" aria-label="Confirmar borrado" className="space-y-1">
                    <p className="font-body-sm text-[12px] font-semibold text-error">¿Borrar esta imagen? No se puede deshacer.</p>
                    <div className="flex gap-1">
                      <button type="button" disabled={pendiente} onClick={() => borrar(r.id)}
                        className="min-h-11 rounded-lg bg-error px-3 font-label-md text-[13px] font-bold text-on-error">Sí, borrar</button>
                      <button type="button" onClick={() => setBorrando(null)}
                        className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-primary hover:bg-surface-container-low">Cancelar</button>
                    </div>
                  </div>
                ) : puedeEditar && editando?.id !== r.id && (
                  <div className="flex flex-wrap gap-1">
                    <button type="button" onClick={() => setEditando({ id: r.id, texto: r.alt })}
                      aria-label={`${r.alt ? 'Cambiar' : 'Escribir'} el texto alternativo de ${r.nombre}`}
                      className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low">
                      {r.alt ? 'Cambiar texto' : 'Escribir texto'}
                    </button>
                    <button type="button" onClick={() => setBorrando(r.id)} aria-label={`Borrar ${r.nombre}`}
                      className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-error hover:bg-error-container">Borrar</button>
                  </div>
                )}
                {aviso && aviso.id === r.id && textoAviso(aviso)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
