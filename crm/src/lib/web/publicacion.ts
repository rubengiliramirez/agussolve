import { datosLegalesQueFaltan } from '@/lib/web/legal';
import { imagenesDe, SECCIONES, validarContenido } from '@/lib/web/secciones';
import type { EmpresaWeb, ImagenWeb, Instantanea } from '@/lib/web/tipos';
import { urlRecurso } from '@/lib/web/utilidades';

/**
 * Lo que se comprueba ANTES de publicar (fase 5, pantalla 3 del plan).
 *
 *   · Bloqueos: con ellos no se publica. Cada uno lleva a donde se arregla.
 *   · Avisos: se puede publicar igualmente (DW9, DW14), pero se enseñan antes.
 *
 * Código puro: lo usan la ficha (para enseñar la lista) y la Server Action
 * (que lo vuelve a comprobar, porque la API decide: regla 5).
 */

export interface Comprobacion {
  texto: string;
  href?: string;
}

export interface ResultadoComprobacion {
  bloqueos: Comprobacion[];
  avisos: Comprobacion[];
}

/** «[Nombre]», «[Una frase sobre…]»: textos de ejemplo que nadie ha cambiado. */
function tieneMarcadores(valor: unknown): boolean {
  if (typeof valor === 'string') return /^\s*\[[^\]]+\]\s*$/.test(valor);
  if (Array.isArray(valor)) return valor.some(tieneMarcadores);
  if (valor && typeof valor === 'object') return Object.values(valor).some(tieneMarcadores);
  return false;
}

/**
 * @param borrador instantánea del borrador (sin las secciones ocultas)
 * @param imagenes biblioteca de la web: id → url y texto alternativo
 * @param conSuscripcion si la web tiene suscripción de mantenimiento
 * @param empresaId para enlazar a la ficha de la empresa si faltan datos legales
 */
export function comprobarPublicacion(
  borrador: Instantanea, imagenes: Record<string, ImagenWeb>, conSuscripcion: boolean, empresaId?: string,
): ResultadoComprobacion {
  const sitio = borrador.sitio.id;
  const bloqueos: Comprobacion[] = [];
  const avisos: Comprobacion[] = [];
  const ficha = `/web/${sitio}`;

  if (!borrador.paginas.some((p) => p.es_inicio)) {
    bloqueos.push({ texto: 'La web no tiene página de inicio.', href: `${ficha}?pestana=paginas` });
  }

  // Imágenes que se van a ver: el logo y las de las secciones visibles
  const usadas = new Map<string, string>(); // id → dónde
  const logo = borrador.sitio.diseno.logo_recurso_id;
  if (logo) usadas.set(logo, 'el logo');

  for (const pagina of borrador.paginas) {
    const editor = `${ficha}/paginas/${pagina.id}`;
    for (const s of pagina.secciones) {
      const nombre = `«${SECCIONES[s.tipo].etiqueta}» de «${pagina.titulo}»`;
      if (!validarContenido(s.tipo, s.contenido).ok) {
        bloqueos.push({ texto: `La sección ${nombre} tiene campos por revisar.`, href: editor });
      } else if (tieneMarcadores(s.contenido)) {
        avisos.push({ texto: `La sección ${nombre} aún tiene textos de ejemplo entre corchetes.`, href: editor });
      }
      for (const id of imagenesDe(s.tipo, s.contenido)) if (!usadas.has(id)) usadas.set(id, `la página «${pagina.titulo}»`);
    }
  }

  const sinAlt = new Set<string>();
  for (const [id, donde] of usadas) {
    const img = imagenes[id];
    if (!img) bloqueos.push({ texto: `Falta una imagen de ${donde}: se borró de la biblioteca. Elige otra.` });
    else if (!img.alt.trim()) sinAlt.add(id);
  }
  if (sinAlt.size) {
    bloqueos.push({
      texto: sinAlt.size === 1
        ? 'Una imagen que se ve en la web no tiene texto alternativo.'
        : `${sinAlt.size} imágenes que se ven en la web no tienen texto alternativo.`,
      href: `${ficha}?pestana=imagenes`,
    });
  }

  const faltan = datosLegalesQueFaltan(borrador.empresa);
  if (faltan.length) {
    const lista = faltan.length > 1 ? `${faltan.slice(0, -1).join(', ')} y ${faltan[faltan.length - 1]}` : faltan[0];
    avisos.push({
      texto: `${faltan.length > 1 ? 'Faltan' : 'Falta'} ${lista} de ${borrador.empresa.nombre}: el aviso legal y la privacidad saldrán con «[pendiente]».`,
      href: empresaId ? `/empresas/${empresaId}` : '/empresas',
    });
  }
  if (!conSuscripcion) {
    avisos.push({ texto: 'La web no tiene suscripción de mantenimiento.', href: `${ficha}?pestana=ajustes` });
  }

  return { bloqueos, avisos };
}

/** Imágenes de una versión publicada, con su URL pública (las guarda la migración 024). */
export function imagenesDeVersion(inst: Instantanea): Record<string, ImagenWeb> {
  return Object.fromEntries(Object.entries(inst.imagenes ?? {}).map(([id, r]) => [id, {
    url: urlRecurso(r.ruta), alt: r.alt ?? '', ancho: r.ancho, alto: r.alto,
  }]));
}

const CAMPOS_LEGALES: Array<keyof EmpresaWeb> = ['nombre', 'cif', 'direccion', 'codigo_postal', 'ciudad', 'provincia', 'email'];

/**
 * ¿Han cambiado los datos legales de la empresa desde que se publicó? (DW14)
 * La versión publicada los lleva copiados: si cambian, hay que volver a publicar.
 */
export function cambiaronDatosLegales(publicada: EmpresaWeb, actual: EmpresaWeb): boolean {
  const norma = (v: unknown) => (typeof v === 'string' ? v.trim() : '') || null;
  return CAMPOS_LEGALES.some((c) => norma(publicada[c]) !== norma(actual[c]));
}
