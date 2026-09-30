'use client';

import { useState, useTransition } from 'react';

import { alternarRegla } from '@/app/actions/crm';

/** Interruptor para activar o pausar una regla de automatización. */
export function InterruptorRegla({
  id, activa, bloqueado = false,
}: { id: string; activa: boolean; bloqueado?: boolean }) {
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={activa}
      disabled={pendiente || bloqueado}
      title={bloqueado ? 'Solo un administrador puede activar o pausar reglas' : aviso ?? undefined}
      onClick={() =>
        startTransition(async () => {
          const r = await alternarRegla(id, !activa);
          setAviso(r.ok ? null : r.error ?? 'No se pudo cambiar.');
        })
      }
      className={[
        'inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 font-label-md text-[12px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        aviso ? 'ring-2 ring-error' : '',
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
