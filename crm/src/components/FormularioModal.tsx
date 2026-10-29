'use client';

import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { CredencialesAcceso } from '@/components/CredencialesAcceso';
import { claseBoton, claseBotonSec } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';

interface Props {
  titulo: string;
  etiquetaAbrir: string;
  etiquetaGuardar?: string;
  accion: (formData: FormData) => Promise<Resultado>;
  children: ReactNode;
  variante?: 'principal' | 'secundario';
}

/**
 * Modal genérico con formulario. Reutilizado por contactos, empresas y
 * tareas para no repetir el mismo esqueleto cuatro veces.
 *
 * Los campos llegan como `children` desde el Server Component que lo usa,
 * así el modal no necesita saber nada del modelo de datos.
 */
export function FormularioModal({
  titulo, etiquetaAbrir, etiquetaGuardar = 'Guardar',
  accion, children, variante = 'principal',
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // Si la acción devuelve credenciales (cuenta creada), se enseñan en el mismo cuadro.
  const [tras, setTras] = useState<Resultado | null>(null);
  const [pendiente, startTransition] = useTransition();
  const idTitulo = useId();
  const dialogo = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);

  function abrir() {
    // Si se abre desde «Más acciones», el menú se cierra para no quedar detrás
    const menu = disparador.current?.closest('details');
    if (menu) menu.open = false;
    setAbierto(true);
  }

  function cerrar() {
    setAbierto(false);
    setAviso(null);
    setTras(null);
  }

  /**
   * Se envía con onSubmit (y no con <form action>) a propósito: con action,
   * React vacía el formulario al terminar, y si había un error el usuario
   * perdía lo escrito (ficha 4: el error se corrige, no se vuelve a teclear).
   */
  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    startTransition(async () => { await enviar(datos); });
  }

  async function enviar(formData: FormData) {
    const resultado = await accion(formData);
    if (resultado.ok && (resultado.credenciales || resultado.aviso || resultado.href)) {
      setTras(resultado);
    } else if (resultado.ok) {
      cerrar();
    } else {
      setAviso(resultado.error ?? 'No se pudo guardar.');
    }
  }

  // Accesibilidad del diálogo: foco al primer campo al abrir, Escape para
  // cerrar, el tabulador no se escapa al contenido de detrás y, al cerrar,
  // el foco vuelve al botón que lo abrió.
  useEffect(() => {
    if (!abierto) return;
    const nodo = dialogo.current;
    const boton = disparador.current;
    const enfocables = () =>
      Array.from(
        nodo?.querySelectorAll<HTMLElement>(
          'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href]',
        ) ?? [],
      );

    enfocables()[0]?.focus();

    function alPulsar(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar();
        return;
      }
      if (e.key !== 'Tab') return;
      const lista = enfocables();
      if (lista.length === 0) return;
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    }

    document.addEventListener('keydown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      // El foco vuelve al botón que lo abrió (o al menú, si el botón quedó oculto dentro)
      const menu = boton?.closest('details');
      if (menu && !menu.open) menu.querySelector('summary')?.focus();
      else boton?.focus();
    };
  }, [abierto]);

  return (
    <>
      <button
        ref={disparador}
        type="button"
        onClick={abrir}
        aria-haspopup="dialog"
        className={variante === 'principal' ? claseBoton : claseBotonSec}
      >
        {etiquetaAbrir}
      </button>

      {abierto && createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inverse-surface/40 p-space-md">
          <div
            ref={dialogo}
            role="dialog"
            aria-modal="true"
            aria-labelledby={idTitulo}
            className="my-space-xl w-full max-w-2xl rounded-2xl bg-surface-container-lowest p-space-lg text-left shadow-flyout"
          >
            <h2 id={idTitulo} className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">
              {titulo}
            </h2>

            {tras ? (
              <CredencialesAcceso
                correo={tras.credenciales?.correo}
                contrasena={tras.credenciales?.contrasena}
                aviso={tras.aviso}
                mensaje={tras.mensaje}
                href={tras.href}
                textoHref={tras.textoHref}
                onCerrar={cerrar}
              />
            ) : (
              <form onSubmit={alEnviar} className="space-y-space-md">
                {children}

                {aviso && (
                  <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
                    {aviso}
                  </p>
                )}

                <div className="flex justify-end gap-space-sm">
                  <button type="button" onClick={cerrar} className={claseBotonSec}>
                    Cancelar
                  </button>
                  <button type="submit" disabled={pendiente} className={claseBoton}>
                    {pendiente ? 'Guardando…' : etiquetaGuardar}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
