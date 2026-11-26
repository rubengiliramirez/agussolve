'use client';

import { useEffect, useRef, useState } from 'react';

const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 390;

/**
 * Vista previa de una página de la web dentro del CRM.
 *
 * El HTML se pinta en un iframe con `srcdoc` y `sandbox` vacío: sin scripts,
 * sin formularios y sin poder navegar fuera, aunque el contenido tuviera algo
 * raro (que además ya sale escapado). En «Escritorio» la página se pinta a
 * 1280 px y se encoge para caber en la columna, así se ve como en un
 * ordenador de verdad y no como una ventana estrecha.
 *
 * Con `desplazarA` (el editor de secciones) el iframe lleva
 * `allow-same-origin` SIN `allow-scripts`: dentro sigue sin ejecutarse nada,
 * pero el CRM puede leer su documento para ir a la sección que se edita.
 */
export function VistaPrevia({
  html, titulo, alto = 640, desplazarA, nota = 'Es el borrador: los enlaces y el formulario no funcionan aquí.',
}: { html: string; titulo: string; alto?: number; desplazarA?: string | null; nota?: string }) {
  const [dispositivo, setDispositivo] = useState<'escritorio' | 'movil'>('escritorio');
  const contenedor = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(800);
  const marco = useRef<HTMLIFrameElement>(null);

  // Cada cambio del HTML recarga el iframe: al cargar, vuelve a la sección elegida
  function irASeccion() {
    if (!desplazarA) return;
    const doc = marco.current?.contentDocument;
    const ventana = doc?.defaultView;
    const nodo = doc?.querySelector(`[data-seccion="${CSS.escape(desplazarA)}"]`);
    if (!ventana || !nodo) return;
    // scrollTo y no scrollIntoView: este movería también la página del CRM
    ventana.scrollTo(0, Math.max(0, nodo.getBoundingClientRect().top + ventana.scrollY - 24));
  }

  useEffect(irASeccion, [desplazarA]);

  useEffect(() => {
    const nodo = contenedor.current;
    if (!nodo) return;
    const observador = new ResizeObserver(([entrada]) => setAncho(entrada.contentRect.width));
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  const escala = dispositivo === 'escritorio' ? Math.min(1, ancho / ANCHO_ESCRITORIO) : 1;
  const anchoMarco = dispositivo === 'escritorio' ? ANCHO_ESCRITORIO : ANCHO_MOVIL;

  const boton = (valor: typeof dispositivo, texto: string) => (
    <button
      type="button"
      aria-pressed={dispositivo === valor}
      onClick={() => setDispositivo(valor)}
      className={[
        'min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold',
        dispositivo === valor ? 'bg-surface-container-highest text-primary' : 'text-on-surface-variant hover:bg-surface-container-low',
      ].join(' ')}
    >
      {texto}
    </button>
  );

  return (
    <div>
      <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-sm">
        <p className="font-label-md text-[13px] font-bold text-primary">Vista previa</p>
        <div role="group" aria-label="Tamaño de la vista previa" className="flex gap-1">
          {boton('escritorio', 'Escritorio')}
          {boton('movil', 'Móvil')}
        </div>
      </div>
      <div ref={contenedor} className="overflow-hidden rounded-xl bg-surface-container ring-1 ring-surface-container-high" style={{ height: alto }}>
        <div style={{ width: anchoMarco * escala, height: alto, margin: dispositivo === 'movil' ? '0 auto' : undefined }}>
          <iframe
            title={`Vista previa: ${titulo}`}
            ref={marco}
            sandbox={desplazarA !== undefined ? 'allow-same-origin' : ''}
            srcDoc={html}
            onLoad={irASeccion}
            style={{
              width: anchoMarco,
              height: alto / escala,
              transform: `scale(${escala})`,
              transformOrigin: 'top left',
              border: 0,
              background: '#fff',
            }}
          />
        </div>
      </div>
      <p className="mt-1 font-body-sm text-[12px] text-on-surface-variant">
        {nota}
      </p>
    </div>
  );
}
