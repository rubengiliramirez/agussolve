import { CSS_BASE, PINTORES_BASE } from '@/lib/web/plantillas/base';
import { comercio } from '@/lib/web/plantillas/comercio';
import { paginasLegales } from '@/lib/web/plantillas/comun';
import { portfolio } from '@/lib/web/plantillas/portfolio';
import { profesional } from '@/lib/web/plantillas/profesional';
import type { DefinicionPlantilla, EmpresaWeb, PaginaInicial, Pintor } from '@/lib/web/tipos';
import type { TipoSeccion } from '@/types/web';

/**
 * Registro de plantillas (DW4). La tabla plantillas_web es el catálogo que
 * ve el usuario; aquí está el código de cada una, con la misma clave.
 *
 * Añadir una plantilla = un archivo en esta carpeta, una línea aquí y una fila
 * en plantillas_web.
 */
export const PLANTILLAS: Record<string, DefinicionPlantilla> = { profesional, comercio, portfolio };

export function plantillaDe(clave: string): DefinicionPlantilla {
  return PLANTILLAS[clave] ?? profesional;
}

export function existePlantilla(clave: string): boolean {
  return clave in PLANTILLAS;
}

/** La función que pinta un tipo de sección en una plantilla (la suya o la base). */
export function pintorDe(plantilla: DefinicionPlantilla, tipo: TipoSeccion): Pintor {
  return plantilla.pintores?.[tipo] ?? PINTORES_BASE[tipo];
}

export function cssDe(plantilla: DefinicionPlantilla): string {
  return CSS_BASE + plantilla.css;
}

/** Todas las páginas con las que nace una web: las de la plantilla y las legales. */
export function paginasDeAlta(clave: string, empresa: EmpresaWeb): PaginaInicial[] {
  return [...plantillaDe(clave).paginasIniciales(empresa), ...paginasLegales()];
}
