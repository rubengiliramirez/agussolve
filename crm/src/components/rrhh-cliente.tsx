'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';

import {
  activarTareaPlantilla, cambiarEstadoCandidato, cancelarVacaciones, eliminarTareaPlantilla, fichar,
  marcarTareaInicio, moverTareaPlantilla, revisarVacaciones,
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

/** Casilla de una tarea del primer día. Solo un admin la puede marcar. */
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

/**
 * Aprobar o rechazar una solicitud de vacaciones (RRHH).
 * Rechazar abre un cuadro que pide el motivo: el trabajador lo verá.
 */
export function RevisarVacaciones({ id, descripcion }: { id: string; descripcion: string }) {
  const [pendiente, startTransition] = useTransition();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const idTitulo = useId();

  const enviar = (estado: 'aprobada' | 'rechazada') =>
    startTransition(async () => {
      const r = await revisarVacaciones(id, estado, estado === 'rechazada' ? motivo : undefined);
      if (r.ok) {
        setRechazando(false);
        setAviso(null);
      } else {
        setAviso(r.error ?? 'No se pudo guardar.');
      }
    });

  useEffect(() => {
    if (!rechazando) return;
    const alPulsar = (e: KeyboardEvent) => { if (e.key === 'Escape' && !pendiente) setRechazando(false); };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [rechazando, pendiente]);

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        <button type="button" disabled={pendiente} onClick={() => enviar('aprobada')}
          className="min-h-9 rounded-md bg-brand-emerald-tint px-3 font-label-md text-[13px] font-bold text-on-secondary-fixed-variant hover:brightness-95 disabled:opacity-50">
          Aprobar
        </button>
        <button type="button" disabled={pendiente} onClick={() => { setAviso(null); setRechazando(true); }}
          className="min-h-9 rounded-md bg-error-container px-3 font-label-md text-[13px] font-bold text-on-error-container hover:brightness-95 disabled:opacity-50">
          Rechazar
        </button>
      </div>
      {aviso && !rechazando && <p role="alert" className="font-body-sm text-[12px] font-semibold text-error">{aviso}</p>}

      {rechazando && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inverse-surface/40 p-space-md">
          <div role="dialog" aria-modal="true" aria-labelledby={idTitulo}
            className="my-space-xl w-full max-w-md rounded-2xl bg-surface-container-lowest p-space-lg text-left shadow-flyout">
            <h2 id={idTitulo} className="font-headline-sm text-[20px] font-bold text-primary">Rechazar vacaciones</h2>
            <p className="mt-1 font-body-sm text-[13px] text-on-surface-variant">{descripcion}</p>
            <label htmlFor={`${idTitulo}-motivo`} className="mt-space-md block font-label-md text-[13px] font-bold text-primary">
              Motivo del rechazo *
            </label>
            <textarea id={`${idTitulo}-motivo`} autoFocus rows={3} maxLength={300} value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="mt-1 w-full resize-none rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none focus:ring-2 focus:ring-brand-teal" />
            <p className="font-body-sm text-[12px] text-on-surface-variant">La persona lo verá junto a su solicitud.</p>
            {aviso && <p role="alert" className="mt-space-sm rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">{aviso}</p>}
            <div className="mt-space-md flex justify-end gap-space-sm">
              <button type="button" disabled={pendiente} onClick={() => setRechazando(false)}
                className="min-h-11 rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary hover:bg-surface-container-high">
                Cancelar
              </button>
              <button type="button" disabled={pendiente || motivo.trim().length < 3} onClick={() => enviar('rechazada')}
                className="min-h-11 rounded-lg bg-error px-4 font-label-md text-[14px] font-bold text-white hover:brightness-95 disabled:opacity-50">
                {pendiente ? 'Guardando…' : 'Rechazar vacaciones'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** El trabajador cancela su solicitud pendiente (no se borra: queda «Cancelada»). */
export function CancelarVacaciones({ id }: { id: string }) {
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pendiente}
        onClick={() => startTransition(async () => {
          const r = await cancelarVacaciones(id);
          setAviso(r.ok ? null : r.error ?? 'No se pudo cancelar.');
        })}
        className="min-h-9 px-1 font-label-md text-[13px] font-bold text-error hover:underline disabled:opacity-50"
      >
        {pendiente ? 'Cancelando…' : 'Cancelar solicitud'}
      </button>
      {aviso && <span role="alert" className="font-body-sm text-[12px] font-semibold text-error">{aviso}</span>}
    </span>
  );
}

/**
 * Fechas de la solicitud con el cálculo a la vista: cuántos días laborables
 * son y cuántos quedarán. Es solo una previsión: quien decide es la base de
 * datos (mismo cálculo, en dias_laborables y preparar_vacaciones).
 */
export function FechasVacaciones({
  hoy, festivos, derecho, ocupadosPorAnio,
}: { hoy: string; festivos: string[]; derecho: number; ocupadosPorAnio: Record<string, number> }) {
  const [inicio, setInicio] = useState(hoy);
  const [fin, setFin] = useState(hoy);
  const libres = new Set(festivos);

  let dias = 0;
  if (inicio && fin && fin >= inicio) {
    for (let d = new Date(`${inicio}T12:00:00Z`); d <= new Date(`${fin}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
      const dia = d.getUTCDay(); // 0 domingo, 6 sábado
      if (dia !== 0 && dia !== 6 && !libres.has(d.toISOString().slice(0, 10))) dias += 1;
    }
  }
  const anio = inicio.slice(0, 4);
  const quedan = derecho - (ocupadosPorAnio[anio] ?? 0);

  let texto = '';
  let problema = false;
  if (!inicio || !fin) texto = 'Elige las dos fechas.';
  else if (fin < inicio) { texto = 'La fecha de fin es anterior a la de inicio.'; problema = true; }
  else if (inicio < hoy) { texto = 'No se pueden pedir fechas pasadas.'; problema = true; }
  else if (fin.slice(0, 4) !== anio) { texto = 'No puede pasar de un año a otro: divídela en dos solicitudes.'; problema = true; }
  else if (dias === 0) { texto = 'En esas fechas no hay ningún día laborable.'; problema = true; }
  else if (dias > quedan) { texto = `Son ${dias} días laborables y en ${anio} solo quedan ${Math.max(0, quedan)}.`; problema = true; }
  else texto = `Son ${dias} ${dias === 1 ? 'día laborable' : 'días laborables'}. Te quedarán ${quedan - dias} de ${derecho} en ${anio}.`;

  return (
    <>
      <div className="grid grid-cols-1 gap-space-md">
        <div className="space-y-1">
          <label htmlFor="fecha_inicio" className="font-label-md text-[13px] font-bold text-primary">Desde *</label>
          <input id="fecha_inicio" name="fecha_inicio" type="date" required min={hoy} value={inicio}
            onChange={(e) => { setInicio(e.target.value); if (fin < e.target.value) setFin(e.target.value); }}
            className="w-full rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none focus:ring-2 focus:ring-brand-teal" />
        </div>
        <div className="space-y-1">
          <label htmlFor="fecha_fin" className="font-label-md text-[13px] font-bold text-primary">Hasta (incluido) *</label>
          <input id="fecha_fin" name="fecha_fin" type="date" required min={inicio || hoy} value={fin}
            onChange={(e) => setFin(e.target.value)}
            className="w-full rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none focus:ring-2 focus:ring-brand-teal" />
        </div>
      </div>
      <p aria-live="polite"
        className={`rounded-lg px-space-md py-space-sm font-body-sm text-[13px] font-semibold ${problema ? 'bg-error-container text-on-error-container' : 'bg-brand-emerald-tint text-on-secondary-fixed-variant'}`}>
        {problema ? '! ' : '✓ '}{texto}
      </p>
    </>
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


/** Botones de una fila de la plantilla del primer día: subir, bajar y activar. */
export function AccionesPlantilla({
  id, titulo, activa, fija, primera, ultima,
}: { id: string; titulo: string; activa: boolean; fija: boolean; primera: boolean; ultima: boolean }) {
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const ejecutar = (accion: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const r = await accion();
      setAviso(r.ok ? null : r.error ?? 'No se pudo guardar.');
    });
  const claseIcono = 'flex h-11 w-11 items-center justify-center rounded-lg text-primary hover:bg-surface-container-low disabled:opacity-30';

  return (
    <div className="flex flex-col items-end">
      <div className="flex items-center gap-1">
        <button type="button" className={claseIcono} disabled={pendiente || primera}
          aria-label={`Subir «${titulo}»`} onClick={() => ejecutar(() => moverTareaPlantilla(id, 'subir'))}>
          <span aria-hidden>↑</span>
        </button>
        <button type="button" className={claseIcono} disabled={pendiente || ultima}
          aria-label={`Bajar «${titulo}»`} onClick={() => ejecutar(() => moverTareaPlantilla(id, 'bajar'))}>
          <span aria-hidden>↓</span>
        </button>
        {/* Ancho fijo para que las flechas queden alineadas aunque no haya botones */}
        <span className="flex w-48 items-center justify-end gap-1">
          {fija ? (
            <span className="px-3 font-body-sm text-[12px] text-on-surface-variant">No se puede quitar</span>
          ) : (
            <>
              <button type="button" disabled={pendiente}
                onClick={() => ejecutar(() => activarTareaPlantilla(id, !activa))}
                className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low disabled:opacity-50">
                {activa ? 'Desactivar' : 'Activar'}
              </button>
              <BotonQuitar nombre={titulo} etiqueta="Eliminar" accion={() => eliminarTareaPlantilla(id)} />
            </>
          )}
        </span>
      </div>
      {aviso && <p role="alert" className="font-body-sm text-[12px] font-semibold text-error">{aviso}</p>}
    </div>
  );
}

/**
 * Botón «Quitar» con confirmación en dos pasos (ficha 6): primero pregunta
 * nombrando la tarea y después pide «Sí, quitar». `accion` es una server
 * action ya atada a su id (accion.bind(null, id)).
 */
export function BotonQuitar({
  nombre, accion, etiqueta = 'Quitar',
}: { nombre: string; accion: () => Promise<{ ok: boolean; error?: string }>; etiqueta?: string }) {
  const [pendiente, startTransition] = useTransition();
  const [preguntando, setPreguntando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!preguntando) {
    return (
      <button type="button" onClick={() => { setAviso(null); setPreguntando(true); }}
        className="min-h-11 shrink-0 rounded-lg px-3 font-label-md text-[13px] font-bold text-error hover:bg-error-container/50">
        {etiqueta}
      </button>
    );
  }
  return (
    <div role="group" aria-label={`Confirmar: ${etiqueta.toLowerCase()} «${nombre}»`} className="flex shrink-0 flex-col items-end gap-1">
      <span className="font-body-sm text-[12px] text-on-surface">¿{etiqueta} «{nombre}»?</span>
      <div className="flex gap-1">
        <button type="button" autoFocus disabled={pendiente} onClick={() => setPreguntando(false)}
          className="min-h-9 rounded-md bg-surface-container-highest px-3 font-label-md text-[12px] font-bold text-primary">
          No
        </button>
        <button type="button" disabled={pendiente}
          onClick={() => startTransition(async () => {
            const r = await accion();
            if (r.ok) setPreguntando(false);
            else setAviso(r.error ?? 'No se pudo quitar.');
          })}
          className="min-h-9 rounded-md bg-error px-3 font-label-md text-[12px] font-bold text-white disabled:opacity-50">
          {pendiente ? 'Quitando…' : `Sí, ${etiqueta.toLowerCase()}`}
        </button>
      </div>
      {aviso && <span role="alert" className="font-body-sm text-[12px] font-semibold text-error">{aviso}</span>}
    </div>
  );
}

/**
 * Si ya hay una evaluación de esa persona en ese trimestre, avisa y pide
 * confirmar la sustitución (ficha 6). Lee el empleado y el trimestre elegidos
 * en el mismo formulario. El servidor vuelve a comprobarlo.
 */
export function AvisoSustitucion({
  empleadoFijo, existentes,
}: { empleadoFijo?: string; existentes: Record<string, { puntuacion: number }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [clave, setClave] = useState('');

  useEffect(() => {
    const form = ref.current?.closest('form');
    if (!form) return;
    const leer = () => {
      const empleado = empleadoFijo ?? (form.elements.namedItem('empleado_id') as HTMLSelectElement | null)?.value ?? '';
      const periodo = (form.elements.namedItem('periodo') as HTMLSelectElement | null)?.value ?? '';
      setClave(`${empleado}|${periodo}`);
    };
    leer();
    form.addEventListener('change', leer);
    return () => form.removeEventListener('change', leer);
  }, [empleadoFijo]);

  const anterior = existentes[clave];
  const [anio, trimestre] = clave.split('|')[1]?.split('-') ?? [];
  return (
    <div ref={ref}>
      {anterior && (
        <div role="alert" className="rounded-lg bg-[#fdf3dc] px-space-md py-space-sm font-body-sm text-[13px] text-[#5c3d00]">
          <p className="font-bold">! Ya hay una evaluación del T{trimestre} {anio} (nota {anterior.puntuacion})</p>
          <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" name="confirmar_sustitucion" value="si" required className="h-5 w-5 shrink-0 accent-brand-teal" />
            <span>Sí, sustituirla. La anterior se guardará en el historial.</span>
          </label>
        </div>
      )}
    </div>
  );
}
