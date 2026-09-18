import { KanbanBoard } from '@/components/KanbanBoard';
import { MetricsBento } from '@/components/MetricsBento';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Oportunidad } from '@/types/database';

// Los leads cambian constantemente: nada de caché estática.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function DashboardPage() {
  const supabase = createSupabaseServerClient();

  // Lectura en el SERVIDOR. La sesión viaja en cookies, así que RLS aplica
  // la policy `crm_puede_leer` (solo `authenticated`).
  const { data, error } = await supabase
    .from('oportunidades')
    .select('*')
    .order('fecha_creacion', { ascending: false });

  const oportunidades: Oportunidad[] = data ?? [];

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-canvas px-margin-mobile py-space-lg lg:px-margin">
        {/* ---------------------------------------------------- Cabecera */}
        <header className="mb-space-lg flex flex-col gap-space-md">
          <div className="flex flex-wrap items-center justify-between gap-space-md">
            <div>
              <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
                Pipeline Comercial
              </p>
              <h1 className="mt-1 font-headline-lg text-headline-lg-mobile font-bold tracking-tight text-primary lg:text-headline-lg">
                Oportunidades
              </h1>
            </div>

            <div className="flex items-center gap-space-sm">
              <span className="inline-flex items-center gap-2 rounded-full bg-brand-emerald-tint px-3 py-1.5 font-label-sm text-label-sm font-bold uppercase text-brand-emerald ring-1 ring-brand-emerald/25">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald" />
                Sincronizado con la landing
              </span>
            </div>
          </div>

          <MetricsBento oportunidades={oportunidades} />
        </header>

        {/* ------------------------------------------------ Estado error */}
        {error && (
          <div className="mb-space-lg rounded-xl bg-error-container p-space-md text-on-error-container">
            <p className="font-title-md text-title-md font-bold">
              No se han podido cargar las oportunidades
            </p>
            <p className="mt-1 font-body-sm text-body-sm">
              {error.message}. Revisa que la tabla exista y que las policies de RLS permitan
              <code className="mx-1 rounded bg-on-error-container/10 px-1">select</code>
              al rol <code className="rounded bg-on-error-container/10 px-1">authenticated</code>.
            </p>
          </div>
        )}

        {/* ------------------------------------------------------ Tablero */}
        <KanbanBoard oportunidadesIniciales={oportunidades} />
      </div>
    </div>
  );
}
