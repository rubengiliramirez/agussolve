'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useContext, useState, useTransition } from 'react';

import { EnMenuAcciones } from '@/components/MenuAcciones';
import { claseBoton, claseBotonSec } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';

/**
 * Botón que ejecuta una acción del servidor y enseña la respuesta (ficha 7).
 * Si lleva `confirmar`, el primer clic pide confirmación en el sitio, nombra
 * el elemento y dice qué pasará (ficha 6); el segundo clic la ejecuta.
 *
 * El botón principal de la cabecera pregunta en un cuadro flotante, para que
 * la página no salte; dentro de «Más acciones» pregunta en el propio menú.
 */
export function BotonAccion({
  accion, texto, textoPendiente = 'Guardando…', confirmar, textoConfirmar, peligroso = false, variante = 'secundario', flotante, irAlTerminar = false,
}: {
  accion: () => Promise<Resultado>;
  texto: string;
  textoPendiente?: string;
  /** Pregunta de confirmación (si no hay, se ejecuta al primer clic). */
  confirmar?: string;
  /** Verbo concreto del botón de confirmar, p. ej. «Cancelar presupuesto». */
  textoConfirmar?: string;
  peligroso?: boolean;
  variante?: 'principal' | 'secundario' | 'texto';
  /** Confirmación en un cuadro flotante (por defecto, en el botón principal). */
  flotante?: boolean;
  /** Si la acción devuelve `href`, ir allí al terminar (p. ej. tras borrar la ficha que se está viendo). */
  irAlTerminar?: boolean;
}) {
  const router = useRouter();
  const enMenu = useContext(EnMenuAcciones);
  const cuadroFlotante = flotante ?? (variante === 'principal' && !enMenu);
  const [pendiente, startTransition] = useTransition();
  const [preguntando, setPreguntando] = useState(false);
  const [respuesta, setRespuesta] = useState<Resultado | null>(null);

  const clase = variante === 'principal' ? claseBoton
    : variante === 'texto' ? 'inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[14px] font-bold text-secondary hover:bg-surface-container-low'
    : claseBotonSec;
  const clasePeligro = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-error px-4 py-2.5 font-label-md text-[14px] font-bold text-on-error hover:opacity-90 disabled:opacity-60';

  function ejecutar() {
    startTransition(async () => {
      const r = await accion();
      if (r.ok && r.href && irAlTerminar) {
        router.replace(r.href);
        return;
      }
      setRespuesta(r);
      setPreguntando(false);
    });
  }

  const pregunta = (
    <div
      role="alertdialog"
      aria-label={confirmar}
      className={cuadroFlotante
        ? 'absolute right-0 top-full z-30 mt-2 w-[28rem] max-w-[calc(100vw-2rem)] space-y-space-sm rounded-xl bg-surface-container-lowest p-space-md text-left shadow-flyout ring-1 ring-surface-container-high'
        : 'w-full max-w-md space-y-space-sm rounded-xl bg-surface-container-low p-space-md'}
    >
      <p className="font-body-sm text-[13px] text-on-surface">{confirmar}</p>
      <div className="flex flex-wrap justify-end gap-space-sm">
        <button type="button" onClick={() => setPreguntando(false)} className={claseBotonSec} autoFocus>
          No, volver
        </button>
        <button type="button" onClick={ejecutar} disabled={pendiente} className={peligroso ? clasePeligro : claseBoton}>
          {pendiente ? textoPendiente : textoConfirmar ?? texto}
        </button>
      </div>
    </div>
  );

  // Dentro de un menú, la pregunta ocupa el sitio del botón
  if (preguntando && !cuadroFlotante) return pregunta;

  return (
    <span className={`relative flex-col gap-1 ${enMenu ? 'flex w-full items-stretch' : 'inline-flex items-start'}`}>
      <button
        type="button"
        disabled={pendiente}
        aria-expanded={confirmar ? preguntando : undefined}
        onClick={() => (confirmar ? setPreguntando((v) => !v) : ejecutar())}
        className={`${clase} ${enMenu ? 'w-full' : ''}`}
      >
        {pendiente ? textoPendiente : texto}
      </button>
      {preguntando && pregunta}
      {respuesta && (
        <span role={respuesta.ok ? 'status' : 'alert'} className={`max-w-sm font-body-sm text-[12px] font-semibold ${respuesta.ok ? 'text-on-secondary-fixed-variant' : 'text-error'}`}>
          {respuesta.ok ? respuesta.mensaje ?? '✓ Hecho.' : `! ${respuesta.error}`}
          {respuesta.ok && respuesta.aviso && <span className="block font-normal text-on-surface-variant">{respuesta.aviso}</span>}
          {respuesta.ok && respuesta.href && (
            <Link href={respuesta.href} className="block text-secondary underline">{respuesta.textoHref ?? 'Ir a la ficha'} →</Link>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * Enlace que recibe el cliente para ver, aceptar o rechazar el presupuesto.
 * El CRM no envía correos (fuera de alcance): se copia el enlace o se abre
 * el programa de correo de quien lo envía con el mensaje ya escrito.
 */
export function EnlaceCliente({
  url, numero, correo, cliente,
}: { url: string; numero: string; correo: string | null; cliente: string }) {
  const [copiado, setCopiado] = useState(false);
  const asunto = `Presupuesto ${numero}`;
  const cuerpo = `Hola:\n\nTe enviamos el presupuesto ${numero} para ${cliente}. Puedes verlo, aceptarlo o rechazarlo desde este enlace:\n\n${url}\n\nUn saludo.`;
  const mailto = `mailto:${correo ?? ''}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;

  return (
    <div className="space-y-space-sm">
      <label className="block font-label-md text-[13px] font-bold text-primary" htmlFor="enlace-cliente">
        Enlace para el cliente
      </label>
      <input
        id="enlace-cliente" readOnly value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-lg bg-surface-container-low px-3 py-2 font-mono text-[12px] text-on-surface"
      />
      <div className="flex flex-wrap gap-space-sm">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2000);
            } catch { /* sin permiso: se copia a mano desde el campo */ }
          }}
          className={claseBoton}
        >
          <span aria-live="polite">{copiado ? '✓ Enlace copiado' : 'Copiar enlace'}</span>
        </button>
        <a href={mailto} className={claseBotonSec}>Preparar correo</a>
        <Link href={url} target="_blank" className="inline-flex min-h-11 items-center rounded-lg px-3 font-label-md text-[14px] font-bold text-secondary hover:bg-surface-container-low">
          Vista previa ↗
        </Link>
      </div>
      <p className="font-body-sm text-[12px] text-on-surface-variant">
        «Preparar correo» abre tu programa de correo con el mensaje escrito; el CRM no envía correos.
      </p>
    </div>
  );
}
