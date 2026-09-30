'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

import {
  cambiarContrasena, iniciarSesion, solicitarRecuperacion, type EstadoFormulario,
} from '@/app/auth/actions';

const INICIAL: EstadoFormulario = {};

const claseCampo =
  'w-full rounded-lg bg-surface-container-low px-4 py-3 font-body-md text-body-md text-on-surface outline-none transition-all placeholder:text-outline focus:bg-surface-container-lowest focus:ring-[3px] focus:ring-brand-teal/15';

/** Tarjeta centrada común a login, recuperación y nueva contraseña. */
export function PantallaAcceso({
  titulo, subtitulo, children,
}: { titulo: string; subtitulo: string; children: ReactNode }) {
  return (
    // El body tiene overflow:hidden (lo necesita el panel), así que esta
    // pantalla lleva su propio scroll para no cortarse en móviles pequeños.
    <main className="h-screen overflow-y-auto bg-gradient-to-b from-surface to-surface-container-low px-margin-mobile">
      <div className="flex min-h-full items-center justify-center py-space-xl">
      <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest p-space-xl shadow-flyout">
        <div className="mb-space-lg">
          <span className="font-headline-sm text-headline-sm font-bold tracking-tight text-primary">
            Agus<span className="text-secondary">Solve</span>
          </span>
          <h1 className="mt-space-md font-headline-md text-headline-md font-bold tracking-tight text-primary">
            {titulo}
          </h1>
          <p className="mt-1 font-body-md text-body-md text-on-surface-variant">{subtitulo}</p>
        </div>
        {children}
      </div>
      </div>
    </main>
  );
}

function Boton({ texto, textoPendiente }: { texto: string; textoPendiente: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-lg bg-brand-navy px-6 py-3.5 font-label-md text-label-md font-bold text-on-primary shadow-tier-1 transition-all hover:-translate-y-px hover:bg-brand-navy-hover disabled:translate-y-0 disabled:opacity-60"
    >
      {pending ? textoPendiente : texto}
    </button>
  );
}

function Avisos({ estado }: { estado: EstadoFormulario }) {
  return (
    <>
      {estado.error && (
        <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-body-sm font-semibold text-on-error-container">
          {estado.error}
        </p>
      )}
      {estado.mensaje && (
        <p role="status" className="rounded-lg bg-brand-emerald-tint px-space-md py-space-sm font-body-sm text-body-sm font-semibold text-on-secondary-fixed-variant">
          {estado.mensaje}
        </p>
      )}
    </>
  );
}

function Etiqueta({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="font-label-md text-label-md font-bold text-primary">
      {children}
    </label>
  );
}

export function FormularioLogin({ redirect }: { redirect?: string }) {
  const [estado, accion] = useActionState(iniciarSesion, INICIAL);

  return (
    <form action={accion} className="space-y-space-md">
      <input type="hidden" name="redirect" value={redirect ?? '/'} />

      <div className="space-y-1.5">
        <Etiqueta htmlFor="email">Email</Etiqueta>
        <input id="email" name="email" type="email" required autoComplete="email" className={claseCampo} />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Etiqueta htmlFor="password">Contraseña</Etiqueta>
          <Link href="/recuperar" className="font-body-sm text-[13px] font-semibold text-secondary hover:underline">
            ¿Has olvidado tu contraseña?
          </Link>
        </div>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={claseCampo} />
      </div>

      <Avisos estado={estado} />
      <Boton texto="Acceder al CRM" textoPendiente="Verificando…" />
    </form>
  );
}

export function FormularioRecuperar({ enlaceCaducado }: { enlaceCaducado: boolean }) {
  const [estado, accion] = useActionState(solicitarRecuperacion, INICIAL);

  return (
    <form action={accion} className="space-y-space-md">
      {enlaceCaducado && !estado.mensaje && (
        <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-body-sm font-semibold text-on-error-container">
          El enlace no es válido o ha caducado. Pide uno nuevo.
        </p>
      )}

      <div className="space-y-1.5">
        <Etiqueta htmlFor="email">Email de tu cuenta</Etiqueta>
        <input id="email" name="email" type="email" required autoComplete="email" className={claseCampo} />
      </div>

      <Avisos estado={estado} />
      <Boton texto="Enviar enlace" textoPendiente="Enviando…" />

      <p className="text-center font-body-sm text-[13px]">
        <Link href="/login" className="font-semibold text-secondary hover:underline">
          Volver al acceso
        </Link>
      </p>
    </form>
  );
}

export function FormularioNuevaContrasena() {
  const [estado, accion] = useActionState(cambiarContrasena, INICIAL);

  if (estado.mensaje) {
    return (
      <div className="space-y-space-md">
        <Avisos estado={estado} />
        <Link
          href="/"
          className="block w-full rounded-lg bg-brand-navy px-6 py-3.5 text-center font-label-md text-label-md font-bold text-on-primary shadow-tier-1"
        >
          Ir al CRM
        </Link>
      </div>
    );
  }

  return (
    <form action={accion} className="space-y-space-md">
      <div className="space-y-1.5">
        <Etiqueta htmlFor="password">Contraseña nueva</Etiqueta>
        <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className={claseCampo} />
        <p className="font-body-sm text-[12px] text-on-surface-variant">Mínimo 10 caracteres.</p>
      </div>

      <div className="space-y-1.5">
        <Etiqueta htmlFor="password2">Repítela</Etiqueta>
        <input id="password2" name="password2" type="password" required minLength={10} autoComplete="new-password" className={claseCampo} />
      </div>

      <Avisos estado={estado} />
      <Boton texto="Guardar contraseña" textoPendiente="Guardando…" />
    </form>
  );
}
