'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { iniciarSesion, type EstadoLogin } from '@/app/auth/actions';

const ESTADO_INICIAL: EstadoLogin = {};

function BotonEnviar() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-lg bg-brand-navy px-6 py-3.5 font-label-md text-label-md font-bold text-on-primary shadow-tier-1 transition-all hover:-translate-y-px hover:bg-brand-navy-hover disabled:translate-y-0 disabled:opacity-60"
    >
      {pending ? 'Verificando…' : 'Acceder al CRM'}
    </button>
  );
}

export default function LoginPage() {
  const [estado, accion] = useFormState(iniciarSesion, ESTADO_INICIAL);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-surface to-surface-container-low px-margin-mobile">
      <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest p-space-xl shadow-flyout">
        <div className="mb-space-lg">
          <span className="font-headline-sm text-headline-sm font-bold tracking-tight text-primary">
            Agus<span className="text-secondary">Solve</span>
          </span>
          <h1 className="mt-space-md font-headline-md text-headline-md font-bold tracking-tight text-primary">
            Acceso al CRM
          </h1>
          <p className="mt-1 font-body-md text-body-md text-on-surface-variant">
            Área privada del equipo comercial.
          </p>
        </div>

        <form action={accion} className="space-y-space-md">
          <div className="space-y-1.5">
            <label htmlFor="email" className="font-label-md text-label-md font-bold text-primary">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="ventas@agussolve.com"
              className="w-full rounded-lg bg-surface-container-low px-4 py-3 font-body-md text-body-md text-on-surface outline-none transition-all placeholder:text-outline focus:bg-surface-container-lowest focus:ring-[3px] focus:ring-brand-teal/15"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="font-label-md text-label-md font-bold text-primary">
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="w-full rounded-lg bg-surface-container-low px-4 py-3 font-body-md text-body-md text-on-surface outline-none transition-all focus:bg-surface-container-lowest focus:ring-[3px] focus:ring-brand-teal/15"
            />
          </div>

          {estado.error && (
            <p
              role="alert"
              className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-body-sm font-semibold text-on-error-container"
            >
              {estado.error}
            </p>
          )}

          <BotonEnviar />
        </form>

        <p className="mt-space-lg font-body-sm text-body-sm text-on-surface-variant">
          Los usuarios se crean desde Supabase · Authentication · Users. No hay registro público.
        </p>
      </div>
    </main>
  );
}
