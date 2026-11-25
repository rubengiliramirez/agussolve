/** Tipos y etiquetas del módulo Web (migración 022). */

export type EstadoSitio = 'borrador' | 'publicada' | 'archivada';
export type TipoPagina = 'normal' | 'aviso_legal' | 'privacidad';
export type TipoSeccion =
  | 'portada' | 'texto' | 'servicios' | 'galeria' | 'equipo'
  | 'opiniones' | 'precios' | 'preguntas' | 'contacto' | 'mapa';

export interface PlantillaWeb {
  clave: string;
  nombre: string;
  descripcion: string;
  sector: string;
  miniatura: string | null;
  version: number;
  activa: boolean;
  orden: number;
}

/** Colores, logo y redes de la web (pestaña Diseño). */
export interface DisenoSitio {
  color_principal?: string;
  color_acento?: string;
  logo_recurso_id?: string | null;
  redes?: Partial<Record<'instagram' | 'facebook' | 'linkedin' | 'x' | 'youtube' | 'tiktok', string>>;
}

export interface SeoSitio {
  titulo?: string;
  descripcion?: string;
  idioma?: 'es';
}

export interface SitioWeb {
  id: string;
  empresa_id: string;
  plantilla: string;
  suscripcion_id: string | null;
  nombre: string;
  direccion: string;
  estado: EstadoSitio;
  diseno: DisenoSitio;
  seo: SeoSitio;
  version_publicada: number | null;
  fecha_publicacion: string | null;
  fecha_edicion: string;
  creado_por: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface PaginaWeb {
  id: string;
  sitio_id: string;
  titulo: string;
  ruta: string;
  es_inicio: boolean;
  en_menu: boolean;
  orden: number;
  tipo: TipoPagina;
  seo_titulo: string | null;
  seo_descripcion: string | null;
}

export interface SeccionWeb {
  id: string;
  pagina_id: string;
  tipo: TipoSeccion;
  orden: number;
  visible: boolean;
  contenido: Record<string, unknown>;
}

export interface MensajeWeb {
  id: string;
  sitio_id: string;
  nombre: string;
  email: string;
  telefono: string | null;
  mensaje: string;
  leido: boolean;
  fecha: string;
}

/** Hay cambios sin publicar si se editó después de la última publicación. */
export function tieneCambiosSinPublicar(sitio: Pick<SitioWeb, 'fecha_edicion' | 'fecha_publicacion'>): boolean {
  if (!sitio.fecha_publicacion) return true;
  return new Date(sitio.fecha_edicion).getTime() > new Date(sitio.fecha_publicacion).getTime();
}

/** Estado con texto, símbolo y color (ficha 10). */
export const ESTADO_SITIO: Record<EstadoSitio, { titulo: string; tono: string; simbolo: string }> = {
  borrador:  { titulo: 'Borrador',  simbolo: '○', tono: 'bg-surface-container text-on-surface-variant' },
  publicada: { titulo: 'Publicada', simbolo: '●', tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' },
  archivada: { titulo: 'Archivada', simbolo: '▪', tono: 'bg-surface-container-highest text-on-surface-variant' },
};
