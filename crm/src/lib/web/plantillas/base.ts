import { html, sinEscapar, textoConFormato, type HtmlSeguro } from '@/lib/web/html';
import type { Contexto, Pintor } from '@/lib/web/tipos';
import type { TipoSeccion } from '@/types/web';

/**
 * Cómo pinta cada sección la plantilla base. Las plantillas solo cambian el
 * CSS (colores, tipografía, espacios) y, si quieren, alguna sección concreta.
 *
 * Todo el texto del cliente entra por ${…} dentro de html`…`, así que sale
 * escapado. Los enlaces pasan por ctx.enlace() y las imágenes por ctx.imagen().
 */

// ------------------------------------------------- Lectura del contenido
// El contenido ya está validado por zod al guardarlo; aquí solo se lee con
// cuidado por si falta algún campo opcional.

export function txt(c: Record<string, unknown>, clave: string): string {
  const v = c[clave];
  return typeof v === 'string' ? v.trim() : '';
}

export function lista(c: Record<string, unknown>, clave: string): Array<Record<string, unknown>> {
  const v = c[clave];
  return Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [];
}

export function lineas(texto: string): string[] {
  return texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

/** Título de sección (h2) si lo hay. */
export function titulo(c: Record<string, unknown>): HtmlSeguro {
  const t = txt(c, 'titulo');
  return t ? html`<h2>${t}</h2>` : html``;
}

function seccion(tipo: TipoSeccion, interior: HtmlSeguro, id?: string): HtmlSeguro {
  return html`<section class="s s-${tipo}"${id ? html` id="${id}"` : ''}><div class="envoltorio">${interior}</div></section>`;
}

// ----------------------------------------------------------------- Iconos
// Trazos fijos del código (no vienen del usuario): se insertan sin escapar.
const TRAZOS: Record<string, string> = {
  estrella: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  corazon: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"/>',
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  herramienta: '<path d="M14.7 6.3a4 4 0 0 0-5.3 5.3L3.5 17.5l3 3 5.9-5.9a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.5-.5-.5-2.5Z"/>',
  hoja: '<path d="M5 19c0-8.3 6-14 15-14 0 9-6 15-14.3 15"/><path d="m5 19 7.5-7.5"/>',
  escudo: '<path d="M12 3.5 19.5 6v6c0 4.7-3.2 7.7-7.5 8.5-4.3-.8-7.5-3.8-7.5-8.5V6Z"/>',
  grafico: '<path d="M4 20V11M10 20V5M16 20v-7M2.5 20h19"/>',
};

export function icono(nombre: string): HtmlSeguro {
  const trazo = TRAZOS[nombre] ?? TRAZOS.estrella;
  return sinEscapar(
    `<svg class="icono" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazo}</svg>`,
  );
}

function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

// ---------------------------------------------------------------- Secciones

const portada: Pintor = (c, ctx) => {
  const imagen = ctx.imagen(c.imagen);
  const boton = txt(c, 'boton_texto');
  return html`<section class="s s-portada${imagen ? ' con-imagen' : ''}">
  ${imagen ? html`<img class="portada-fondo" src="${imagen.url}" alt="" loading="eager">` : ''}
  <div class="envoltorio">
    <h1>${txt(c, 'titulo')}</h1>
    ${txt(c, 'subtitulo') ? html`<p class="entradilla">${txt(c, 'subtitulo')}</p>` : ''}
    ${boton ? html`<a class="boton" href="${ctx.enlace(txt(c, 'boton_enlace') || '#')}">${boton}</a>` : ''}
  </div>
</section>`;
};

const texto: Pintor = (c) => seccion('texto', html`${titulo(c)}<div class="prosa">${textoConFormato(txt(c, 'cuerpo'))}</div>`);

const servicios: Pintor = (c) => seccion('servicios', html`${titulo(c)}
  ${txt(c, 'introduccion') ? html`<p class="introduccion">${txt(c, 'introduccion')}</p>` : ''}
  <ul class="rejilla tarjetas">${lista(c, 'elementos').map((e) => html`<li class="tarjeta">
    ${icono(txt(e, 'icono'))}
    <h3>${txt(e, 'nombre')}</h3>
    ${txt(e, 'descripcion') ? html`<p>${txt(e, 'descripcion')}</p>` : ''}
    ${txt(e, 'precio') ? html`<p class="precio">${txt(e, 'precio')}</p>` : ''}
  </li>`)}</ul>`);

const galeria: Pintor = (c, ctx) => seccion('galeria', html`${titulo(c)}
  <ul class="rejilla galeria">${lista(c, 'imagenes').map((e) => {
    const img = ctx.imagen(e.imagen);
    if (!img) return '';
    return html`<li><figure>
      <img src="${img.url}" alt="${img.alt}" loading="lazy"${img.ancho ? html` width="${img.ancho}" height="${img.alto ?? ''}"` : ''}>
      ${txt(e, 'pie') ? html`<figcaption>${txt(e, 'pie')}</figcaption>` : ''}
    </figure></li>`;
  })}</ul>`);

const equipo: Pintor = (c, ctx) => seccion('equipo', html`${titulo(c)}
  <ul class="rejilla personas">${lista(c, 'personas').map((p) => {
    const foto = ctx.imagen(p.foto);
    return html`<li class="persona">
      ${foto ? html`<img class="foto" src="${foto.url}" alt="${foto.alt}" loading="lazy">`
             : html`<span class="foto sin-foto" aria-hidden="true">${iniciales(txt(p, 'nombre'))}</span>`}
      <h3>${txt(p, 'nombre')}</h3>
      ${txt(p, 'cargo') ? html`<p>${txt(p, 'cargo')}</p>` : ''}
    </li>`;
  })}</ul>`);

const opiniones: Pintor = (c) => seccion('opiniones', html`${titulo(c)}
  <ul class="rejilla citas">${lista(c, 'citas').map((q) => html`<li><figure class="cita">
    <blockquote><p>${txt(q, 'texto')}</p></blockquote>
    <figcaption>${txt(q, 'autor')}</figcaption>
  </figure></li>`)}</ul>`);

const precios: Pintor = (c) => seccion('precios', html`${titulo(c)}
  <ul class="rejilla planes">${lista(c, 'planes').map((p) => html`<li class="plan${p.destacado === true ? ' destacado' : ''}">
    ${p.destacado === true ? html`<p class="etiqueta">Recomendado</p>` : ''}
    <h3>${txt(p, 'nombre')}</h3>
    <p class="precio">${txt(p, 'precio')}${txt(p, 'periodo') ? html` <span>${txt(p, 'periodo')}</span>` : ''}</p>
    <ul class="incluye">${lineas(txt(p, 'caracteristicas')).map((l) => html`<li>${l}</li>`)}</ul>
  </li>`)}</ul>`);

const preguntas: Pintor = (c) => seccion('preguntas', html`${titulo(c)}
  <div class="preguntas">${lista(c, 'pares').map((p) => html`<details>
    <summary>${txt(p, 'pregunta')}</summary>
    <p>${txt(p, 'respuesta')}</p>
  </details>`)}</div>`);

function formulario(ctx: Contexto): HtmlSeguro {
  const privacidad = ctx.instantanea.paginas.find((p) => p.tipo === 'privacidad');
  const previa = ctx.opciones.modo === 'vista-previa';
  const campos = html`
    <div class="campo"><label for="c-nombre">Nombre *</label><input id="c-nombre" name="nombre" required maxlength="120" autocomplete="name"></div>
    <div class="campo"><label for="c-email">Correo *</label><input id="c-email" name="email" type="email" required maxlength="254" autocomplete="email"></div>
    <div class="campo"><label for="c-telefono">Teléfono</label><input id="c-telefono" name="telefono" type="tel" maxlength="30" autocomplete="tel"></div>
    <div class="campo"><label for="c-mensaje">Mensaje *</label><textarea id="c-mensaje" name="mensaje" required maxlength="2000" rows="5"></textarea></div>
    <div class="campo trampa" aria-hidden="true"><label for="c-web">Deja este campo vacío</label><input id="c-web" name="web" tabindex="-1" autocomplete="off"></div>
    <div class="campo casilla"><input id="c-acepta" name="acepta_privacidad" type="checkbox" value="si" required>
      <label for="c-acepta">He leído y acepto la ${privacidad ? html`<a href="${ctx.enlace(`/${privacidad.ruta}`)}">política de privacidad</a>` : 'política de privacidad'} *</label></div>
    <button class="boton" type="submit">Enviar mensaje</button>`;
  // Tras enviar, /api/web/contacto vuelve a esta página con el resultado (sin JavaScript)
  const aviso = ctx.opciones.avisoContacto;
  return html`<form class="formulario" id="formulario" method="post" action="/api/web/contacto">
    <input type="hidden" name="direccion" value="${ctx.instantanea.sitio.direccion}">
    <input type="hidden" name="pagina" value="${ctx.pagina.ruta}">
    ${aviso ? html`<p class="nota aviso-${aviso.tipo}" role="${aviso.tipo === 'ok' ? 'status' : 'alert'}">${aviso.tipo === 'ok' ? '✓ ' : '! '}${aviso.texto}</p>` : ''}
    ${previa ? html`<p class="nota">Vista previa: el formulario funcionará cuando la web esté publicada.</p><fieldset disabled>${campos}</fieldset>` : campos}
  </form>`;
}

const contacto: Pintor = (c, ctx) => {
  const tel = txt(c, 'telefono');
  const email = txt(c, 'email');
  const datos = html`<div class="datos-contacto">
    ${txt(c, 'texto') ? html`<p>${txt(c, 'texto')}</p>` : ''}
    <dl>
      ${tel ? html`<dt>Teléfono</dt><dd><a href="${ctx.enlace(`tel:${tel.replace(/[^0-9+]/g, '')}`)}">${tel}</a></dd>` : ''}
      ${email ? html`<dt>Correo</dt><dd><a href="${ctx.enlace(`mailto:${email}`)}">${email}</a></dd>` : ''}
      ${txt(c, 'direccion') ? html`<dt>Dirección</dt><dd>${lineas(txt(c, 'direccion')).map((l, i) => html`${i ? html`<br>` : ''}${l}`)}</dd>` : ''}
      ${txt(c, 'horario') ? html`<dt>Horario</dt><dd><ul class="horario">${lineas(txt(c, 'horario')).map((l) => html`<li>${l}</li>`)}</ul></dd>` : ''}
    </dl>
  </div>`;
  return seccion('contacto', html`${titulo(c)}<div class="columnas">${datos}${c.formulario === true ? formulario(ctx) : ''}</div>`);
};

const mapa: Pintor = (c, ctx) => {
  const direccion = txt(c, 'direccion');
  const url = `https://www.openstreetmap.org/search?query=${encodeURIComponent(direccion.replace(/\s+/g, ' '))}`;
  return seccion('mapa', html`${titulo(c)}
    <address>${lineas(direccion).map((l, i) => html`${i ? html`<br>` : ''}${l}`)}</address>
    <p><a class="boton secundario" href="${ctx.enlace(url)}" rel="noopener">Ver en el mapa ↗</a></p>`, 'como-llegar');
};

export const PINTORES_BASE: Record<TipoSeccion, Pintor> = {
  portada, texto, servicios, galeria, equipo, opiniones, precios, preguntas, contacto, mapa,
};


// --------------------------------------------------------------------- CSS
/**
 * CSS común. Cada plantilla define sus variables (--fuente-*, --radio…) y
 * añade sus retoques; los colores los pone generar.ts a partir del diseño.
 */
export const CSS_BASE = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:var(--fuente-texto);font-size:1.0625rem;line-height:1.6;color:var(--texto);background:var(--fondo)}
img{max-width:100%;height:auto;display:block}
a{color:var(--enlace)}
a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--ca);outline-offset:2px}
h1,h2,h3{font-family:var(--fuente-titulos);line-height:1.2;margin:0 0 .5em;color:var(--titulos)}
h1{font-size:clamp(2rem,5vw,3.25rem)}
h2{font-size:clamp(1.5rem,3.2vw,2.25rem)}
h3{font-size:1.2rem}
p{margin:0 0 1em}
.saltar{position:absolute;left:-999px;top:0;background:var(--cp);color:var(--sobre-cp);padding:.75rem 1rem;z-index:10}
.saltar:focus{left:1rem}
.envoltorio{max-width:72rem;margin:0 auto;padding:0 1.25rem}
.cabecera{border-bottom:1px solid var(--borde);background:var(--fondo)}
.cabecera .envoltorio{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem 2rem;padding-top:1rem;padding-bottom:1rem}
.marca{display:flex;align-items:center;gap:.75rem;font-family:var(--fuente-titulos);font-weight:700;font-size:1.25rem;color:var(--titulos);text-decoration:none}
.marca img{max-height:48px;width:auto}
.menu ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.25rem}
.menu a{display:inline-block;padding:.6rem .85rem;border-radius:var(--radio);color:var(--texto);text-decoration:none;font-weight:600;min-height:44px}
.menu a:hover{background:var(--suave)}
.menu a[aria-current=page]{color:var(--cp);box-shadow:inset 0 -3px 0 var(--ca)}
.s{padding:4rem 0}
.s:nth-of-type(even){background:var(--suave)}
.s-portada{position:relative;overflow:hidden;background:var(--cp);color:var(--sobre-cp);padding:6rem 0}
.s-portada h1{color:var(--sobre-cp);max-width:20ch}
.s-portada .entradilla{font-size:1.25rem;max-width:38rem;opacity:.95}
.s-portada.con-imagen .envoltorio{position:relative}
.portada-fondo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.28}
.boton{display:inline-flex;align-items:center;min-height:48px;padding:.75rem 1.5rem;border-radius:var(--radio);background:var(--ca);color:var(--sobre-ca);font-weight:700;text-decoration:none;border:0;font:inherit;font-weight:700;cursor:pointer}
.boton:hover{filter:brightness(1.08)}
.boton.secundario{background:transparent;color:var(--cp);box-shadow:inset 0 0 0 2px var(--cp)}
.introduccion{max-width:44rem;font-size:1.125rem}
.prosa{max-width:44rem}
.rejilla{list-style:none;margin:2rem 0 0;padding:0;display:grid;gap:1.5rem;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))}
.tarjeta,.plan,.cita{background:var(--fondo);border:1px solid var(--borde);border-radius:var(--radio);padding:1.5rem;height:100%}
.tarjeta .icono{color:var(--ca);margin-bottom:.75rem}
.precio{font-weight:700;color:var(--cp);font-size:1.15rem}
.galeria figure{margin:0}
.galeria img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--radio)}
.galeria figcaption{font-size:.9rem;margin-top:.5rem;color:var(--texto-suave)}
.persona{text-align:center}
.foto{width:8rem;height:8rem;border-radius:50%;object-fit:cover;margin:0 auto 1rem}
.sin-foto{display:grid;place-items:center;background:var(--cp);color:var(--sobre-cp);font-weight:700;font-size:2rem}
.persona p{color:var(--texto-suave)}
.cita blockquote{margin:0;font-size:1.1rem}
.cita figcaption{margin-top:1rem;font-weight:700}
.cita figcaption::before{content:"— "}
.plan{position:relative}
.plan.destacado{border:2px solid var(--ca)}
.plan .etiqueta{display:inline-block;background:var(--ca);color:var(--sobre-ca);font-size:.8rem;font-weight:700;padding:.15rem .6rem;border-radius:999px}
.plan .precio{font-size:2rem;margin:.25rem 0 1rem}
.plan .precio span{font-size:1rem;font-weight:400;color:var(--texto-suave)}
.incluye{padding-left:1.25rem;margin:0}
.preguntas{max-width:48rem;margin-top:1.5rem}
details{border-bottom:1px solid var(--borde);padding:1rem 0}
summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}
details p{margin:.75rem 0 0}
.columnas{display:grid;gap:2.5rem;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr));margin-top:1.5rem}
.datos-contacto dl{margin:0}
.datos-contacto dt{font-weight:700;margin-top:1rem}
.datos-contacto dd{margin:0}
.horario{list-style:none;margin:0;padding:0}
address{font-style:normal;font-size:1.125rem;margin-bottom:1.5rem}
.formulario{display:grid;gap:1rem}
.formulario fieldset{border:0;margin:0;padding:0;display:grid;gap:1rem}
.campo label{display:block;font-weight:700;margin-bottom:.35rem}
.campo input,.campo textarea{width:100%;font:inherit;padding:.7rem .85rem;border:1px solid var(--borde-fuerte);border-radius:var(--radio);background:var(--fondo);color:var(--texto)}
.casilla{display:flex;gap:.6rem;align-items:flex-start}
.casilla input{width:1.25rem;height:1.25rem;margin-top:.2rem;flex:none}
.casilla label{font-weight:400}
.trampa{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.nota{background:var(--suave);border-left:4px solid var(--ca);padding:.75rem 1rem;margin:0;font-size:.95rem}
#formulario{scroll-margin-top:2rem}.aviso-ok{border-left-color:#1e7a46;font-weight:700}.aviso-error{border-left-color:#b3261e;font-weight:700}
.pendiente{background:#fff3cd;color:#5c4400;padding:0 .25rem}
.legal{max-width:48rem}
.legal h2{margin-top:2rem}
.pie{background:var(--cp);color:var(--sobre-cp);padding:2.5rem 0;font-size:.95rem}
.pie .envoltorio{display:flex;flex-wrap:wrap;gap:1rem 2rem;justify-content:space-between;align-items:center}
.pie a{color:var(--sobre-cp)}
.pie ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.5rem 1.25rem}
.pie p{margin:0}
@media (max-width:40rem){.s{padding:3rem 0}.s-portada{padding:4rem 0}}
@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;
