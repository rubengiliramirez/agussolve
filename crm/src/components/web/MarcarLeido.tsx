'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { marcarMensaje } from '@/app/actions/web';

/** Al abrir un mensaje sin leer, lo marca como leído (pantalla 5 del plan). */
export function MarcarLeido({ id }: { id: string }) {
  const router = useRouter();
  const hecho = useRef(false);
  useEffect(() => {
    if (hecho.current) return;
    hecho.current = true;
    marcarMensaje(id, true).then((r) => { if (r.ok) router.refresh(); });
  }, [id, router]);
  return null;
}
