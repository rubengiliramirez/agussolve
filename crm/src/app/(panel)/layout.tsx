import { redirect } from 'next/navigation';

import { Sidebar } from '@/components/Sidebar';
import { sesionActual } from '@/lib/sesion';

/**
 * Región donde se ejecutan estas páginas.
 *
 * Cada carga hace varias consultas a Supabase, así que la distancia física
 * entre la función y la base de datos se paga en cada una. Si tu proyecto de
 * Supabase está en Europa (míralo en Project Settings → General → Region),
 * deja 'fra1' (Fráncfort). Si está en Estados Unidos, cámbialo a 'iad1'.
 *
 * Por defecto Vercel despliega en Washington: si tu base está en Europa,
 * cada consulta cruza el Atlántico dos veces.
 */
export const preferredRegion = ['fra1'];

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
