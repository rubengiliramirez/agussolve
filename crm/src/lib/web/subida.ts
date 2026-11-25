import { registrarImagen } from '@/app/actions/web';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { ImagenWeb } from '@/lib/web/tipos';
import { BUCKET_WEB, urlRecurso } from '@/lib/web/utilidades';

/**
 * Subida de imágenes de las webs (DW12), desde el NAVEGADOR.
 *
 * Igual que SubidaArchivo en RRHH, el archivo va directo a Supabase Storage
 * con la sesión del usuario (RLS del bucket decide) y no pasa por Vercel. Antes
 * se reduce a 1920 px de ancho y se pasa a WebP, que conserva la transparencia.
 * Después, una Server Action la registra en recursos_web.
 */

export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
const MAXIMO_ORIGINAL = 15 * 1024 * 1024; // antes de reducirla
const MAXIMO_FINAL = 2 * 1024 * 1024;     // el límite del bucket
const ANCHO_MAXIMO = 1920;

export interface ImagenSubida extends ImagenWeb {
  id: string;
  nombre: string;
}

async function prepararImagen(archivo: File): Promise<{ blob: Blob; ancho: number; alto: number }> {
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, ANCHO_MAXIMO / bitmap.width);
  const ancho = Math.round(bitmap.width * escala);
  const alto = Math.round(bitmap.height * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  lienzo.getContext('2d')!.drawImage(bitmap, 0, 0, ancho, alto);
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/webp', 0.88));
  if (!blob) throw new Error('No se pudo preparar la imagen.');
  return { blob, ancho, alto };
}

export async function subirImagenWeb(
  sitioId: string, archivo: File, textoAlternativo: string,
): Promise<{ ok: true; imagen: ImagenSubida } | { ok: false; error: string }> {
  if (!TIPOS_IMAGEN.includes(archivo.type)) return { ok: false, error: 'Solo se admiten imágenes JPG, PNG o WebP.' };
  if (archivo.size > MAXIMO_ORIGINAL) return { ok: false, error: 'La imagen pesa más de 15 MB.' };

  let preparada: { blob: Blob; ancho: number; alto: number };
  try {
    preparada = await prepararImagen(archivo);
  } catch {
    return { ok: false, error: 'No se pudo leer la imagen. Prueba con otro archivo.' };
  }
  const { blob, ancho, alto } = preparada;
  if (blob.size > MAXIMO_FINAL) return { ok: false, error: 'Incluso reducida, la imagen pesa más de 2 MB. Prueba con otra.' };

  const ruta = `${sitioId}/${crypto.randomUUID()}.webp`;
  const { error } = await createSupabaseBrowserClient().storage
    .from(BUCKET_WEB).upload(ruta, blob, { contentType: 'image/webp', upsert: false });
  if (error) return { ok: false, error: 'No se pudo subir la imagen. Comprueba la conexión e inténtalo otra vez.' };

  const alt = textoAlternativo.trim().slice(0, 200);
  const r = await registrarImagen({
    sitio_id: sitioId, ruta, nombre_original: archivo.name, tipo_mime: 'image/webp',
    bytes: blob.size, ancho, alto, texto_alternativo: alt || null,
  });
  if (!r.ok || !r.id) return { ok: false, error: r.error ?? 'No se pudo guardar la imagen.' };
  return { ok: true, imagen: { id: r.id, url: urlRecurso(ruta), alt, ancho, alto, nombre: archivo.name } };
}
