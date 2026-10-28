'use client';

import { useState, useTransition } from 'react';

import { gestionarMiembro } from '@/app/actions/crm';
import { ETIQUETAS_ROL } from '@/lib/roles';
import type { RolUsuario } from '@/types/database';

/** Controles de admin para dar acceso y cambiar el rol de un miembro. */
export function GestionMiembro({
  id, activo, rol,
}: { id: string; activo: boolean; rol: RolUsuario }) {
  const [pendiente, startTransition] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);

  const aplicar = (cambios: { activo?: boolean; rol?: RolUsuario }) =>
    startTransition(async () => {
      const r = await gestionarMiembro(id, cambios);
      setAviso(r.ok ? null : r.error ?? 'No se pudo guardar.');
    });

  return (
    <div className="flex flex-wrap items-center gap-space-sm">
      <label className="sr-only" htmlFor={`rol-${id}`}>Rol</label>
      <select
        id={`rol-${id}`}
        value={rol}
        disabled={pendiente}
        onChange={(e) => aplicar({ rol: e.target.value as RolUsuario })}
        className="rounded-lg bg-surface-container-low px-2 py-1.5 font-body-sm text-[13px] text-on-surface outline-none focus:ring-[3px] focus:ring-brand-teal/15 disabled:opacity-50"
      >
        {(Object.keys(ETIQUETAS_ROL) as RolUsuario[]).map((r) => (
          <option key={r} value={r}>{ETIQUETAS_ROL[r]}</option>
        ))}
      </select>

      <button
        type="button"
        role="switch"
        aria-checked={activo}
        disabled={pendiente}
        onClick={() => aplicar({ activo: !activo })}
        className={[
          'inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-label-md text-[12px] font-bold transition-colors disabled:opacity-50',
          activo ? 'bg-brand-emerald-tint text-brand-emerald' : 'bg-error-container text-on-error-container',
        ].join(' ')}
      >
        <span className={`h-2 w-2 rounded-full ${activo ? 'bg-brand-emerald' : 'bg-error'}`} aria-hidden />
        {activo ? 'Con acceso' : 'Sin acceso'}
      </button>

      {aviso && (
        <p role="alert" className="basis-full font-body-sm text-[12px] font-semibold text-error">
          {aviso}
        </p>
      )}
    </div>
  );
}
