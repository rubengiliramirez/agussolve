'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { cerrarSesion } from '@/app/auth/actions';
import { iniciales } from '@/lib/formato';

const SECCIONES = [
  { href: '/',                 titulo: 'Resumen',          descripcion: 'Tu día de un vistazo' },
  { href: '/pipeline',         titulo: 'Pipeline',         descripcion: 'Embudo de ventas' },
  { href: '/contactos',        titulo: 'Contactos',        descripcion: 'Personas y su historial' },
  { href: '/empresas',         titulo: 'Empresas',         descripcion: 'Cuentas de cliente' },
  { href: '/agenda',           titulo: 'Agenda',           descripcion: 'Tareas y seguimientos' },
  { href: '/informes',         titulo: 'Informes',         descripcion: 'Métricas y previsión' },
  { href: '/automatizaciones', titulo: 'Automatizaciones', descripcion: 'Reglas y plantillas' },
] as const;

interface Props {
  nombre: string;
  email: string;
}

export function Sidebar({ nombre, email }: Props) {
  const ruta = usePathname();
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [destino, setDestino] = useState<string | null>(null);

  const activa = (href: string) => (href === '/' ? ruta === '/' : ruta.startsWith(href));

  /**
   * Navegación con estado de carga. El `loading.tsx` ya cubre el área de
   * contenido, pero el enlace pulsado necesita responder en el mismo
   * instante: si no, parece que el clic se ha perdido y el usuario vuelve
   * a pulsar.
   */
  function navegar(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    // Respeta ctrl+clic, cmd+clic y clic central: abrir en pestaña nueva.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (activa(href)) return;

    setDestino(href);
    startTransition(() => router.push(href));
  }

  return (
    <aside className="flex shrink-0 flex-col gap-space-lg border-r border-surface-container-high bg-surface-container-lowest px-space-md py-space-lg lg:w-64">
      <Link href="/" className="px-space-sm">
        <span className="font-headline-sm text-headline-sm font-bold tracking-tight text-primary">
          Agus<span className="text-secondary">Solve</span>
        </span>
        <p className="font-label-sm text-[10px] uppercase tracking-[0.08em] text-on-surface-variant">
          CRM de ventas
        </p>
      </Link>

      <nav className="flex flex-1 flex-col gap-1">
        {SECCIONES.map((seccion) => {
          const esActiva = activa(seccion.href);
          const cargando = pendiente && destino === seccion.href;

          return (
            <Link
              key={seccion.href}
              href={seccion.href}
              prefetch
              onClick={(e) => navegar(e, seccion.href)}
              aria-current={esActiva ? 'page' : undefined}
              className={[
                'relative rounded-lg px-space-sm py-2 transition-colors',
                esActiva || cargando
                  ? 'bg-primary-container text-on-primary'
                  : 'text-on-surface-variant hover:bg-surface-container-low hover:text-primary',
              ].join(' ')}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="block font-label-md text-[14px] font-bold">{seccion.titulo}</span>
                {cargando && (
                  <span
                    className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-primary-fixed-dim border-t-transparent"
                    aria-hidden
                  />
                )}
              </span>
              <span
                className={`block font-body-sm text-[11px] ${
                  esActiva || cargando ? 'text-primary-fixed-dim' : 'text-on-surface-variant/70'
                }`}
              >
                {seccion.descripcion}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-surface-container-high pt-space-md">
        <div className="mb-space-sm flex items-center gap-space-sm px-space-sm">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-on-secondary">
            {iniciales(nombre)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-label-md text-[13px] font-bold text-primary">{nombre}</p>
            <p className="truncate font-body-sm text-[11px] text-on-surface-variant">{email}</p>
          </div>
        </div>

        <form action={cerrarSesion}>
          <button
            type="submit"
            className="w-full rounded-lg px-space-sm py-2 text-left font-label-md text-[13px] font-semibold text-on-surface-variant transition-colors hover:bg-error-container hover:text-on-error-container"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </aside>
  );
}
