'use client';

import { useEffect, useRef, useState } from 'react';

const ANCHO = 1280;

/**
 * Miniatura de una página (asistente y pantalla de plantillas): la pinta a
 * 1280 px y la encoge para que ocupe todo el ancho de su caja, mida lo que
 * mida. Decorativa: sin foco, sin scripts y oculta a los lectores de pantalla.
 */
export function Miniatura({ html, alto = 220 }: { html: string; alto?: number }) {
  const caja = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.25);

  useEffect(() => {
    const nodo = caja.current;
    if (!nodo) return;
    const observador = new ResizeObserver(([e]) => setEscala(e.contentRect.width / ANCHO));
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={caja} className="pointer-events-none relative overflow-hidden bg-surface-container" style={{ height: alto }} aria-hidden>
      <iframe title="" tabIndex={-1} sandbox="" srcDoc={html} loading="lazy" scrolling="no"
        style={{ width: ANCHO, height: alto / escala, transform: `scale(${escala})`, transformOrigin: 'top left', border: 0 }} />
    </div>
  );
}
