import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { FichaEmpleado } from '@/components/FichaEmpleado';
import { SelectorModulo } from '@/components/SelectorModulo';
import { sesionRrhh } from '@/lib/rrhh';
import { clienteSupabase } from '@/lib/sesion';
import type { Empleado } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

export default async function FichaEmpleadoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await clienteSupabase();
  // La ficha se pide a la vez que se comprueba el permiso (RLS ya la limita)
  const empleadoP = supabase.from('empleados').select('*').eq('id', id).maybeSingle();
  const { admin, miEmpleado } = await sesionRrhh();

  // Un trabajador solo tiene su propia ficha, y la ve en "Mi espacio".
  if (!admin) {
    if (miEmpleado?.id === id) redirect('/rrhh');
    notFound();
  }

  const { data } = await empleadoP;
  if (!data) notFound();

  return (
    <>
      <div className="mb-space-sm flex flex-wrap items-center justify-between gap-space-sm">
        <Link href="/rrhh/empleados" className="font-label-md text-[13px] text-secondary hover:underline">
          ← Empleados
        </Link>
        <SelectorModulo />
      </div>
      <FichaEmpleado empleado={data as Empleado} />
    </>
  );
}
