import type { EmpresaWeb, PaginaInicial } from '@/lib/web/tipos';

/**
 * Piezas que comparten las plantillas al crear una web: los datos de contacto
 * sacados de la ficha de la empresa (ficha 12: lo que ya se sabe no se vuelve
 * a escribir) y las dos páginas legales, que se generan solas (DW14).
 *
 * Lo que solo sabe el cliente va entre corchetes, «[Servicio 1]», para que se
 * vea en la vista previa que falta por rellenar.
 */

const TELEFONO = /^\+?[0-9 ()-]{6,20}$/;
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Dirección postal en líneas: «Calle Mayor 3», «50001 Zaragoza», «Zaragoza». */
export function direccionPostal(e: EmpresaWeb): string {
  const ciudad = [e.codigo_postal, e.ciudad].filter(Boolean).join(' ');
  return [e.direccion, ciudad, e.provincia !== e.ciudad ? e.provincia : null]
    .filter((l): l is string => !!l && l.trim() !== '')
    .join('\n')
    .slice(0, 200);
}

/** Campos de contacto de la empresa que pasan la validación de la sección. */
export function contactoDe(e: EmpresaWeb): Record<string, string> {
  const datos: Record<string, string> = {};
  if (e.telefono && TELEFONO.test(e.telefono.trim())) datos.telefono = e.telefono.trim();
  if (e.email && CORREO.test(e.email.trim())) datos.email = e.email.trim();
  const direccion = direccionPostal(e);
  if (direccion) datos.direccion = direccion;
  return datos;
}

export function paginasLegales(): PaginaInicial[] {
  return [
    { titulo: 'Aviso legal', ruta: 'aviso-legal', es_inicio: false, en_menu: false, tipo: 'aviso_legal', secciones: [] },
    { titulo: 'Privacidad', ruta: 'privacidad', es_inicio: false, en_menu: false, tipo: 'privacidad', secciones: [] },
  ];
}

/** Página de contacto con formulario y, si hay dirección, «Cómo llegar». */
export function paginaContacto(e: EmpresaWeb, horario: string): PaginaInicial {
  const datos = contactoDe(e);
  return {
    titulo: 'Contacto', ruta: 'contacto', es_inicio: false, en_menu: true, tipo: 'normal',
    secciones: [
      {
        tipo: 'contacto',
        contenido: {
          titulo: 'Escríbenos',
          texto: 'Cuéntanos qué necesitas y te respondemos lo antes posible.',
          ...datos,
          horario,
          formulario: true,
        },
      },
      ...(datos.direccion ? [{ tipo: 'mapa' as const, contenido: { titulo: 'Cómo llegar', direccion: datos.direccion } }] : []),
    ],
  };
}
