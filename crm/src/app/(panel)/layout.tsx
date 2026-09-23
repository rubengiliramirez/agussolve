import { redirect } from 'next/navigation';

import { Sidebar } from '@/components/Sidebar';
import { sesionActual } from '@/lib/sesion';

/**
 * Layout de toda el área privada. El middleware ya bloquea el acceso sin
 * sesión; esto es la segunda comprobación y, sobre todo, lo que carga el
 * perfil que necesita la barra lateral.
 */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user, perfil } = await sesionActual();

  if (!user) redirect('/login');

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar
        nombre={perfil?.nombre_completo ?? user.email ?? 'Usuario'}
        email={user.email ?? ''}
      />
      <main className="min-w-0 flex-1 px-margin-mobile py-space-lg lg:px-space-xl">
        {children}
      </main>
    </div>
  );
}
