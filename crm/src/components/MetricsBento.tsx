import type { Oportunidad } from '@/types/database';

interface Props {
  oportunidades: Oportunidad[];
}

/** Bento de 3 métricas, según DESIGN.md > "Enterprise Metric Display". */
export function MetricsBento({ oportunidades }: Props) {
  const total = oportunidades.length;
  const nuevos = oportunidades.filter((o) => o.estado === 'nuevo_lead').length;
  const ganados = oportunidades.filter((o) => o.estado === 'cerrado_ganado').length;
  const conversion = total > 0 ? Math.round((ganados / total) * 100) : 0;

  const metricas = [
    { valor: String(total), etiqueta: 'Oportunidades totales', acento: 'text-primary' },
    { valor: String(nuevos), etiqueta: 'Leads sin contactar', acento: 'text-brand-teal' },
    { valor: `${conversion}%`, etiqueta: 'Tasa de conversión', acento: 'text-brand-emerald' },
  ];

  return (
    <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
      {metricas.map((m) => (
        <div
          key={m.etiqueta}
          className="rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1"
        >
          <p className={`font-headline-md text-headline-md font-bold tracking-tight ${m.acento}`}>
            {m.valor}
          </p>
          <p className="mt-1 font-label-sm text-label-sm font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
            {m.etiqueta}
          </p>
        </div>
      ))}
    </div>
  );
}
