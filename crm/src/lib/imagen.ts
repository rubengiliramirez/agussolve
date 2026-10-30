/**
 * URL del optimizador de imágenes de Next (/_next/image), el mismo que usa
 * <Image>. Para los logos de /public: se sirven a su tamaño real y en WebP sin
 * cargar el componente <Image> en el navegador (~1–5 KB de JavaScript menos).
 *
 * Los anchos tienen que ser de la lista `images.imageSizes` por defecto de Next.
 */
export type AnchoImagen = 48 | 96 | 128 | 256 | 384;

export function imagenOptimizada(src: string, ancho: AnchoImagen, calidad: 75 | 90 = 90): string {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${ancho}&q=${calidad}`;
}

/** srcSet 1x/2x para un <img> de tamaño fijo. */
export function srcSetOptimizado(src: string, x1: AnchoImagen, x2: AnchoImagen): string {
  return `${imagenOptimizada(src, x1)} 1x, ${imagenOptimizada(src, x2)} 2x`;
}
