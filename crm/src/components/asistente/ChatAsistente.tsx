'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';

import { decidirPropuesta, enviarMensaje } from '@/app/actions/asistente';
import { claseBoton, claseBotonSec } from '@/components/ui';

export interface PropuestaVista {
  id: string;
  resumen: string;
  estado: 'propuesta' | 'confirmada' | 'rechazada' | 'ejecutada' | 'error' | 'caducada';
}

export interface MensajeVista {
  id: string;
  rol: 'user' | 'assistant';
  contenido: string;
  hora: string;
  propuestas: PropuestaVista[];
}

/**
 * Conversación con el asistente. La pregunta aparece al momento
 * (useOptimistic) y mientras el modelo piensa se ve «Pensando…». Las
 * propuestas de cambio salen como tarjetas con «Confirmar» y «Descartar»:
 * nada se cambia sin ese clic.
 */
export function ChatAsistente({
  conversacionId, mensajes, sugerencias, desactivado,
}: {
  conversacionId: string | null;
  mensajes: MensajeVista[];
  sugerencias: string[];
  desactivado?: string;
}) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const zona = useRef<HTMLDivElement>(null);
  const [lista, anadir] = useOptimistic(mensajes, (actual, nuevo: MensajeVista) => [...actual, nuevo]);

  // Baja hasta el último mensaje dentro del panel (sin mover la página entera)
  useEffect(() => {
    const z = zona.current;
    if (z) z.scrollTop = z.scrollHeight;
  }, [lista.length, pendiente]);

  function preguntar(pregunta: string) {
    const limpia = pregunta.trim();
    if (!limpia || pendiente) return;
    setError(null);
    setTexto('');
    startTransition(async () => {
      anadir({ id: `temporal-${Date.now()}`, rol: 'user', contenido: limpia, hora: 'ahora', propuestas: [] });
      const fd = new FormData();
      fd.set('mensaje', limpia);
      if (conversacionId) fd.set('conversacion_id', conversacionId);
      const r = await enviarMensaje(fd);
      if (!r.ok) {
        setError(r.error ?? 'No se pudo enviar.');
        setTexto(limpia);
        return;
      }
      if (!conversacionId && r.conversacion) router.push(`/asistente?c=${r.conversacion}`);
      else router.refresh();
    });
  }

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    preguntar(texto);
  }

  return (
    <div className="flex flex-col rounded-xl bg-surface-container-lowest shadow-tier-1">
      <div ref={zona} className="max-h-[calc(100vh-22rem)] min-h-[40vh] flex-1 space-y-space-md overflow-y-auto p-space-md lg:p-space-lg" aria-live="polite">
        {lista.length === 0 && (
          <div className="py-space-lg text-center">
            <p className="font-title-md text-title-md font-bold text-primary">¿En qué te ayudo?</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Pregúntame por tus tareas, oportunidades, facturas o ventas. Si me pides un cambio, te lo preparo y lo confirmas tú.
            </p>
            {!desactivado && (
              <div className="mt-space-md flex flex-wrap justify-center gap-space-sm">
                {sugerencias.map((s) => (
                  <button key={s} type="button" onClick={() => preguntar(s)} disabled={pendiente}
                    className="min-h-11 rounded-full bg-surface-container-highest px-4 font-label-md text-[13px] font-bold text-primary hover:bg-surface-container-high">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {lista.map((m) => (
          <Burbuja key={m.id} rol={m.rol} hora={m.hora}>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{conNegritas(m.contenido)}</p>
            {m.propuestas.map((p) => <TarjetaPropuesta key={p.id} propuesta={p} />)}
          </Burbuja>
        ))}

        {pendiente && (
          <Burbuja rol="assistant" hora="">
            <p className="flex items-center gap-2 text-on-surface-variant">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
              Pensando… (con el modelo gratuito puede tardar unos segundos)
            </p>
          </Burbuja>
        )}
      </div>

      <form onSubmit={alEnviar} className="border-t border-surface-container-high p-space-md">
        {error && <p role="alert" className="mb-space-sm rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">! {error}</p>}
        {desactivado ? (
          <p className="font-body-sm text-[13px] text-on-surface-variant">{desactivado}</p>
        ) : (
          <div className="flex items-end gap-space-sm">
            <label htmlFor="mensaje" className="sr-only">Tu pregunta</label>
            <textarea
              id="mensaje" value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={2000}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); preguntar(texto); } }}
              placeholder="Escribe tu pregunta… (Intro para enviar, Mayús+Intro para saltar de línea)"
              className="min-h-11 flex-1 resize-none rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none placeholder:text-outline focus:bg-surface-container-lowest focus:ring-[3px] focus:ring-brand-teal/15"
            />
            <button type="submit" disabled={pendiente || !texto.trim()} className={`${claseBoton} min-h-11`}>
              {pendiente ? 'Pensando…' : 'Enviar'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}

/**
 * Algunos modelos responden con **negritas** aunque se les pida texto plano:
 * se pintan como <strong> sin interpretar ningún otro HTML (React escapa el texto).
 */
export function conNegritas(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*\n]+\*\*)/g).map((trozo, i) =>
    /^\*\*[^*\n]+\*\*$/.test(trozo) ? <strong key={i}>{trozo.slice(2, -2)}</strong> : trozo,
  );
}

export function Burbuja({ rol, hora, children }: { rol: 'user' | 'assistant'; hora: string; children: ReactNode }) {
  const mia = rol === 'user';
  return (
    <div className={`flex ${mia ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-space-md py-space-sm font-body-md text-[14px] ${mia ? 'bg-primary-container text-on-primary' : 'bg-surface-container-low text-on-surface'}`}>
        <p className={`mb-1 font-label-sm text-[11px] font-bold ${mia ? 'text-on-primary/80' : 'text-on-surface-variant'}`}>
          {mia ? 'Tú' : 'Asistente'}{hora ? ` · ${hora}` : ''}
        </p>
        {children}
      </div>
    </div>
  );
}

const ESTADOS: Record<PropuestaVista['estado'], { texto: string; tono: string }> = {
  propuesta:  { texto: '? Pendiente de tu confirmación', tono: 'text-primary' },
  confirmada: { texto: '→ Confirmada, ejecutándose', tono: 'text-on-surface-variant' },
  ejecutada:  { texto: '✓ Hecho', tono: 'text-on-secondary-fixed-variant' },
  rechazada:  { texto: '✕ Descartada', tono: 'text-on-surface-variant' },
  error:      { texto: '! No se pudo hacer', tono: 'text-error' },
  caducada:   { texto: '– Caducada (más de 30 minutos): pídemela otra vez', tono: 'text-on-surface-variant' },
};

/** Propuesta de cambio del agente: solo se ejecuta si la persona la confirma. */
export function TarjetaPropuesta({ propuesta }: { propuesta: PropuestaVista }) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Estado local: en el panel del copiloto la tarjeta se actualiza sin recargar la página
  const [estado, setEstado] = useState(propuesta.estado);

  function decidir(confirmar: boolean) {
    setError(null);
    startTransition(async () => {
      const r = await decidirPropuesta(propuesta.id, confirmar);
      if (!r.ok) setError(r.error ?? 'No se pudo.');
      else setEstado(!confirmar ? 'rechazada' : r.mensaje?.startsWith('✓') ? 'ejecutada' : 'error');
      router.refresh();
    });
  }

  const e = ESTADOS[estado];
  return (
    <div className="mt-space-sm rounded-xl bg-surface-container-lowest p-space-sm ring-1 ring-outline-variant">
      <p className="font-label-sm text-[11px] font-bold uppercase tracking-[0.06em] text-on-surface-variant">Propuesta de cambio</p>
      <p className="mt-1 font-body-md text-[14px] font-semibold text-on-surface">{propuesta.resumen}</p>
      <p className={`mt-1 font-body-sm text-[12px] font-semibold ${e.tono}`}>{e.texto}</p>
      {estado === 'propuesta' && (
        <div className="mt-space-sm flex flex-wrap gap-space-sm">
          <button type="button" onClick={() => decidir(true)} disabled={pendiente} className={claseBoton}>
            {pendiente ? 'Guardando…' : 'Confirmar'}
          </button>
          <button type="button" onClick={() => decidir(false)} disabled={pendiente} className={claseBotonSec}>
            Descartar
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-1 font-body-sm text-[12px] font-semibold text-error">! {error}</p>}
    </div>
  );
}
