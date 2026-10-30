import { redirect } from 'next/navigation';

import { cerrarSesion } from '@/app/auth/actions';
import { SelectorModulo } from '@/components/SelectorModulo';
import { Sidebar } from '@/components/Sidebar';
import { claseBotonSec } from '@/components/ui';
import { sesionActual } from '@/lib/sesion';

/**
 * Región donde se ejecutan estas páginas.
 *
 * Cada carga hace varias consultas a Supabase, así que la distancia entre la
 * función y la base de datos se paga en cada una. El proyecto de Supabase está
 * en West EU (Irlanda, eu-west-1): la región de Vercel más cercana es Dublín
 * ('dub1'). La región de todo el proyecto se fija también en vercel.json.
 */
export const preferredRegion = ['dub1'];

/**
 * Estructura de la aplicación: una ventana fija con desplazamiento interno.
 *
 * `h-screen overflow-hidden` en el contenedor y `overflow-y-auto` en el área
 * de contenido. Así el documento nunca se desplaza —no hay barra de página—
 * y la barra lateral queda siempre a la vista sin necesidad de `sticky`.
 * La clase `sin-barra` oculta la barra del contenido manteniendo el scroll.
 */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user, perfil } = await sesionActual();

  if (!user) redirect('/login');

  // Cuenta sin perfil activo: puede haberse registrado, pero un admin aún no
  // le ha dado acceso. RLS ya le impide ver datos; aquí se le explica.
  if (!perfil?.activo) {
    return (
      <main className="flex h-screen items-center justify-center bg-background px-margin-mobile">
        <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest p-space-xl text-center shadow-flyout">
          <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
            Cuenta pendiente
          </p>
          <h1 className="mt-space-sm font-headline-md text-headline-md font-bold text-primary">
            Aún no tienes acceso al CRM
          </h1>
          <p className="mt-space-sm font-body-md text-body-md text-on-surface-variant">
            Has iniciado sesión como <strong>{user.email}</strong>, pero un administrador tiene
            que activar tu cuenta antes de que puedas ver los datos del equipo.
          </p>
          <form action={cerrarSesion} className="mt-space-lg">
            <button type="submit" className={claseBotonSec}>
              Cerrar sesión
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar
        nombre={perfil.nombre_completo ?? user.email ?? 'Usuario'}
        email={user.email ?? ''}
        rol={perfil.rol}
      />
      <main className="sin-barra min-w-0 flex-1 overflow-y-auto px-margin-mobile py-space-lg lg:px-space-xl">
        {/* Barra superior: selector de módulo arriba a la derecha */}
        {/* Solo enseña los módulos de su rol; con uno solo, no aparece. */}
        <SelectorModulo rol={perfil.rol} />
        {children}
      </main>
    </div>
  );
}
