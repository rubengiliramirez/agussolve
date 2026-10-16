'use client';

import { useEffect, useState, useTransition } from 'react';

import {
  cambiarEstadoCandidato, cancelarVacaciones, fichar, marcarTareaInicio, revisarVacaciones,
} from '@/app/actions/rrhh';
import { ETIQUETAS_CANDIDATO, FASES_SELECCION, type EstadoCandidato } from '@/types/rrhh';

/**
 * Botón grande de fichar. Muestra el tiempo que lleva dentro, en vivo.
 * Si hay una entrada olvidada (`olvido`), no deja fichar y explica qué hacer.
 */
export function BotonFichar({
  dentro, desde, olvido = null,
}: { dentro: boolean; desde: string | null; olvido?: string | null }) {
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    if (!dentro) return;
    const t = setInterval(() => setAhora(Date.now()), 30000);
    return () => clearInterval(t);
  }, [dentro]);

  const minutos = dentro && desde ? Math.max(0, Math.floor((ahora - new Date(desde).getTime()) / 60000)) : 0;

  if (olvido) {
    const cuando = new Intl.DateTimeFormat('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid',
    }).format(new Date(olvido)).replace(', ', ' a las ');
    return (
      <div role="alert" className="rounded-xl bg-error-container px-space-md py-space-sm font-body-sm text-[13px] text-on-error-container">
        <p className="font-bold">! Tienes una entrada sin salida</p>
        <p className="mt-0.5">Fichaste la entrada el {cuando} y no consta la salida. Pide a RRHH que la corrija para poder volver a fichar.</p>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={pendiente}
        onClick={() =>
          startTransition(async () => {
            const r = await fichar();
            setAviso(r.ok ? null : r.error ?? 'No se pudo fichar.');
          })
        }
        className={[
          'flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 font-label-md text-[15px] font-bold transition-all disabled:opacity-60',
          dentro
            ? 'bg-error-container text-on-error-container hover:brightness-95'
            : 'bg-brand-navy text-on-primary hover:-translate-y-px hover:bg-brand-navy-hover',
        ].join(' ')}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${dentro ? 'bg-error' : 'bg-brand-teal'}`} aria-hidden />
        {pendiente ? 'Registrando…' : dentro ? 'Fichar salida' : 'Fichar entrada'}
      </button>
      <p className="mt-2 text-center font-body-sm text-[12px] text-on-surface-variant" aria-live="polite">
        {dentro
          ? `Trabajando desde hace ${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, '0')} min`
          : 'Ahora mismo estás fuera'}
      </p>
      {aviso && <p role="alert" className="mt-1 text-center font-body-sm text-[12px] font-semibold text-error">{aviso}</p>}
    </div>
  );
}

/** Casilla del check de inicio. Solo un admin la puede marcar. */
export function CasillaInicio({
  id, titulo, completada, editable, detalle,
}: { id: string; titulo: string; completada: boolean; editable: boolean; detalle?: string }) {
  const [pendiente, startTransition] = useTransition();
  const [marcada, setMarcada] = useState(completada);

  return (
    <label className={`flex items-start gap-3 rounded-lg px-2 py-2 ${editable ? 'cursor-pointer hover:bg-surface-container-low' : ''}`}>
      <input
        type="checkbox"
        checked={marcada}
        disabled={!editable || pendiente}
        onChange={(e) => {
          const valor = e.target.checked;
          setMarcada(valor);
          startTransition(async () => {
            const r = await marcarTareaInicio(id, valor);
            if (!r.ok) setMarcada(!valor);
          });
        }}
        className="mt-0.5 h-4 w-4 shrink-0 accent-brand-teal"
      />
      <span className="min-w-0">
        <span className={`block font-body-md text-[14px] ${marcada ? 'text-on-surface-variant line-through' : 'text-on-surface'}`}>
          {titulo}
        </span>
        {detalle && marcada && <span className="block font-body-sm text-[11px] text-on-surface-variant">{detalle}</span>}
      </span>
    </label>
  );
}

/** Aprobar / rechazar una solicitud de vacaciones (admin). */
export function RevisarVacaciones({ id }: { id: string }) {
  const [pendiente, startTransition] = useTransition();
  const accion = (estado: 'aprobada' | 'rechazada') =>
    startTransition(async () => {
      await revisarVacaciones(id, estado);
    });

  return (
    <div className="flex gap-1.5">
      <button type="button" disabled={pendiente} onClick={() => accion('aprobada')}
        className="rounded-md bg-brand-emerald-tint px-2.5 py-1 font-label-md text-[12px] font-bold text-on-secondary-fixed-variant hover:brightness-95 disabled:opacity-50">
        Aprobar
      </button>
      <button type="button" disabled={pendiente} onClick={() => accion('rechazada')}
        className="rounded-md bg-error-container px-2.5 py-1 font-label-md text-[12px] font-bold text-on-error-container hover:brightness-95 disabled:opacity-50">
        Rechazar
      </button>
    </div>
  );
}

export function CancelarVacaciones({ id }: { id: string }) {
  const [pendiente, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pendiente}
      onClick={() => startTransition(async () => { await cancelarVacaciones(id); })}
      className="font-label-md text-[12px] font-bold text-error hover:underline disabled:opacity-50"
    >
      Cancelar
    </button>
  );
}

/** Cambiar de fase a un candidato (salvo "contratado", que tiene su botón). */
export function FaseCandidato({ id, estado }: { id: string; estado: EstadoCandidato }) {
  const [pendiente, startTransition] = useTransition();
  return (
    <select
      aria-label="Fase del proceso"
      value={estado}
      disabled={pendiente || estado === 'contratado'}
      onChange={(e) =>
        startTransition(async () => {
          await cambiarEstadoCandidato(id, e.target.value as EstadoCandidato);
        })
      }
      className="w-full rounded-lg bg-surface-container-low px-2 py-1.5 font-body-sm text-[13px] text-on-surface outline-none focus:ring-[3px] focus:ring-brand-teal/15 disabled:opacity-60"
    >
      {FASES_SELECCION.filter((f) => f !== 'contratado' || estado === 'contratado').map((f) => (
        <option key={f} value={f}>{ETIQUETAS_CANDIDATO[f]}</option>
      ))}
    </select>
  );
}

/** Nota del 1 al 5 con estrellas pulsables (es un grupo de radios). */
export function SelectorPuntuacion({ inicial = 0 }: { inicial?: number }) {
  const [valor, setValor] = useState(inicial);
  const [sobre, setSobre] = useState(0);
  const textos = ['', 'Muy por debajo', 'Por debajo', 'Cumple', 'Por encima', 'Excelente'];
  const mostrado = sobre || valor;

  return (
    <fieldset>
      <legend className="font-label-md text-[13px] font-bold text-primary">Nota *</legend>
      <div className="mt-1 flex items-center gap-1" onPointerLeave={() => setSobre(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer" onPointerEnter={() => setSobre(n)}>
            <input
              type="radio"
              name="puntuacion"
              value={n}
              required
              checked={valor === n}
              onChange={() => setValor(n)}
              className="peer sr-only"
            />
            <svg
              viewBox="0 0 24 24"
              className={`h-8 w-8 rounded transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-teal ${
                n <= mostrado ? 'fill-[#eda100] text-[#eda100]' : 'fill-transparent text-outline-variant'
              }`}
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" />
            </svg>
            <span className="sr-only">{n} de 5</span>
          </label>
        ))}
        <span className="ml-2 font-body-sm text-[13px] text-on-surface-variant">{textos[mostrado] ?? ''}</span>
      </div>
    </fieldset>
  );
}

