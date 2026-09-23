'use client';

import { useTransition } from 'react';

import { alternarRegla } from '@/app/actions/crm';

/** Interruptor para activar o pausar una regla de automatización. */
export function InterruptorRegla({ id, activa }: { id: string; activa: boolean }) {
  const [pendiente, startTransition] = useTransition();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={activa}
      disabled={pendiente}
      onClick={() =>
        startTransition(async () => {
          await alternarRegla(id, !activa);
        })
      }
      className={[
        'inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 font-label-md text-[12px] font-bold transition-colors disabled:opacity-50',
        activa
          ? 'bg-brand-emerald-tint text-brand-emerald'
          : 'bg-surface-container text-on-surface-variant',
      ].join(' ')}
    >
      <span
        className={`h-2 w-2 rounded-full ${activa ? 'bg-brand-emerald' : 'bg-outline'}`}
        aria-hidden
      />
      {activa ? 'Activa' : 'Pausada'}
    </button>
  );
}
