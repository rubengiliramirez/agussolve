import type { HtmlSeguro } from '@/lib/web/html';
import type { DisenoSitio, SeoSitio, TipoPagina, TipoSeccion } from '@/types/web';

/**
 * La «instantánea» de una web: todo lo que hace falta para pintarla.
 *
 * Es la misma forma que guarda publicar_sitio() en versiones_web (migración
 * 022). La vista previa la construye a partir del borrador (lib/web/borrador.ts)
 * y la web pública la leerá de la versión publicada: por eso lo que se ve en
 * el editor es exactamente lo que se publica.
 */
export interface EmpresaWeb {
  nombre: string;
  cif: string | null;
  direccion: string | null;
  codigo_postal: string | null;
  ciudad: string | null;
  provincia: string | null;
  telefono: string | null;
  email: string | null;
}

export interface SeccionInstantanea {
  id: string;
  tipo: TipoSeccion;
  contenido: Record<string, unknown>;
}

export interface PaginaInstantanea {
  id: string;
  titulo: string;
  ruta: string;
  es_inicio: boolean;
  en_menu: boolean;
  tipo: TipoPagina;
  seo_titulo: string | null;
  seo_descripcion: string | null;
  secciones: SeccionInstantanea[];
}

export interface Instantanea {
  sitio: {
    id: string;
    nombre: string;
    direccion: string;
    plantilla: string;
    diseno: DisenoSitio;
    seo: SeoSitio;
  };
  empresa: EmpresaWeb;
  paginas: PaginaInstantanea[];
  /**
   * Solo en las versiones publicadas (migración 024): las imágenes de la web
   * congeladas al publicar. El visitante no puede leer recursos_web.
   */
  imagenes?: Record<string, { ruta: string; alt: string; ancho?: number | null; alto?: number | null }>;
}

/** Imagen ya resuelta: de un id de recursos_web a su URL y su texto alternativo. */
export interface ImagenWeb {
  url: string;
  alt: string;
  ancho?: number | null;
  alto?: number | null;
}

export interface OpcionesGeneracion {
  imagenes: Record<string, ImagenWeb>;
  /**
   * «vista-previa»: dentro del CRM (los enlaces no navegan y el formulario
   * está desactivado). «publica»: la web de verdad, bajo `base` (/w/direccion).
   */
  modo: 'vista-previa' | 'publica';
  base?: string;
  /** Solo en la vista previa: sección que se está editando (se marca con un borde). */
  resaltar?: string;
  /** Solo en la web pública: resultado del último envío del formulario de contacto. */
  avisoContacto?: { tipo: 'ok' | 'error'; texto: string };
}

/** Lo que recibe cada función de pintado. */
export interface Contexto {
  instantanea: Instantanea;
  pagina: PaginaInstantanea;
  opciones: OpcionesGeneracion;
  /** Convierte un enlace del contenido (/contacto, https://…) en el href final. */
  enlace: (destino: string | null | undefined) => string;
  imagen: (id: unknown) => ImagenWeb | null;
}

export type Pintor = (contenido: Record<string, unknown>, ctx: Contexto) => HtmlSeguro;

/** Página que crea una plantilla al dar de alta la web. */
export interface PaginaInicial {
  titulo: string;
  ruta: string;
  es_inicio: boolean;
  en_menu: boolean;
  tipo: TipoPagina;
  secciones: Array<{ tipo: TipoSeccion; contenido: Record<string, unknown> }>;
}

export interface DefinicionPlantilla {
  clave: string;
  /** Sube cuando cambia el código de la plantilla (se guarda con cada versión publicada). */
  version: number;
  colores: { principal: string; acento: string };
  /** CSS propio de la plantilla, que se suma al CSS base. */
  css: string;
  /** Páginas y secciones con las que nace una web, rellenas con los datos de la empresa. */
  paginasIniciales: (empresa: EmpresaWeb) => PaginaInicial[];
  /** Secciones que esta plantilla pinta a su manera (el resto, como la base). */
  pintores?: Partial<Record<TipoSeccion, Pintor>>;
}
