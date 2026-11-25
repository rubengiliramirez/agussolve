import { contactoDe, paginaContacto } from '@/lib/web/plantillas/comun';
import type { DefinicionPlantilla } from '@/lib/web/tipos';

/**
 * Comercio: panaderías, tiendas y restaurantes. Cercana: títulos con serifa,
 * esquinas redondeadas y el horario y el mapa ya en la portada.
 */
export const comercio: DefinicionPlantilla = {
  clave: 'comercio',
  version: 1,
  colores: { principal: '#6b3410', acento: '#b5531c' },
  css: `
:root{--fuente-titulos:Georgia,"Iowan Old Style","Palatino Linotype",serif;
--fuente-texto:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;--radio:14px}
.s-portada{text-align:center}
.s-portada h1,.s-portada .entradilla{margin-left:auto;margin-right:auto}
.tarjeta{box-shadow:0 2px 0 var(--borde)}
.s-contacto .horario li{padding:.2rem 0;border-bottom:1px dashed var(--borde)}
`,
  paginasIniciales: (e) => {
    const contacto = contactoDe(e);
    return [
      {
        titulo: 'Inicio', ruta: '', es_inicio: true, en_menu: true, tipo: 'normal',
        secciones: [
          {
            tipo: 'portada',
            contenido: {
              titulo: e.nombre,
              subtitulo: '[Una frase sobre lo que hacéis: «Pan de masa madre hecho cada mañana».]',
              boton_texto: 'Cómo llegar',
              boton_enlace: '/contacto',
            },
          },
          {
            tipo: 'contacto',
            contenido: {
              titulo: 'Visítanos',
              ...contacto,
              horario: 'Lunes a viernes: 8:00–14:00 y 17:00–20:30\nSábados: 9:00–14:00\nDomingos: cerrado',
              formulario: false,
            },
          },
          ...(contacto.direccion
            ? [{ tipo: 'mapa' as const, contenido: { titulo: 'Dónde estamos', direccion: contacto.direccion } }]
            : []),
        ],
      },
      {
        titulo: 'Productos', ruta: 'productos', es_inicio: false, en_menu: true, tipo: 'normal',
        secciones: [
          {
            tipo: 'servicios',
            contenido: {
              titulo: 'Nuestros productos',
              introduccion: '[Una frase sobre vuestros productos.]',
              elementos: [
                { icono: 'hoja', nombre: '[Producto 1]', descripcion: '[Descripción breve.]', precio: '[Precio]' },
                { icono: 'corazon', nombre: '[Producto 2]', descripcion: '[Descripción breve.]', precio: '[Precio]' },
                { icono: 'estrella', nombre: '[Producto 3]', descripcion: '[Descripción breve.]', precio: '[Precio]' },
              ],
            },
          },
        ],
      },
      paginaContacto(e, 'Lunes a viernes: 8:00–14:00 y 17:00–20:30\nSábados: 9:00–14:00'),
    ];
  },
};
