import { generarPagina } from '@/lib/web/generar';
import { paginasDeAlta } from '@/lib/web/plantillas';
import { validarContenido } from '@/lib/web/secciones';
import type { EmpresaWeb, Instantanea } from '@/lib/web/tipos';

/**
 * Cómo quedará la portada de una plantilla con los datos de una empresa:
 * las mismas páginas que creará el servidor al dar de alta la web.
 * La usan el asistente (miniaturas y vista previa) y la pantalla de plantillas.
 */
export function portadaDeEjemplo(plantilla: string, empresa: EmpresaWeb, nombre: string, direccion: string,
  principal?: string, acento?: string): string {
  const paginas = paginasDeAlta(plantilla, empresa);
  const inst: Instantanea = {
    sitio: { id: 'ejemplo', nombre, direccion, plantilla, diseno: { color_principal: principal, color_acento: acento }, seo: {} },
    empresa,
    paginas: paginas.map((p, i) => ({
      id: `p${i}`, titulo: p.titulo, ruta: p.ruta, es_inicio: p.es_inicio, en_menu: p.en_menu, tipo: p.tipo,
      seo_titulo: null, seo_descripcion: null,
      secciones: p.secciones.map((s, j) => {
        const v = validarContenido(s.tipo, s.contenido);
        return { id: `s${i}-${j}`, tipo: s.tipo, contenido: v.ok ? v.contenido : s.contenido };
      }),
    })),
  };
  return generarPagina(inst, '', { imagenes: {}, modo: 'vista-previa' }) ?? '';
}
