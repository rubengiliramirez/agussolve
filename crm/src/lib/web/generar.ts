import { enlaceSeguro, html, sinEscapar, unir, type HtmlSeguro } from '@/lib/web/html';
import { avisoLegal, privacidad } from '@/lib/web/legal';
import { cssDe, pintorDe, plantillaDe } from '@/lib/web/plantillas';
import type { Contexto, Instantanea, OpcionesGeneracion, PaginaInstantanea } from '@/lib/web/tipos';
import { esColor, textoSobre } from '@/lib/web/utilidades';

/**
 * De la instantánea de una web al HTML completo de una de sus páginas.
 *
 * Es la única función que pinta webs: la usan la vista previa del CRM (en el
 * navegador, sin ir al servidor) y la web publicada (en el servidor). Código
 * puro, sin React ni base de datos (DW3).
 */

const REDES: Record<string, string> = {
  instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', x: 'X', youtube: 'YouTube', tiktok: 'TikTok',
};

/** Variables de color: las del diseño si son colores válidos; si no, las de la plantilla. */
function variablesColor(inst: Instantanea): string {
  const plantilla = plantillaDe(inst.sitio.plantilla);
  const cp = esColor(inst.sitio.diseno.color_principal) ? inst.sitio.diseno.color_principal : plantilla.colores.principal;
  const ca = esColor(inst.sitio.diseno.color_acento) ? inst.sitio.diseno.color_acento : plantilla.colores.acento;
  // Solo entran colores #rrggbb comprobados: no hay forma de colar CSS aquí
  return `:root{--cp:${cp};--ca:${ca};--sobre-cp:${textoSobre(cp)};--sobre-ca:${textoSobre(ca)};`
    + '--fondo:#ffffff;--texto:#1d1d1f;--texto-suave:#55565b;--titulos:#111111;--enlace:' + cp + ';'
    + '--suave:#f5f5f3;--borde:#e3e3e0;--borde-fuerte:#8a8a90}';
}

export function buscarPagina(inst: Instantanea, ruta: string): PaginaInstantanea | null {
  return inst.paginas.find((p) => p.ruta === ruta) ?? null;
}

function contexto(inst: Instantanea, pagina: PaginaInstantanea, opciones: OpcionesGeneracion): Contexto {
  const base = (opciones.base ?? `/w/${inst.sitio.direccion}`).replace(/\/$/, '');
  return {
    instantanea: inst,
    pagina,
    opciones,
    enlace: (destino) => {
      // En la vista previa los enlaces no navegan: el iframe no debe salir del CRM
      if (opciones.modo === 'vista-previa') return '#';
      const seguro = enlaceSeguro(destino);
      if (seguro.startsWith('/')) return seguro === '/' ? `${base}/` : `${base}${seguro}`;
      return seguro;
    },
    imagen: (id) => (typeof id === 'string' && opciones.imagenes[id]) || null,
  };
}

function cabecera(ctx: Contexto): HtmlSeguro {
  const { instantanea: inst, pagina } = ctx;
  const logo = ctx.imagen(inst.sitio.diseno.logo_recurso_id);
  const enMenu = inst.paginas.filter((p) => p.en_menu && p.tipo === 'normal');
  return html`<header class="cabecera"><div class="envoltorio">
  <a class="marca" href="${ctx.enlace('/')}">${logo ? html`<img src="${logo.url}" alt="${logo.alt || inst.sitio.nombre}">` : html`<span>${inst.empresa.nombre}</span>`}</a>
  ${enMenu.length > 1 ? html`<nav class="menu" aria-label="Menú principal"><ul>${enMenu.map((p) => html`<li><a href="${ctx.enlace(`/${p.ruta}`)}"${p.id === pagina.id ? html` aria-current="page"` : ''}>${p.titulo}</a></li>`)}</ul></nav>` : ''}
</div></header>`;
}

