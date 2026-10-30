import Link from 'next/link';

import { guardarTarea } from '@/app/actions/crm';
import { CamposTarea } from '@/components/CamposTarea';
import { FormularioModal } from '@/components/FormularioModal';
import { ListaTareas } from '@/components/ListaTareas';
import { CabeceraPagina, Metrica, TituloSeccion } from '@/components/ui';
import { finDeHoyMadrid } from '@/lib/formato';
import { clienteSupabase, comprobar, sesionActual } from '@/lib/sesion';
import type { Perfil, TareaConRelaciones } from '@/types/database';

export const dynamic = 'force-dynamic';

const FILTROS = [
  { clave: 'pendientes', etiqueta: 'Pendientes' },
  { clave: 'hoy',        etiqueta: 'Hoy' },
  { clave: 'vencidas',   etiqueta: 'Vencidas' },
  { clave: 'mias',       etiqueta: 'Asignadas a mí' },
  { clave: 'todas',      etiqueta: 'Todas' },
] as const;

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string }>;
}) {
  const supabase = await clienteSupabase();
  // El perfil (solo para lo que se enseña) se resuelve a la vez que las consultas
  const sesionP = sesionActual();
  const filtro = (await searchParams).filtro ?? 'pendientes';

  // Pendientes siempre; completadas y canceladas, solo las de los últimos 60 días.
  const hace60Dias = new Date(Date.now() - 60 * 86400000).toISOString();

  const [tareasRes, perfilesRes] = await Promise.all([
    supabase
      .from('tareas')
      .select('*, perfiles:asignado_a(id,nombre_completo), oportunidades:oportunidad_id(id,titulo,empresa), contactos:contacto_id(id,nombre,email)')
      .or(`estado.eq.pendiente,fecha_vencimiento.gte."${hace60Dias}"`)
      .order('fecha_vencimiento', { ascending: true })
      .limit(1000),
    supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo'),
  ]);
  const { perfil } = await sesionP;

  const todas = comprobar(tareasRes, 'las tareas') as TareaConRelaciones[];
  const perfiles = (perfilesRes.data ?? []) as Perfil[];

  const ahora = new Date();
  const finDeHoy = new Date(finDeHoyMadrid());

  const pendientes = todas.filter((t) => t.estado === 'pendiente');
  const vencidas = pendientes.filter((t) => new Date(t.fecha_vencimiento) < ahora);
  const deHoy = pendientes.filter((t) => new Date(t.fecha_vencimiento) <= finDeHoy);
  const mias = pendientes.filter((t) => t.asignado_a === perfil?.id);

  const visibles =
    filtro === 'todas' ? todas
      : filtro === 'hoy' ? deHoy
      : filtro === 'vencidas' ? vencidas
      : filtro === 'mias' ? mias
      : pendientes;

  return (
    <>
      <CabeceraPagina sobretitulo="Organización del equipo" titulo="Agenda">
        <div className="flex gap-space-sm">
          <a
            href="/api/agenda.ics"
            className="rounded-lg bg-surface-container-highest px-4 py-2.5 font-label-md text-[14px] font-bold text-primary transition-colors hover:bg-surface-container-high"
          >
            Exportar a calendario
          </a>
          <FormularioModal
            titulo="Nueva tarea"
            etiquetaAbrir="Nueva tarea"
            etiquetaGuardar="Crear tarea"
            accion={guardarTarea}
          >
            <CamposTarea perfiles={perfiles} />
          </FormularioModal>
        </div>
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <Metrica valor={String(pendientes.length)} etiqueta="Pendientes" />
        <Metrica valor={String(deHoy.length)} etiqueta="Para hoy" acento="text-brand-teal" />
        <Metrica valor={String(vencidas.length)} etiqueta="Vencidas" acento={vencidas.length ? 'text-error' : 'text-primary'} />
        <Metrica valor={String(mias.length)} etiqueta="Asignadas a mí" acento="text-brand-emerald" />
      </section>

      <nav className="mb-space-lg flex flex-wrap gap-space-sm">
        {FILTROS.map((f) => (
          <Link
            key={f.clave}
            href={`/agenda?filtro=${f.clave}`}
            className={[
              'rounded-full px-4 py-1.5 font-label-md text-[13px] font-bold transition-colors',
              filtro === f.clave
                ? 'bg-primary-container text-on-primary'
                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high',
            ].join(' ')}
          >
            {f.etiqueta}
          </Link>
        ))}
      </nav>

      <TituloSeccion>
        {FILTROS.find((f) => f.clave === filtro)?.etiqueta ?? 'Tareas'} ({visibles.length})
      </TituloSeccion>

      <ListaTareas tareas={visibles} />

      <p className="mt-space-lg font-body-sm text-[12px] text-on-surface-variant/70">
        El botón de exportar genera un archivo .ics con las tareas pendientes. Se abre
        directamente en Google Calendar, Outlook o Apple Calendario.
      </p>
    </>
  );
}
