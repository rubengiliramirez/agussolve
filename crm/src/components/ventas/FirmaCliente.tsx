'use client';

import { useRef, useState, useTransition, type FormEvent } from 'react';

import { aceptarPresupuestoPublico, rechazarPresupuestoPublico } from '@/app/actions/publico';
import { Campo, claseBoton, claseBotonSec, claseInput } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';

type Punto = [number, number];

/** Convierte los trazos en un SVG pequeño (es lo que se guarda en la base de datos). */
function aSvg(trazos: Punto[][], ancho: number, alto: number): string {
  const caminos = trazos
    .filter((t) => t.length > 1)
    .map((t) => `<path d="M${t.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join(' L')}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${caminos}</svg>`;
}

/** Firma escrita: el nombre en letra manuscrita (para quien no puede dibujar, p. ej. con teclado). */
function nombreASvg(nombre: string, ancho: number, alto: number): string {
  const seguro = nombre.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}"><text x="16" y="${Math.round(alto * 0.62)}" font-family="'Brush Script MT', cursive" font-size="54" fill="currentColor">${seguro}</text></svg>`;
}

/**
 * Aceptar o rechazar el presupuesto desde el enlace público.
 * La firma se dibuja con el ratón, el dedo o un lápiz (Pointer Events).
 */
export function FirmaCliente({ token, contacto }: { token: string; contacto: string | null }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const trazos = useRef<Punto[][]>([]);
  const dibujando = useRef(false);
  const [hayFirma, setHayFirma] = useState(false);
  const [pendiente, startTransition] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [rechazando, setRechazando] = useState(false);
  const [firmaEscrita, setFirmaEscrita] = useState(false);

  function punto(e: React.PointerEvent<HTMLCanvasElement>): Punto {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * e.currentTarget.width, ((e.clientY - r.top) / r.height) * e.currentTarget.height];
  }

  function pintar() {
    const c = lienzo.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = getComputedStyle(c).color;
    for (const t of trazos.current) {
      ctx.beginPath();
      t.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
  }

  function borrar() {
    trazos.current = [];
    setHayFirma(false);
    pintar();
  }

  // onSubmit (no <form action>): si hay un error, no se borra lo escrito
  function aceptar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const c = lienzo.current;
    const nombre = String(formData.get('nombre') ?? '').trim();
    if (firmaEscrita && nombre) formData.set('firma_svg', nombreASvg(nombre, 600, 180));
    else if (c && hayFirma) formData.set('firma_svg', aSvg(trazos.current, c.width, c.height));
    startTransition(async () => setResultado(await aceptarPresupuestoPublico(formData)));
  }

  function rechazar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => setResultado(await rechazarPresupuestoPublico(formData)));
  }

  if (resultado?.ok) {
    return (
      <p role="status" className="rounded-xl bg-brand-emerald-tint p-space-md font-body-md text-[15px] font-semibold text-on-secondary-fixed-variant">
        {resultado.mensaje}
      </p>
    );
  }

  return (
    <div className="space-y-space-lg">
      {!rechazando ? (
        <form onSubmit={aceptar} className="space-y-space-md">
          <input type="hidden" name="token" value={token} />
          <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
            <Campo etiqueta="Nombre y apellidos *" nombre="nombre">
              <input id="nombre" name="nombre" required minLength={2} maxLength={120} autoComplete="name"
                defaultValue={contacto ?? ''} className={claseInput} />
            </Campo>
            <Campo etiqueta="NIF (opcional)" nombre="nif">
              <input id="nif" name="nif" maxLength={20} placeholder="12345678Z" className={`${claseInput} uppercase`} />
            </Campo>
          </div>

          <div className="space-y-1">
            <p id="firma-etiqueta" className="font-label-md text-[13px] font-bold text-primary">Firma *</p>
            <canvas
              ref={lienzo}
              width={600}
              height={180}
              role="img"
              aria-labelledby="firma-etiqueta"
              className="h-40 w-full touch-none rounded-lg bg-surface-container-low text-on-surface ring-1 ring-outline-variant"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                dibujando.current = true;
                trazos.current.push([punto(e)]);
              }}
              onPointerMove={(e) => {
                if (!dibujando.current) return;
                trazos.current[trazos.current.length - 1].push(punto(e));
                setHayFirma(true);
                pintar();
              }}
              onPointerUp={() => { dibujando.current = false; }}
            />
            <div className="flex flex-wrap items-center justify-between gap-space-sm">
              <span className="font-body-sm text-[12px] text-on-surface-variant">Firma con el ratón o con el dedo dentro del recuadro.</span>
              <button type="button" onClick={borrar} className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low">
                Borrar firma
              </button>
            </div>
            <label className="flex min-h-11 items-center gap-2 font-body-sm text-[13px] text-on-surface">
              <input type="checkbox" checked={firmaEscrita} onChange={(e) => setFirmaEscrita(e.target.checked)} className="h-5 w-5 accent-[theme(colors.brand-navy)]" />
              No puedo dibujarla: firmar con mi nombre escrito
            </label>
          </div>

          <label className="flex items-start gap-2 font-body-md text-[14px] text-on-surface">
            <input type="checkbox" name="conforme" required className="mt-1 h-5 w-5 accent-[theme(colors.brand-navy)]" />
            He leído el presupuesto y lo acepto con sus condiciones.
          </label>

          {resultado && !resultado.ok && (
            <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
              ! {resultado.error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-space-sm">
            <button type="submit" disabled={pendiente} className={claseBoton}>
              {pendiente ? 'Enviando…' : 'Aceptar presupuesto'}
            </button>
            <button type="button" onClick={() => { setResultado(null); setRechazando(true); }} className="min-h-11 rounded-lg px-3 font-label-md text-[14px] font-bold text-secondary hover:bg-surface-container-low">
              No me interesa
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={rechazar} className="space-y-space-md">
          <input type="hidden" name="token" value={token} />
          <Campo etiqueta="¿Por qué no te encaja? *" nombre="motivo">
            <textarea id="motivo" name="motivo" required minLength={3} maxLength={1000} rows={3}
              placeholder="Precio, plazos, ya no lo necesitamos…" className={`${claseInput} resize-none`} />
            <span className="block font-body-sm text-[12px] text-on-surface-variant">Nos ayuda a preparar una propuesta mejor.</span>
          </Campo>
          {resultado && !resultado.ok && (
            <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
              ! {resultado.error}
            </p>
          )}
          <div className="flex flex-wrap gap-space-sm">
            <button type="button" onClick={() => setRechazando(false)} className={claseBotonSec}>Volver</button>
            <button type="submit" disabled={pendiente} className={claseBoton}>
              {pendiente ? 'Enviando…' : 'Rechazar presupuesto'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