function pie(ctx: Contexto): HtmlSeguro {
  const { instantanea: inst } = ctx;
  const legales = inst.paginas.filter((p) => p.tipo !== 'normal');
  const redes = Object.entries(inst.sitio.diseno.redes ?? {})
    .filter(([red, url]) => red in REDES && typeof url === 'string' && /^https:\/\//i.test(url));
  return html`<footer class="pie"><div class="envoltorio">
  <p>© ${new Date().getFullYear()} ${inst.empresa.nombre}</p>
  ${redes.length ? html`<ul aria-label="Redes sociales">${redes.map(([red, url]) => html`<li><a href="${ctx.enlace(url)}" rel="noopener">${REDES[red]}</a></li>`)}</ul>` : ''}
  ${legales.length ? html`<ul aria-label="Información legal">${legales.map((p) => html`<li><a href="${ctx.enlace(`/${p.ruta}`)}">${p.titulo}</a></li>`)}</ul>` : ''}
</div></footer>`;
}

function contenido(ctx: Contexto): HtmlSeguro {
  const { pagina, instantanea: inst } = ctx;
  if (pagina.tipo === 'aviso_legal') return html`<section class="s"><div class="envoltorio">${avisoLegal(inst.empresa)}</div></section>`;
  if (pagina.tipo === 'privacidad') return html`<section class="s"><div class="envoltorio">${privacidad(inst.empresa)}</div></section>`;
  if (pagina.secciones.length === 0) {
    return html`<section class="s"><div class="envoltorio"><h1>${pagina.titulo}</h1><p>Esta página todavía no tiene contenido.</p></div></section>`;
  }
  const plantilla = plantillaDe(inst.sitio.plantilla);
  // Si la página no empieza con una portada, su título hace de h1 (un h1 por página)
  const empiezaConPortada = pagina.secciones[0]?.tipo === 'portada';
  const previa = ctx.opciones.modo === 'vista-previa';
  return unir([
    empiezaConPortada ? '' : html`<h1 class="titulo-pagina envoltorio">${pagina.titulo}</h1>`,
    ...pagina.secciones.map((s, i) => {
      let pintada = pintorDe(plantilla, s.tipo)(s.contenido, ctx);
      // Solo la portada que abre la página lleva h1: una portada más abajo
      // baja a h2 (si no, la página tendría dos h1). El contenido ya va
      // escapado, así que «<h1» solo puede venir del marcado de la plantilla.
      if (s.tipo === 'portada' && i > 0) {
        pintada = sinEscapar(pintada.valor.replace(/<(\/?)h1(?=[\s>])/g, '<$1h2'));
      }
      if (!previa) return pintada;
      // En la vista previa, cada sección lleva su id para que el editor pueda
      // ir a ella y marcar la que se está editando (sin cambiar el HTML publicado)
      const marca = html` data-seccion="${s.id}"${s.id === ctx.opciones.resaltar ? html` data-resaltada` : ''}`;
      return sinEscapar(pintada.valor.replace(/^<section/, `<section${marca.valor}`));
    }),
  ]);
}

/** HTML completo de la página con esa ruta ('' = inicio), o null si no existe. */
export function generarPagina(inst: Instantanea, ruta: string, opciones: OpcionesGeneracion): string | null {
  const pagina = buscarPagina(inst, ruta);
  if (!pagina) return null;
  const ctx = contexto(inst, pagina, opciones);
  const plantilla = plantillaDe(inst.sitio.plantilla);
  const tituloDoc = pagina.seo_titulo
    || (pagina.es_inicio ? inst.sitio.seo.titulo || inst.sitio.nombre : `${pagina.titulo} · ${inst.empresa.nombre}`);
  const descripcion = pagina.seo_descripcion || inst.sitio.seo.descripcion || '';

  return html`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${tituloDoc}</title>
${descripcion ? html`<meta name="description" content="${descripcion}">` : ''}
${opciones.modo === 'vista-previa' ? html`<meta name="robots" content="noindex">` : html`<meta name="generator" content="AgusSolve CRM">`}
<style>${sinEscapar(variablesColor(inst) + cssDe(plantilla) + '.titulo-pagina{padding-top:3rem;padding-bottom:0}'
  + (opciones.modo === 'vista-previa' ? '[data-resaltada]{outline:4px dashed #e07a00;outline-offset:-4px}' : ''))}</style>
</head>
<body>
<a class="saltar" href="#contenido">Saltar al contenido</a>
${cabecera(ctx)}
<main id="contenido">${contenido(ctx)}</main>
${pie(ctx)}
</body>
</html>`.toString();
}
