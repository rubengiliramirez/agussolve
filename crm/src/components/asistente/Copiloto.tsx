'use client';

import dynamic from 'next/dynamic';
import { useCallback, useRef, useState, useTransition } from 'react';

import { enviarMensaje } from '@/app/actions/asistente';
import type { MensajeCopiloto } from '@/components/asistente/PanelCopiloto';
import { IconoModuloAsistente } from '@/components/iconos';

// El panel se descarga al abrirlo (o antes, al pasar por encima del botón)
const cargarPanel = () => import('@/components/asistente/PanelCopiloto');
const PanelCopiloto = dynamic(cargarPanel, { ssr: false });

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
  const [mensajes, setMensajes] = useState<MensajeCopiloto[]>([]);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const boton = useRef<HTMLButtonElement>(null);
  const cerrar = useCallback(() => setAbierto(false), []);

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

  return (
    <>
      <button
        ref={boton} type="button" onClick={() => setAbierto(true)} aria-haspopup="dialog"
        onMouseEnter={() => void cargarPanel()} onFocus={() => void cargarPanel()} onTouchStart={() => void cargarPanel()}
        className="fixed bottom-space-lg right-space-lg z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-navy px-5 font-label-md text-[14px] font-bold text-on-primary shadow-flyout hover:bg-brand-navy-hover print:hidden"
      >
        <IconoModuloAsistente width={20} height={20} />
        Preguntar a la IA
      </button>

      {abierto && (
        <PanelCopiloto
          titulo={titulo} sugerencias={sugerencias} mensajes={mensajes} pendiente={pendiente} error={error}
          texto={texto} setTexto={setTexto} preguntar={preguntar} conversacion={conversacion}
          cerrar={cerrar} boton={boton}
        />
      )}
    </>
  );
}
