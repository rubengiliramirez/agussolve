import { KanbanBoard } from '@/components/KanbanBoard';
import { NuevaOportunidad } from '@/components/NuevaOportunidad';
import { CabeceraPagina, Metrica } from '@/components/ui';
import { euros } from '@/lib/formato';
import { sesionActual } from '@/lib/sesion';
import {
  FASES_ABIERTAS, type OportunidadConRelaciones, type Perfil,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function PipelinePage() {
  const { supabase } = await sesionActual();

  const [oportunidadesRes, perfilesRes] = await Promise.all([
    supabase
      .from('oportunidades')
      .select('*, empresas:empresa_id(id,nombre,sector), contactos:contacto_id(id,nombre,apellidos,email,telefono), perfiles:asignado_a(id,nombre_completo)')
      .order('fecha_creacion', { ascending: false }),
    supabase.from('perfiles').select('*').eq('activo', true).order('nombre_completo'),
  ]);

  const oportunidades = (oportunidadesRes.data ?? []) as unknown as OportunidadConRelaciones[];
  const perfiles = (perfilesRes.data ?? []) as Perfil[];

  const abiertas = oportunidades.filter((o) => FASES_ABIERTAS.includes(o.estado));
  const valorAbierto = abiertas.reduce((s, o) => s + Number(o.valor_estimado ?? 0), 0);
  const prevision = abiertas.reduce((s, o) => s + Number(o.valor_ponderado ?? 0), 0);

  return (
    <>
      <CabeceraPagina sobretitulo="Embudo de ventas" titulo="Pipeline">
        <NuevaOportunidad perfiles={perfiles} />
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={String(abiertas.length)} etiqueta="Negocios abiertos" />
        <Metrica valor={euros(valorAbierto)} etiqueta="Valor en el embudo" acento="text-brand-teal" />
        <Metrica valor={euros(prevision)} etiqueta="Previsión ponderada" acento="text-brand-emerald" />
      </section>

      {oportunidadesRes.error && (
        <div className="mb-space-lg rounded-xl bg-error-container p-space-md text-on-error-container">
          <p className="font-title-md text-title-md font-bold">No se pudo cargar el pipeline</p>
          <p className="mt-1 font-body-sm text-body-sm">{oportunidadesRes.error.message}</p>
        </div>
      )}

      <KanbanBoard oportunidadesIniciales={oportunidades} />
    </>
  );
}
