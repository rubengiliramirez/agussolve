/** Utilidades de presentación compartidas por todo el CRM. */

const EUR = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export function euros(valor: number | null | undefined): string {
  return EUR.format(Number(valor ?? 0));
}

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(new Date(iso));
}

export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
}

/** "hace 3 días", "en 2 horas". Útil en la agenda y en el historial. */
export function tiempoRelativo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const rtf = new Intl.RelativeTimeFormat('es-ES', { numeric: 'auto' });
  const diffMs = new Date(iso).getTime() - Date.now();
  const unidades: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31536000000], ['month', 2592000000], ['day', 86400000],
    ['hour', 3600000], ['minute', 60000],
  ];
  for (const [unidad, ms] of unidades) {
    if (Math.abs(diffMs) >= ms || unidad === 'minute') {
      return rtf.format(Math.round(diffMs / ms), unidad);
    }
  }
  return 'ahora';
}

export function iniciales(nombre: string | null | undefined): string {
  if (!nombre) return '??';
  return nombre.trim().split(/\s+/).slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '').join('') || '??';
}

/** Una tarea pendiente cuya fecha ya pasó. */
export function estaVencida(fechaVencimiento: string, estado: string): boolean {
  return estado === 'pendiente' && new Date(fechaVencimiento).getTime() < Date.now();
}

/**
 * Sustituye {{variables}} en las plantillas de mensaje.
 * Una variable sin valor se deja vacía en vez de imprimir "undefined".
 */
export function renderizarPlantilla(
  texto: string,
  variables: Record<string, string | number | null | undefined>,
): string {
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, clave: string) => {
    const valor = variables[clave];
    return valor === null || valor === undefined ? '' : String(valor);
  });
}

/** Enlace wa.me con el mensaje ya redactado. No necesita API de WhatsApp. */
export function enlaceWhatsApp(telefono: string | null | undefined, mensaje: string): string | null {
  if (!telefono) return null;
  const limpio = telefono.replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (limpio.length < 9) return null;
  const conPrefijo = limpio.length === 9 ? `34${limpio}` : limpio;
  return `https://wa.me/${conPrefijo}?text=${encodeURIComponent(mensaje)}`;
}
