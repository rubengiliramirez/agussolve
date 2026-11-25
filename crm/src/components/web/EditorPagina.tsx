'use client';

import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from 'react';

import {
  anadirSeccion, borrarSeccion, cambiarVisibilidadSeccion, guardarSeccion, ordenarSecciones,
} from '@/app/actions/web';
import { claseBoton, claseBotonSec } from '@/components/ui';
import { CamposSeccion, idCampo } from '@/components/web/FormularioSeccion';
import type { RecursoEditor } from '@/components/web/SelectorImagen';
import { VistaPrevia } from '@/components/web/VistaPrevia';
import { generarPagina } from '@/lib/web/generar';
import { resumenSeccion, SECCIONES, TIPOS_SECCION, validarContenido } from '@/lib/web/secciones';
import type { ImagenWeb, Instantanea } from '@/lib/web/tipos';
import type { SeccionWeb } from '@/types/web';

type Aviso = { tipo: 'ok' | 'error'; texto: string } | null;

/** Valor «estable» de un contenido para saber si hay cambios sin guardar. */
function huella(v: unknown): string {
  return JSON.stringify(v ?? {});
}

/**
 * Pantalla 4 del plan: editor de las secciones de una página.
 *
 *   · Izquierda: las secciones en orden (arrastrar o «Subir/Bajar»), con
 *     ocultar, borrar y «Añadir sección».
 *   · Centro: el formulario de la sección elegida, generado de su definición.
 *   · Derecha: la vista previa, que cambia mientras se escribe (sin guardar)
 *     y marca con un borde la sección que se edita.
 *
 * El orden, la visibilidad y el borrado se guardan al momento; el contenido,
 * con «Guardar sección» (la API valida, regla 5).
 */
