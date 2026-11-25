/**
 * Utilidades del módulo Web sin dependencias: valen en el navegador y en el
 * servidor (el asistente de creación las usa mientras se escribe).
 */

/** «Panadería Ñoño» → «panaderia nono»: para buscar sin tildes ni mayúsculas. */
export function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** ¿Contiene `busqueda` (sin tildes ni mayúsculas) alguno de los textos? */
export function coincide(busqueda: string, ...textos: Array<string | null | undefined>): boolean {
  const b = sinTildes(busqueda.trim());
  return !b || textos.some((t) => t && sinTildes(t).includes(b));
}

/** «Panadería El Pilar, S.L.» → «panaderia-el-pilar-s-l». */
export function aSlug(texto: string, maximo = 40): string {
  return sinTildes(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, maximo)
    .replace(/-+$/, '');
}

// ------------------------------------------------------------- Direcciones

/** Las mismas que prohíbe el check de sitios_web.direccion (migración 022). */
export const DIRECCIONES_RESERVADAS = [
  'api', 'admin', 'app', 'crm', 'www', 'w', 'web', 'mail', 'correo', 'login', 'agussolve',
];

const REGEX_SLUG = /^[a-z0-9](-?[a-z0-9])*$/;

/** null si la dirección vale; si no, el motivo en palabras del usuario. */
export function problemaDireccion(direccion: string): string | null {
  if (direccion.length < 3) return 'La dirección necesita al menos 3 caracteres.';
  if (direccion.length > 40) return 'La dirección admite como máximo 40 caracteres.';
  if (!REGEX_SLUG.test(direccion)) {
    return 'Usa solo letras minúsculas sin tilde, números y guiones sueltos (por ejemplo, panaderia-el-pilar).';
  }
  if (DIRECCIONES_RESERVADAS.includes(direccion)) return `«${direccion}» está reservada. Elige otra.`;
  return null;
}

/** Ruta de una página nueva a partir de su título, sin repetir las que ya hay. */
export function rutaLibre(titulo: string, ocupadas: readonly string[]): string {
  const base = aSlug(titulo, 36) || 'pagina';
  let ruta = base;
  for (let n = 2; ocupadas.includes(ruta); n++) ruta = `${base}-${n}`;
  return ruta;
}

// ----------------------------------------------------------------- Colores

export function esColor(valor: unknown): valor is string {
  return typeof valor === 'string' && /^#[0-9a-f]{6}$/i.test(valor);
}

/** Luminancia relativa de WCAG 2.1. */
function luminancia(hex: string): number {
  const canal = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
}

/** Contraste entre dos colores (#rrggbb), de 1 a 21. El mínimo para texto es 4,5. */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Texto blanco o casi negro, el que más contraste tenga sobre `fondo`. */
export function textoSobre(fondo: string): '#ffffff' | '#111111' {
  return contraste(fondo, '#ffffff') >= contraste(fondo, '#111111') ? '#ffffff' : '#111111';
}

// ---------------------------------------------------------------- Imágenes

export const BUCKET_WEB = 'web';

/** URL pública de una imagen del bucket «web» (lectura pública, DW12). */
export function urlRecurso(ruta: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET_WEB}/${ruta}`;
}
