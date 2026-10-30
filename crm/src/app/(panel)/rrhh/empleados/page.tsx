import { randomUUID } from 'node:crypto';

import Link from 'next/link';

import { guardarEmpleado } from '@/app/actions/rrhh';
import { FormularioModal } from '@/components/FormularioModal';
import { Avatar, CamposEmpleado, Progreso } from '@/components/rrhh-ui';
import { CabeceraPagina, Chip, Tarjeta, Vacio } from '@/components/ui';
import { fechaCorta } from '@/lib/formato';
import { enlacesFirmados, estadoJornada, exigirAdminRrhh } from '@/lib/rrhh';
import { clienteSupabase } from '@/lib/sesion';
import type { Perfil } from '@/types/database';
import { nombreCompleto, type Empleado, type Fichaje, type TareaOnboarding } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

const FILTROS = [
  { clave: 'activo', etiqueta: 'Activos' },
  { clave: 'baja', etiqueta: 'De baja' },
  { clave: 'todos', etiqueta: 'Todos' },
] as const;

export default async function EmpleadosPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const supabase = await clienteSupabase();
  // El permiso se comprueba a la vez que salen las consultas (RLS ya las limita a RRHH)
  const sesionP = exigirAdminRrhh();
  sesionP.catch(() => {}); // si hay que redirigir, se relanza al esperarla más abajo
  const filtro = (await searchParams).estado ?? 'activo';

  let consulta = supabase.from('empleados').select('*').order('nombre');
  if (filtro === 'activo' || filtro === 'baja') consulta = consulta.eq('estado', filtro);

  const [empleadosRes, perfilesRes, tareasRes, fichajesRes] = await Promise.all([
    consulta,
    supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo'),
    supabase.from('tareas_onboarding').select('empleado_id, completada').limit(5000),
    supabase.from('fichajes').select('*').is('salida', null).limit(2000), // jornadas abiertas
  ]);
  await sesionP;

  const empleados = (empleadosRes.data ?? []) as Empleado[];
  const perfiles = (perfilesRes.data ?? []) as Perfil[];
  const tareas = (tareasRes.data ?? []) as Pick<TareaOnboarding, 'empleado_id' | 'completada'>[];
  const fichajes = (fichajesRes.data ?? []) as Fichaje[];
  const fotos = await enlacesFirmados(supabase, empleados.map((e) => e.foto_path));

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Empleados">
        <FormularioModal titulo="Nuevo empleado" etiquetaAbrir="Nuevo empleado" etiquetaGuardar="Crear ficha" accion={guardarEmpleado}>
          <CamposEmpleado id={randomUUID()} perfiles={perfiles} />
        </FormularioModal>
      </CabeceraPagina>

      <nav className="mb-space-lg flex flex-wrap gap-space-sm" aria-label="Filtrar empleados">
        {FILTROS.map((f) => (
          <Link
            key={f.clave}
            href={`/rrhh/empleados?estado=${f.clave}`}
            aria-current={filtro === f.clave ? 'page' : undefined}
            className={[
              'rounded-full px-4 py-1.5 font-label-md text-[13px] font-bold transition-colors',
              filtro === f.clave ? 'bg-primary-container text-on-primary' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high',
            ].join(' ')}
          >
            {f.etiqueta}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-3">
        {empleados.map((e) => {
          const propias = tareas.filter((t) => t.empleado_id === e.id);
          const dentro = estadoJornada(fichajes.filter((f) => f.empleado_id === e.id)).dentro;
          return (
            <Link key={e.id} href={`/rrhh/empleados/${e.id}`}>
              <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
                <div className="flex items-start gap-space-sm">
                  <Avatar nombre={nombreCompleto(e)} url={e.foto_path ? fotos.get(e.foto_path) : null} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-title-md text-title-md font-bold text-on-surface">{nombreCompleto(e)}</p>
                    <p className="truncate font-body-sm text-[13px] text-on-surface-variant">
                      {e.puesto}{e.departamento ? ` · ${e.departamento}` : ''}
                    </p>
                  </div>
                  {e.estado === 'baja' ? (
                    <Chip tono="bg-error-container text-on-error-container">De baja</Chip>
                  ) : dentro ? (
                    <Chip tono="bg-secondary/10 text-secondary">Trabajando</Chip>
                  ) : null}
                </div>
                <div className="mt-space-md space-y-1.5 border-t border-surface-container-high/60 pt-space-sm">
                  <p className="truncate font-body-sm text-[12px] text-secondary">{e.email_corporativo ?? 'Sin correo corporativo'}</p>
                  <p className="font-body-sm text-[11px] text-on-surface-variant">Alta: {fechaCorta(e.fecha_alta)}</p>
                  {propias.length > 0 && (
                    <div>
                      <p className="mb-0.5 font-body-sm text-[11px] text-on-surface-variant">Tareas del primer día</p>
                      <Progreso hechas={propias.filter((t) => t.completada).length} total={propias.length} />
                    </div>
                  )}
                </div>
              </Tarjeta>
            </Link>
          );
        })}
      </div>

      {empleados.length === 0 && (
        <Vacio>
          {filtro === 'baja' ? 'No hay nadie de baja.' : 'Todavía no hay empleados. Crea el primero o contrata a alguien desde Selección.'}
        </Vacio>
      )}
    </>
  );
}
