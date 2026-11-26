'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';

import { publicarSitio, solicitarPublicacion } from '@/app/actions/web';
import { claseBoton, claseBotonSec, claseInput } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';
import type { ResultadoComprobacion } from '@/lib/web/publicacion';

/**
 * Botón principal de la ficha (pantalla 3): «Publicar cambios» para el
 * administrador o «Solicitar publicación» para el comercial (DW8).
 *
 * Abre un <dialog> con lo que se ha comprobado antes de publicar: los
 * bloqueos (no deja publicar) y los avisos (se puede publicar igualmente),
 * cada uno con un enlace a donde se arregla (ficha 4).
 */
export function PublicarWeb({
  sitioId, esAdmin, comprobacion, siguienteVersion, textoBoton,
}: {
  sitioId: string;
  esAdmin: boolean;
  comprobacion: ResultadoComprobacion;
  siguienteVersion: number;
  textoBoton: string;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [nota, setNota] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendiente, startTransition] = useTransition();
  const { bloqueos, avisos } = comprobacion;
  const bloqueado = esAdmin && bloqueos.length > 0;

  function abrir() {
    setResultado(null);
    dialogo.current?.showModal();
  }

  function enviar() {
    startTransition(async () => {
      const r = esAdmin ? await publicarSitio(sitioId, nota) : await solicitarPublicacion(sitioId, nota);
      setResultado(r);
      if (r.ok) {
        setNota('');
        router.refresh();
      }
    });
  }

  const titulo = esAdmin ? `Publicar la versión ${siguienteVersion}` : 'Solicitar publicación';

  return (
    <>
      <button type="button" onClick={abrir} className={claseBoton}>{textoBoton}</button>
      <dialog ref={dialogo} aria-labelledby="publicar-titulo"
        className="w-[min(40rem,calc(100vw-2rem))] rounded-xl bg-surface-container-lowest p-0 shadow-flyout backdrop:bg-black/40">
        <div className="space-y-space-md p-space-lg">
          <h2 id="publicar-titulo" className="font-title-md text-[18px] font-bold text-primary">{titulo}</h2>

          {resultado?.ok ? (
            <div className="space-y-space-md">
              <p role="status" className="font-body-md text-[15px] font-semibold text-on-secondary-fixed-variant">{resultado.mensaje}</p>
              <div className="flex flex-wrap gap-2">
                {resultado.href && (
                  <a href={resultado.href} target="_blank" rel="noopener" className={claseBoton}>{resultado.textoHref ?? 'Abrir'} ↗</a>
                )}
                <button type="button" onClick={() => dialogo.current?.close()} className={claseBotonSec}>Cerrar</button>
              </div>
            </div>
          ) : (
            <>
              <p className="font-body-sm text-[13px] text-on-surface-variant">
                {esAdmin
                  ? 'Se guardará una copia del borrador como versión nueva y será la que vean los visitantes. Las versiones anteriores quedan en la pestaña Versiones.'
                  : 'El administrador recibirá una tarea para revisar la web y publicarla.'}
              </p>

              {bloqueos.length > 0 && (
                <div className="rounded-lg bg-error-container p-space-md text-on-error-container">
                  <p className="font-label-md text-[14px] font-bold">
                    {esAdmin ? 'Antes de publicar, arregla esto:' : 'Antes de pedirlo, conviene arreglar esto:'}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 font-body-sm text-[13px]">
                    {bloqueos.map((b, i) => (
                      <li key={i}>{b.texto}{b.href && <> <Link href={b.href} className="font-bold underline">Arreglar</Link></>}</li>
                    ))}
                  </ul>
                </div>
              )}

              {avisos.length > 0 && (
                <div className="rounded-lg bg-surface-container-low p-space-md ring-1 ring-outline-variant">
                  <p className="font-label-md text-[14px] font-bold text-on-surface">Se puede publicar, pero ten en cuenta:</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 font-body-sm text-[13px] text-on-surface">
                    {avisos.map((a, i) => (
                      <li key={i}>{a.texto}{a.href && <> <Link href={a.href} className="font-bold text-secondary underline">Ver</Link></>}</li>
                    ))}
                  </ul>
                </div>
              )}

              {bloqueos.length === 0 && avisos.length === 0 && (
                <p className="font-body-sm text-[13px] font-semibold text-on-secondary-fixed-variant">✓ Todo en orden.</p>
              )}

              <div className="space-y-1">
                <label htmlFor="publicar-nota" className="block font-label-md text-[13px] font-bold text-primary">
                  {esAdmin ? 'Nota de la versión (opcional)' : 'Nota para el administrador (opcional)'}
                </label>
                <textarea id="publicar-nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} rows={2}
                  placeholder={esAdmin ? 'Qué cambia: «Horario de Navidad»' : 'Qué hay que revisar'} className={claseInput} />
              </div>

              {resultado && !resultado.ok && (
                <p role="alert" className="font-body-sm text-[13px] font-semibold text-error">! {resultado.error}</p>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => dialogo.current?.close()} className={claseBotonSec}>Cancelar</button>
                <button type="button" onClick={enviar} disabled={pendiente || bloqueado} className={claseBoton}>
                  {pendiente ? (esAdmin ? 'Publicando…' : 'Enviando…') : esAdmin ? titulo : 'Enviar solicitud'}
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
