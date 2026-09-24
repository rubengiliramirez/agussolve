import { redirect } from 'next/navigation';

import { Sidebar } from '@/components/Sidebar';
import { sesionActual } from '@/lib/sesion';

/**
 * Región donde se ejecutan estas páginas.
 *
 * Cada carga hace varias consultas a Supabase, así que la distancia entre la
 * función y la base de datos se paga en cada una. Si tu proyecto de Supabase
 * está en Europa (Project Settings → General → Region), deja 'fra1'; si está
 * en Estados Unidos, cámbialo a 'iad1'.
 */
export const preferredRegion = ['fra1'];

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

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar
        nombre={perfil?.nombre_completo ?? user.email ?? 'Usuario'}
        email={user.email ?? ''}
      />
      <main className="sin-barra min-w-0 flex-1 overflow-y-auto px-margin-mobile py-space-lg lg:px-space-xl">
        {children}
      </main>
    </div>
  );
}