export function EditorPagina({
  sitioId, paginaId, paginaTitulo, paginaRuta, seccionesIniciales, instantanea, recursosIniciales, puedeEditar,
}: {
  sitioId: string;
  paginaId: string;
  paginaTitulo: string;
  paginaRuta: string;
  seccionesIniciales: SeccionWeb[];
  instantanea: Instantanea;
  recursosIniciales: RecursoEditor[];
  puedeEditar: boolean;
}) {
  const [secciones, setSecciones] = useState(seccionesIniciales);
  const [recursos, setRecursos] = useState(recursosIniciales);
  const [elegida, setElegida] = useState<string | null>(seccionesIniciales[0]?.id ?? null);
  const [contenido, setContenido] = useState<Record<string, unknown>>(seccionesIniciales[0]?.contenido ?? {});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [intentado, setIntentado] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [avisoLista, setAvisoLista] = useState<Aviso>(null);
  const [cambioPendiente, setCambioPendiente] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const [catalogo, setCatalogo] = useState(false);
  const [arrastrada, setArrastrada] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const resumenErrores = useRef<HTMLDivElement>(null);

  const seccion = secciones.find((s) => s.id === elegida) ?? null;
  const definicion = seccion ? SECCIONES[seccion.tipo] : null;
  const sinGuardar = !!seccion && huella(contenido) !== huella(seccion.contenido);

  // Aviso del navegador si se cierra la pestaña con cambios sin guardar
  useEffect(() => {
    if (!sinGuardar) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sinGuardar]);

  // Tras el primer intento de guardar, los errores se recalculan mientras se escribe
  useEffect(() => {
    if (!intentado || !seccion) return;
    const v = validarContenido(seccion.tipo, contenido);
    setErrores(v.ok ? {} : v.errores);
  }, [contenido, intentado, seccion]);

  // Vista previa: se recalcula 250 ms después de dejar de escribir
  const [contenidoPrevia, setContenidoPrevia] = useState(contenido);
  useEffect(() => {
    const t = setTimeout(() => setContenidoPrevia(contenido), 250);
    return () => clearTimeout(t);
  }, [contenido]);

  const imagenes = useMemo<Record<string, ImagenWeb>>(
    () => Object.fromEntries(recursos.map((r) => [r.id, { url: r.url, alt: r.alt, ancho: r.ancho, alto: r.alto }])),
    [recursos],
  );

  const html = useMemo(() => {
    const inst: Instantanea = {
      ...instantanea,
      paginas: instantanea.paginas.map((p) => (p.id !== paginaId ? p : {
        ...p,
        secciones: secciones.filter((s) => s.visible).map((s) => ({
          id: s.id, tipo: s.tipo, contenido: s.id === elegida ? contenidoPrevia : s.contenido,
        })),
      })),
    };
    return generarPagina(inst, paginaRuta, { imagenes, modo: 'vista-previa', resaltar: elegida ?? undefined }) ?? '';
  }, [instantanea, paginaId, paginaRuta, secciones, elegida, contenidoPrevia, imagenes]);

  // ------------------------------------------------------------ Selección

  function seleccionar(id: string, forzar = false) {
    if (id === elegida) return;
    if (sinGuardar && !forzar) {
      setCambioPendiente(id);
      return;
    }
    const s = secciones.find((x) => x.id === id);
    setElegida(id);
    setContenido(s?.contenido ?? {});
    setContenidoPrevia(s?.contenido ?? {});
    setErrores({});
    setIntentado(false);
    setAviso(null);
    setCambioPendiente(null);
  }

  // -------------------------------------------------------------- Guardar

  function guardar(despues?: string) {
    if (!seccion) return;
    setIntentado(true);
    const v = validarContenido(seccion.tipo, contenido);
    if (!v.ok) {
      setErrores(v.errores);
      const n = Object.keys(v.errores).length;
      setAviso({ tipo: 'error', texto: n === 1 ? 'Hay un campo por revisar.' : `Hay ${n} campos por revisar.` });
      setCambioPendiente(null);
      requestAnimationFrame(() => resumenErrores.current?.focus());
      return;
    }
    const id = seccion.id;
    startTransition(async () => {
      const r = await guardarSeccion(id, v.contenido);
      if (!r.ok) {
        setErrores(r.errores ?? {});
        setAviso({ tipo: 'error', texto: r.error ?? 'No se pudo guardar.' });
        setCambioPendiente(null);
        return;
      }
      // Lo guardado es lo validado (sin campos vacíos): se toma como nuevo punto de partida
      setSecciones((lista) => lista.map((s) => (s.id === id ? { ...s, contenido: v.contenido } : s)));
      setContenido(v.contenido);
      setErrores({});
      setIntentado(false);
      setAviso({ tipo: 'ok', texto: r.mensaje ?? '✓ Sección guardada.' });
      if (despues) {
        const s = secciones.find((x) => x.id === despues);
        setElegida(despues);
        setContenido(s?.contenido ?? {});
        setContenidoPrevia(s?.contenido ?? {});
        setAviso(null);
        setCambioPendiente(null);
      }
    });
  }

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    guardar();
  }

  // ------------------------------------------------ Orden y visibilidad

  function guardarOrden(nueva: SeccionWeb[]) {
    const anterior = secciones;
    setSecciones(nueva);
    setAvisoLista(null);
    startTransition(async () => {
      const r = await ordenarSecciones(paginaId, nueva.map((s) => s.id));
      if (!r.ok) {
        setSecciones(anterior);
        setAvisoLista({ tipo: 'error', texto: r.error ?? 'No se pudo cambiar el orden.' });
      } else {
        setAvisoLista({ tipo: 'ok', texto: '✓ Orden guardado.' });
      }
    });
  }

  function mover(id: string, d: -1 | 1) {
    const i = secciones.findIndex((s) => s.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= secciones.length) return;
    const copia = [...secciones];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    guardarOrden(copia);
  }

  function soltarSobre(destino: string) {
    if (!arrastrada || arrastrada === destino) return setArrastrada(null);
    const copia = secciones.filter((s) => s.id !== arrastrada);
    const movida = secciones.find((s) => s.id === arrastrada)!;
    copia.splice(copia.findIndex((s) => s.id === destino) + (secciones.findIndex((s) => s.id === arrastrada) < secciones.findIndex((s) => s.id === destino) ? 1 : 0), 0, movida);
    setArrastrada(null);
    guardarOrden(copia);
  }

  function alternarVisible(s: SeccionWeb) {
    startTransition(async () => {
      const r = await cambiarVisibilidadSeccion(s.id, !s.visible);
      if (r.ok) setSecciones((lista) => lista.map((x) => (x.id === s.id ? { ...x, visible: !s.visible } : x)));
      setAvisoLista(r.ok ? { tipo: 'ok', texto: r.mensaje ?? '✓ Hecho.' } : { tipo: 'error', texto: r.error ?? 'No se pudo cambiar.' });
    });
  }

  function confirmarBorrado(id: string) {
    startTransition(async () => {
      const r = await borrarSeccion(id);
      setBorrando(null);
      if (!r.ok) return setAvisoLista({ tipo: 'error', texto: r.error ?? 'No se pudo borrar.' });
      const resto = secciones.filter((s) => s.id !== id);
      setSecciones(resto);
      setAvisoLista({ tipo: 'ok', texto: r.mensaje ?? '✓ Sección borrada.' });
      if (id === elegida) {
        const siguiente = resto[0] ?? null;
        setElegida(siguiente?.id ?? null);
        setContenido(siguiente?.contenido ?? {});
        setContenidoPrevia(siguiente?.contenido ?? {});
        setErrores({});
        setIntentado(false);
        setAviso(null);
      }
    });
  }

  function anadir(tipo: string) {
    if (sinGuardar) {
      setAvisoLista({ tipo: 'error', texto: 'Guarda o descarta los cambios de la sección abierta antes de añadir otra.' });
      return;
    }
    startTransition(async () => {
      const r = await anadirSeccion(paginaId, tipo, elegida);
      if (!r.ok || !r.seccion) return setAvisoLista({ tipo: 'error', texto: r.error ?? 'No se pudo añadir.' });
      const nueva = r.seccion;
      setSecciones((lista) => {
        const i = elegida ? lista.findIndex((s) => s.id === elegida) + 1 : lista.length;
        const copia = [...lista];
        copia.splice(i, 0, nueva);
        return copia;
      });
      setCatalogo(false);
      setElegida(nueva.id);
      setContenido(nueva.contenido);
      setContenidoPrevia(nueva.contenido);
      setErrores({});
      setIntentado(false);
      setAviso({ tipo: 'ok', texto: `✓ ${SECCIONES[nueva.tipo].etiqueta} añadida. Cambia los textos entre corchetes y guárdala.` });
      setAvisoLista(null);
    });
  }

  const nombreElegida = definicion ? definicion.etiqueta.toLowerCase() : '';
  const listaErrores = Object.entries(errores);
  const textoAviso = (a: NonNullable<Aviso>) => (
    <p role={a.tipo === 'ok' ? 'status' : 'alert'}
      className={`font-body-sm text-[13px] font-semibold ${a.tipo === 'ok' ? 'text-on-secondary-fixed-variant' : 'text-error'}`}>
      {a.tipo === 'error' ? '! ' : ''}{a.texto}
    </p>
  );

  return (
    <div className="grid grid-cols-1 gap-space-lg lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,17rem)_minmax(0,28rem)_minmax(0,1fr)]">
      {/* --------------------------------------------- Lista de secciones */}
      <section aria-labelledby="t-secciones" className="space-y-space-sm">
        <h2 id="t-secciones" className="font-title-md text-[15px] font-bold text-primary">Secciones de «{paginaTitulo}»</h2>
        {secciones.length === 0 && (
          <p className="font-body-sm text-[13px] text-on-surface-variant">Esta página no tiene secciones. Añade la primera.</p>
        )}
        <ol className="space-y-1">
          {secciones.map((s, i) => {
            const activa = s.id === elegida;
            return (
              <li key={s.id}
                draggable={puedeEditar && !pendiente}
                onDragStart={(e) => { setArrastrada(s.id); e.dataTransfer.effectAllowed = 'move'; }}
                onDragOver={(e) => { if (arrastrada) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); soltarSobre(s.id); }}
                onDragEnd={() => setArrastrada(null)}
                className={[
                  'rounded-lg p-2 ring-1',
                  activa ? 'bg-surface-container-highest ring-secondary' : 'bg-surface-container-lowest ring-surface-container-high',
                  arrastrada === s.id ? 'opacity-50' : '',
                  puedeEditar ? 'cursor-grab' : '',
                ].join(' ')}>
                <button type="button" onClick={() => seleccionar(s.id)} aria-current={activa ? 'true' : undefined}
                  className="block w-full rounded text-left">
                  <span className="block font-label-md text-[13px] font-bold text-primary">
                    {i + 1}. {SECCIONES[s.tipo].etiqueta}{!s.visible && <span className="ml-1 font-normal text-on-surface-variant">(oculta)</span>}
                  </span>
                  <span className="block truncate font-body-sm text-[12px] text-on-surface-variant">{resumenSeccion(s.tipo, s.contenido)}</span>
                </button>
                {puedeEditar && (
                  borrando === s.id ? (
                    <div role="group" aria-label="Confirmar borrado" className="mt-1 space-y-1">
                      <p className="font-body-sm text-[12px] font-semibold text-error">¿Borrar esta sección? No se puede deshacer.</p>
                      <div className="flex gap-1">
                        <button type="button" disabled={pendiente} onClick={() => confirmarBorrado(s.id)}
                          className="min-h-11 rounded-lg bg-error px-3 font-label-md text-[13px] font-bold text-on-error">Sí, borrar</button>
                        <button type="button" onClick={() => setBorrando(null)}
                          className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-primary hover:bg-surface-container-low">Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1 flex flex-wrap gap-0.5">
                      <button type="button" disabled={pendiente || i === 0} onClick={() => mover(s.id, -1)} aria-label={`Subir la sección ${i + 1}`}
                        className="min-h-11 min-w-11 rounded-lg font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low disabled:opacity-40">↑</button>
                      <button type="button" disabled={pendiente || i === secciones.length - 1} onClick={() => mover(s.id, 1)} aria-label={`Bajar la sección ${i + 1}`}
                        className="min-h-11 min-w-11 rounded-lg font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container-low disabled:opacity-40">↓</button>
                      <button type="button" disabled={pendiente} onClick={() => alternarVisible(s)}
                        aria-label={`${s.visible ? 'Ocultar' : 'Mostrar'} la sección ${i + 1}`}
                        className="min-h-11 rounded-lg px-2 font-label-md text-[12px] font-bold text-secondary hover:bg-surface-container-low">
                        {s.visible ? 'Ocultar' : 'Mostrar'}
                      </button>
                      <button type="button" disabled={pendiente} onClick={() => setBorrando(s.id)} aria-label={`Borrar la sección ${i + 1}`}
                        className="min-h-11 rounded-lg px-2 font-label-md text-[12px] font-bold text-error hover:bg-error-container">Borrar</button>
                    </div>
                  )
                )}
              </li>
            );
          })}
        </ol>
        {avisoLista && textoAviso(avisoLista)}
        {puedeEditar && (
          <div>
            <button type="button" onClick={() => setCatalogo((x) => !x)} aria-expanded={catalogo} aria-controls="catalogo-secciones"
              className={`${claseBotonSec} w-full`}>
              {catalogo ? 'Cerrar' : '+ Añadir sección'}
            </button>
            {catalogo && (
              <div id="catalogo-secciones" className="mt-space-sm space-y-1">
                <p className="font-body-sm text-[12px] text-on-surface-variant">
                  {elegida ? 'Se añade debajo de la sección elegida.' : 'Se añade al final.'}
                </p>
                <ul className="space-y-1">
                  {TIPOS_SECCION.map((t) => (
                    <li key={t}>
                      <button type="button" disabled={pendiente} onClick={() => anadir(t)}
                        className="block w-full rounded-lg bg-surface-container-low p-2 text-left hover:bg-surface-container-high disabled:opacity-60">
                        <span className="block font-label-md text-[13px] font-bold text-primary">{SECCIONES[t].etiqueta}</span>
                        <span className="block font-body-sm text-[12px] text-on-surface-variant">{SECCIONES[t].descripcion}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ------------------------------------------- Formulario de la sección */}
      <section aria-labelledby="t-formulario" className="min-w-0">
        {seccion && definicion ? (
          <form onSubmit={alEnviar} noValidate className="space-y-space-md">
            <div>
              <h2 id="t-formulario" className="font-title-md text-[15px] font-bold text-primary">Editar: {definicion.etiqueta}</h2>
              <p className="font-body-sm text-[12px] text-on-surface-variant">{definicion.descripcion}</p>
              {!seccion.visible && (
                <p className="mt-1 font-body-sm text-[12px] font-semibold text-on-surface">Está oculta: no sale en la vista previa ni en la web.</p>
              )}
            </div>

            {cambioPendiente && (
              <div role="alert" className="space-y-space-sm rounded-lg bg-surface-container-low p-space-md ring-1 ring-outline-variant">
                <p className="font-body-sm text-[13px] font-semibold text-on-surface">Tienes cambios sin guardar en esta {nombreElegida}.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={pendiente} onClick={() => guardar(cambioPendiente)} className={claseBoton}>Guardar y seguir</button>
                  <button type="button" onClick={() => seleccionar(cambioPendiente, true)} className={claseBotonSec}>Descartar cambios</button>
                  <button type="button" onClick={() => setCambioPendiente(null)}
                    className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-primary hover:bg-surface-container-low">Seguir editando</button>
                </div>
              </div>
            )}

            {listaErrores.length > 0 && (
              <div ref={resumenErrores} tabIndex={-1} role="alert"
                className="rounded-lg bg-error-container p-space-md font-body-sm text-[13px] text-on-error-container outline-none">
                <p className="font-bold">{listaErrores.length === 1 ? 'Revisa este campo:' : `Revisa estos ${listaErrores.length} campos:`}</p>
                <ul className="mt-1 list-disc pl-5">
                  {listaErrores.map(([ruta, msg]) => (
                    <li key={ruta}><a href={`#${idCampo(ruta === '_' ? '' : ruta)}`} className="underline">{msg}</a></li>
                  ))}
                </ul>
              </div>
            )}

            <fieldset disabled={!puedeEditar} className="min-w-0">
              <CamposSeccion
                campos={definicion.campos} valor={contenido} onChange={setContenido} errores={errores}
                recursos={recursos} sitioId={sitioId}
                onRecurso={(r) => setRecursos((lista) => (lista.some((x) => x.id === r.id) ? lista.map((x) => (x.id === r.id ? r : x)) : [r, ...lista]))}
              />
            </fieldset>

            {puedeEditar && (
              <div className="sticky bottom-0 flex flex-wrap items-center gap-space-md bg-surface py-space-sm">
                <button type="submit" disabled={pendiente} className={claseBoton}>{pendiente ? 'Guardando…' : 'Guardar sección'}</button>
                {sinGuardar && !pendiente && (
                  <button type="button" onClick={() => { setContenido(seccion.contenido); setErrores({}); setIntentado(false); setAviso(null); }}
                    className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-primary hover:bg-surface-container-low">
                    Deshacer cambios
                  </button>
                )}
                {aviso ? textoAviso(aviso) : sinGuardar && (
                  <p className="font-body-sm text-[12px] text-on-surface-variant">Cambios sin guardar.</p>
                )}
              </div>
            )}
          </form>
        ) : (
          <p id="t-formulario" className="font-body-sm text-[13px] text-on-surface-variant">Elige una sección de la lista para editarla.</p>
        )}
      </section>

      {/* ------------------------------------------------------ Vista previa */}
      <div className="lg:col-span-2 2xl:sticky 2xl:top-space-md 2xl:col-span-1 2xl:self-start">
        <VistaPrevia html={html} titulo={paginaTitulo} alto={720} desplazarA={elegida} />
      </div>
    </div>
  );
}
