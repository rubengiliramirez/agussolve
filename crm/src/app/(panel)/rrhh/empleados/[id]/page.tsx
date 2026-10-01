import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { FichaEmpleado } from '@/components/FichaEmpleado';
import { sesionRrhh } from '@/lib/rrhh';
import type { Empleado } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

export default async function FichaEmpleadoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, admin, miEmpleado } = await sesionRrhh();

  // Un trabajador solo tiene su propia ficha, y la ve en "Mi espacio".
  if (!admin) {
    if (miEmpleado?.id === id) redirect('/rrhh');
    notFound();
  }

  const { data } = await supabase.from('empleados').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();

  return (
    <>
      <Link href="/rrhh/empleados" className="mb-space-sm inline-block font-label-md text-[13px] text-secondary hover:underline">
        ← Empleados
      </Link>
      <FichaEmpleado empleado={data as Empleado} />
    </>
  );
}
