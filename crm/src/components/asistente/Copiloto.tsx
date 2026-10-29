'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { createPortal } from 'react-dom';

import { enviarMensaje } from '@/app/actions/asistente';
import { Burbuja, conNegritas, TarjetaPropuesta, type PropuestaVista } from '@/components/asistente/ChatAsistente';
import { IconoModuloAsistente } from '@/components/iconos';
import { claseBoton } from '@/components/ui';

interface Mensaje { id: string; rol: 'user' | 'assistant'; contenido: string; propuestas: PropuestaVista[] }

/**
 * Copiloto (fase 8): el asistente dentro de una ficha. Sabe qué estás
 * mirando (la oportunidad, el cliente o la factura) y se le puede preguntar
 * sin salir de la pantalla. Es el mismo agente, con tus permisos: lo que
 * cambie te lo propone y lo confirmas tú.
 */
export function Copiloto({
  tipo, id, titulo, sugerencias,
}: {
  tipo: 'oportunidad' | 'empresa' | 'factura';
  id: string;
  titulo: string;
  sugerencias: string[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [conversacion, setConversacion] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const zona = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    campo.current?.focus();
    const alPulsar = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('keydown', alPulsar);
    const b = boton.current;
    return () => { document.removeEventListener('keydown', alPulsar); b?.focus(); };
  }, [abierto]);

  useEffect(() => {
    const z = zona.current;
    if (z) z.scrollTop = z.scrollHeight;
  }, [mensajes.length, pendiente]);

  function preguntar(pregunta: string) {
    const limpia = pregunta.trim();
    if (!limpia || pendiente) return;
    setError(null);
    setTexto('');
    setMensajes((m) => [...m, { id: `u-${Date.now()}`, rol: 'user', contenido: limpia, propuestas: [] }]);
    startTransition(async () => {
      const fd = new FormData();
      fd.set('mensaje', limpia);
      fd.set('panel', 'copiloto');
      if (conversacion) fd.set('conversacion_id', conversacion);
      else { fd.set('contexto_tipo', tipo); fd.set('contexto_id', id); }
      const r = await enviarMensaje(fd);
      if (!r.ok) { setError(r.error ?? 'No se pudo enviar.'); return; }
      if (r.conversacion) setConversacion(r.conversacion);
      setMensajes((m) => [...m, {
        id: `a-${Date.now()}`, rol: 'assistant', contenido: r.respuesta ?? '',
        propuestas: (r.propuestas ?? []).map((p) => ({ ...p, estado: 'propuesta' as const })),
      }]);
    });
  }

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    preguntar(texto);
  }

  return (
    <>
      <button
        ref={boton} type="button" onClick={() => setAbierto(true)} aria-haspopup="dialog"
        className="fixed bottom-space-lg right-space-lg z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-navy px-5 font-label-md text-[14px] font-bold text-on-primary shadow-flyout hover:bg-brand-navy-hover print:hidden"
      >
        <IconoModuloAsistente width={20} height={20} />
        Preguntar a la IA
      </button>

      {abierto && createPortal(
        <div className="fixed inset-0 z-50 flex justify-end bg-inverse-surface/30" onMouseDown={(e) => { if (e.target === e.currentTarget) setAbierto(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="titulo-copiloto"
            className="flex h-full w-full max-w-md flex-col bg-surface-container-lowest shadow-flyout">
            <header className="flex items-start justify-between gap-space-sm border-b border-surface-container-high p-space-md">
              <div className="min-w-0">
                <p className="font-label-sm text-[11px] font-bold uppercase tracking-[0.08em] text-on-surface-variant">Copiloto</p>
                <h2 id="titulo-copiloto" className="truncate font-title-md text-[16px] font-bold text-primary">{titulo}</h2>
              </div>
              <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el copiloto"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg font-bold text-on-surface-variant hover:bg-surface-container-low">✕</button>
            </header>

            <div ref={zona} className="flex-1 space-y-space-md overflow-y-auto p-space-md" aria-live="polite">
              {mensajes.length === 0 && (
                <div className="space-y-space-sm">
                  <p className="font-body-sm text-[13px] text-on-surface-variant">Pregúntame sobre esta ficha. Si me pides un cambio, te lo preparo y lo confirmas tú.</p>
                  {sugerencias.map((s) => (
                    <button key={s} type="button" onClick={() => preguntar(s)} disabled={pendiente}
                      className="block min-h-11 w-full rounded-lg bg-surface-container-low px-3 py-2 text-left font-body-sm text-[13px] font-semibold text-primary hover:bg-surface-container-high">
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {mensajes.map((m) => (
                <Burbuja key={m.id} rol={m.rol} hora="">
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{conNegritas(m.contenido)}</p>
                  {m.propuestas.map((p) => <TarjetaPropuesta key={p.id} propuesta={p} />)}
                </Burbuja>
              ))}
              {pendiente && (
                <Burbuja rol="assistant" hora="">
                  <p className="flex items-center gap-2 text-on-surface-variant">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
                    Pensando…
                  </p>
                </Burbuja>
              )}
            </div>

            <form onSubmit={alEnviar} className="border-t border-surface-container-high p-space-md">
              {error && <p role="alert" className="mb-space-sm font-body-sm text-[13px] font-semibold text-error">! {error}</p>}
              <div className="flex items-end gap-space-sm">
                <label htmlFor="pregunta-copiloto" className="sr-only">Tu pregunta</label>
                <textarea
                  ref={campo} id="pregunta-copiloto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={2000}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); preguntar(texto); } }}
                  placeholder="Pregunta sobre esta ficha…"
                  className="min-h-11 flex-1 resize-none rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none placeholder:text-outline focus:bg-surface-container-lowest focus:ring-[3px] focus:ring-brand-teal/15"
                />
                <button type="submit" disabled={pendiente || !texto.trim()} className={`${claseBoton} min-h-11`}>Enviar</button>
              </div>
              {conversacion && (
                <Link href={`/asistente?c=${conversacion}`} className="mt-space-sm inline-flex min-h-8 items-center font-body-sm text-[12px] font-bold text-secondary underline">
                  Abrir esta conversación en el Asistente
                </Link>
              )}
            </form>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}
