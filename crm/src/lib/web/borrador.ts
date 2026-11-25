import type { SupabaseClient } from '@supabase/supabase-js';

import type { EmpresaWeb, ImagenWeb, Instantanea } from '@/lib/web/tipos';
import type { Database } from '@/types/database';
import { urlRecurso } from '@/lib/web/utilidades';
import type { PaginaWeb, SeccionWeb, SitioWeb } from '@/types/web';

/**
 * Carga el BORRADOR de una web (lo que se está editando) con la misma forma
 * que la instantánea publicada. La vista previa usa esto; la web pública
 * usará la versión guardada por publicar_sitio().
 */

export type SitioConEmpresa = SitioWeb & {
  empresa: EmpresaWeb & { id: string; email_facturacion: string | null };
};

export interface Recurso {
  id: string;
  ruta: string;
  nombre_original: string;
  tipo_mime: string;
  bytes: number;
  ancho: number | null;
  alto: number | null;
  texto_alternativo: string | null;
}

export interface Borrador {
  sitio: SitioConEmpresa;
  paginas: PaginaWeb[];
  secciones: SeccionWeb[];
  recursos: Recurso[];
  instantanea: Instantanea;
  imagenes: Record<string, ImagenWeb>;
}

export function imagenesDeRecursos(recursos: Recurso[]): Record<string, ImagenWeb> {
  return Object.fromEntries(recursos.map((r) => [r.id, {
    url: urlRecurso(r.ruta), alt: r.texto_alternativo ?? '', ancho: r.ancho, alto: r.alto,
  }]));
}

export function empresaWeb(e: SitioConEmpresa['empresa']): EmpresaWeb {
  return {
    nombre: e.nombre, cif: e.cif, direccion: e.direccion, codigo_postal: e.codigo_postal,
    ciudad: e.ciudad, provincia: e.provincia, telefono: e.telefono, email: e.email_facturacion,
  };
}

/** null si la web no existe o RLS no deja verla. */
export async function cargarBorrador(supabase: SupabaseClient<Database>, sitioId: string): Promise<Borrador | null> {
  const [sitioRes, paginasRes, recursosRes] = await Promise.all([
    supabase.from('sitios_web')
      .select('*, empresa:empresas(id, nombre, cif, direccion, codigo_postal, ciudad, provincia, telefono, email_facturacion)')
      .eq('id', sitioId).maybeSingle(),
    supabase.from('paginas_web').select('*').eq('sitio_id', sitioId)
      .order('orden').order('fecha_creacion'),
    supabase.from('recursos_web').select('*').eq('sitio_id', sitioId).order('fecha_creacion', { ascending: false }),
  ]);
  if (sitioRes.error || !sitioRes.data) return null;

  const sitio = sitioRes.data as SitioConEmpresa;
  sitio.empresa = { ...sitio.empresa, email: sitio.empresa.email_facturacion };
  const paginas = (paginasRes.data ?? []) as PaginaWeb[];
  const { data: seccionesData } = paginas.length
    ? await supabase.from('secciones_web').select('*').in('pagina_id', paginas.map((p) => p.id))
        .order('orden').order('fecha_creacion')
    : { data: [] };
  const secciones = (seccionesData ?? []) as SeccionWeb[];
  const recursos = (recursosRes.data ?? []) as Recurso[];

  const instantanea: Instantanea = {
    sitio: {
      id: sitio.id, nombre: sitio.nombre, direccion: sitio.direccion, plantilla: sitio.plantilla,
      diseno: sitio.diseno ?? {}, seo: sitio.seo ?? {},
    },
    empresa: empresaWeb(sitio.empresa),
    paginas: paginas.map((p) => ({
      id: p.id, titulo: p.titulo, ruta: p.ruta, es_inicio: p.es_inicio, en_menu: p.en_menu, tipo: p.tipo,
      seo_titulo: p.seo_titulo, seo_descripcion: p.seo_descripcion,
      // Como en publicar_sitio(): las secciones ocultas no salen
      secciones: secciones.filter((s) => s.pagina_id === p.id && s.visible)
        .map((s) => ({ id: s.id, tipo: s.tipo, contenido: s.contenido })),
    })),
  };

  return { sitio, paginas, secciones, recursos, instantanea, imagenes: imagenesDeRecursos(recursos) };
}
