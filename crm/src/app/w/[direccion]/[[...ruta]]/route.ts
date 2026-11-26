import { unstable_cache } from 'next/cache';

import { clienteAnonimo } from '@/lib/supabase/anonimo';
import { avisoContacto } from '@/lib/web/contacto';
import { html } from '@/lib/web/html';
import { generarPagina } from '@/lib/web/generar';
import { imagenesDeVersion } from '@/lib/web/publicacion';
import type { Instantanea } from '@/lib/web/tipos';

/**
 * La web pública de cada cliente: /w/<dirección>/<página> (pantalla 7, DW5–DW6).
 *
 *   · Sin sesión: lee con la clave anónima la función version_publicada(),
 *     que solo devuelve la ÚLTIMA VERSIÓN PUBLICADA. Nunca el borrador.
 *   · La versión se guarda en la caché de Next con la etiqueta web:<dirección>.
 *     Publicar, archivar, borrar o cambiar la dirección la invalidan
 *     (revalidateTag en app/actions/web.ts), así que el cambio se ve al momento.
 *     Por si acaso, la caché caduca sola a los 5 minutos (plan B del riesgo 3).
 *   · El HTML sale del mismo generarPagina() que la vista previa del CRM.
 *   · Sus cabeceras (sin scripts, solo imágenes de Supabase) están en next.config.mjs.
 */

const DIRECCION = /^[a-z0-9](-?[a-z0-9])*$/;

const leerVersion = (direccion: string) => unstable_cache(
  async (): Promise<Instantanea | null> => {
    const { data, error } = await clienteAnonimo().rpc('version_publicada', { p_direccion: direccion });
    // Un error de red no se guarda en caché: se lanza y el siguiente intento vuelve a leer
    if (error) throw new Error(error.message);
    return (data as Instantanea | null) ?? null;
  },
  ['web-publica', direccion],
  { tags: [`web:${direccion}`], revalidate: 300 },
)();

function respuesta(cuerpo: string, estado = 200): Response {
  return new Response(cuerpo, {
    status: estado,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // El navegador y la CDN no guardan la página: así publicar se ve al momento.
      // La que guarda es la caché de datos de Next, que sí se invalida al publicar.
      'Cache-Control': 'no-cache',
    },
  });
}

/** Página sencilla para «no existe» y «no disponible», sin nada del CRM. */
function paginaAviso(titulo: string, texto: string, enlace?: { href: string; texto: string }): string {
  return html`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${titulo}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;color:#1d1d1f;background:#f5f5f3;padding:1.5rem}main{max-width:32rem}h1{font-size:1.75rem;margin:0 0 .5rem}a{color:#1f3a5f;font-weight:700}</style>
</head><body><main><h1>${titulo}</h1><p>${texto}</p>${enlace ? html`<p><a href="${enlace.href}">${enlace.texto}</a></p>` : ''}</main></body></html>`.toString();
}

export async function GET(
  peticion: Request,
  { params }: { params: Promise<{ direccion: string; ruta?: string[] }> },
) {
  const { direccion: bruta, ruta = [] } = await params;
  const direccion = decodeURIComponent(bruta).toLowerCase();
  const noExiste = () => respuesta(paginaAviso('Web no encontrada', 'Esta web no existe o ya no está publicada.'), 404);
  if (direccion.length < 3 || direccion.length > 40 || !DIRECCION.test(direccion)) return noExiste();

  let inst: Instantanea | null;
  try {
    inst = await leerVersion(direccion);
  } catch {
    return respuesta(paginaAviso('Web no disponible', 'No hemos podido cargar la web. Prueba otra vez dentro de un momento.'), 503);
  }
  if (!inst) return noExiste();

  const base = `/w/${direccion}`;
  const pagina = generarPagina(inst, ruta.map((r) => decodeURIComponent(r)).join('/'), {
    imagenes: imagenesDeVersion(inst), modo: 'publica', base,
    avisoContacto: avisoContacto(new URL(peticion.url).searchParams.get('contacto')),
  });
  if (!pagina) {
    return respuesta(paginaAviso('Página no encontrada', `La página que buscas no está en la web de ${inst.empresa.nombre}.`, { href: base, texto: 'Ir al inicio' }), 404);
  }
  return respuesta(pagina);
}
