import type { ReactNode } from 'react';

/**
 * Tarjeta que envuelve cada gráfico: título, subtítulo y hueco a la derecha
 * para la leyenda o una acción. Los gráficos en sí están en graficos-crm.tsx
 * (Recharts) y su base común en chart.tsx.
 */
export function TarjetaGrafico({
  titulo, subtitulo, extra, children, className = '',
}: {
  titulo: string;
  subtitulo?: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1 lg:p-space-lg ${className}`}>
      <header className="mb-space-md flex flex-wrap items-start justify-between gap-space-sm">
        <div>
          <h2 className="font-title-md text-[16px] font-bold text-primary">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 font-body-sm text-[12px] text-on-surface-variant">{subtitulo}</p>}
        </div>
        {extra}
      </header>
      {children}
    </section>
  );
}
