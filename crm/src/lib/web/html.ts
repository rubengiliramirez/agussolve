/**
 * Cómo se escribe el HTML de las webs de los clientes (DW3).
 *
 * Las plantillas usan la plantilla etiquetada html`…`. Todo lo que se mete
 * dentro con ${…} se ESCAPA, salvo que ya sea HTML generado por otra llamada
 * a html`…`. Así el texto del cliente nunca se interpreta como código:
 *
 *   html`<h1>${titulo}</h1>`      con titulo = '<script>alert(1)</script>'
 *   → <h1>&lt;script&gt;alert(1)&lt;/script&gt;</h1>
 *
 * Es código puro (sin React ni dependencias): funciona igual en el navegador,
 * para la vista previa, que en el servidor, para la web publicada.
 */

const MARCA: unique symbol = Symbol('html-seguro');

/** HTML ya escapado: se puede meter dentro de otro html`…` sin volver a escaparlo. */
export interface HtmlSeguro {
  readonly [MARCA]: true;
  readonly valor: string;
  toString(): string;
}

function seguro(valor: string): HtmlSeguro {
  return { [MARCA]: true, valor, toString: () => valor };
}

function esSeguro(valor: unknown): valor is HtmlSeguro {
  return typeof valor === 'object' && valor !== null && MARCA in valor;
}

/** Lo que se puede poner en ${…}. Los vacíos (null, undefined, false) no pintan nada. */
export type Valor = HtmlSeguro | string | number | boolean | null | undefined | readonly Valor[];

const ENTIDADES: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;',
};

/** Escapa los caracteres que tienen significado en HTML (también dentro de atributos). */
export function escapar(texto: string): string {
  return texto.replace(/[&<>"'`]/g, (c) => ENTIDADES[c]);
}

function convertir(valor: Valor): string {
  if (valor === null || valor === undefined || valor === false) return '';
  if (esSeguro(valor)) return valor.valor;
  if (Array.isArray(valor)) return valor.map(convertir).join('');
  return escapar(String(valor));
}

export function html(partes: TemplateStringsArray, ...valores: Valor[]): HtmlSeguro {
  let resultado = partes[0];
  for (let i = 0; i < valores.length; i++) resultado += convertir(valores[i]) + partes[i + 1];
  return seguro(resultado);
}

/** Une varios trozos (por ejemplo, una lista de tarjetas). */
export function unir(trozos: readonly Valor[], separador = ''): HtmlSeguro {
  return seguro(trozos.map(convertir).filter(Boolean).join(separador));
}

/**
 * HTML que no viene del usuario y no hay que escapar: solo para piezas fijas
 * del código (por ejemplo, el CSS de una plantilla). Nunca con datos de la BD.
 */
export function sinEscapar(codigoFijo: string): HtmlSeguro {
  return seguro(codigoFijo);
}

// ------------------------------------------------------------------ Enlaces

/**
 * Enlaces que se aceptan en una web (DW10). Escapar no basta en un href:
 * «javascript:alert(1)» no lleva ningún carácter peligroso. Por eso solo
 * pasan estos formatos. La misma regla la usa la validación de secciones.ts.
 */
export const REGEX_ENLACE =
  /^(https?:\/\/[^\s"'<>]+|mailto:[^\s@"'<>]+@[^\s@"'<>]+|tel:\+?[0-9 ]{3,20}|#[a-z0-9-]{1,60}|\/[a-z0-9\-/]{0,80})$/i;

export function esEnlaceValido(url: string): boolean {
  return REGEX_ENLACE.test(url.trim());
}

/** Devuelve el enlace si es válido; si no, '#', que no lleva a ningún sitio. */
export function enlaceSeguro(url: string | null | undefined): string {
  const limpio = (url ?? '').trim();
  return limpio && esEnlaceValido(limpio) ? limpio : '#';
}

// ------------------------------------------------------- Texto con formato

/**
 * Párrafos de la sección «texto»: el cliente puede usar **negrita**,
 * *cursiva* y [texto del enlace](https://…), y nada más.
 * Primero se escapa todo y después se convierten esas marcas, así que no hay
 * forma de colar etiquetas. Una línea en blanco separa párrafos.
 */
export function textoConFormato(texto: string | null | undefined): HtmlSeguro {
  const parrafos = (texto ?? '').replace(/\r\n/g, '\n').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return unir(parrafos.map((p) => {
    let h = escapar(p);
    // [texto](enlace): el enlace ya está escapado; se comprueba con la versión sin escapar
    h = h.replace(/\[([^\]]{1,120})\]\(([^)\s]{1,300})\)/g, (_, etiqueta: string, destino: string) => {
      const original = destino.replace(/&amp;/g, '&');
      if (!esEnlaceValido(original)) return etiqueta;
      const externo = /^https?:/i.test(original);
      return `<a href="${destino}"${externo ? ' rel="noopener" target="_blank"' : ''}>${etiqueta}</a>`;
    });
    h = h.replace(/\*\*([^*]{1,300})\*\*/g, '<strong>$1</strong>');
    h = h.replace(/\*([^*]{1,300})\*/g, '<em>$1</em>');
    h = h.replace(/\n/g, '<br>');
    return seguro(`<p>${h}</p>`);
  }));
}
