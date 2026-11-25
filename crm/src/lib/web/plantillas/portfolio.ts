import { paginaContacto } from '@/lib/web/plantillas/comun';
import type { DefinicionPlantilla } from '@/lib/web/tipos';

/**
 * Portfolio: estudios creativos y fotógrafos. Las imágenes mandan: fondo
 * claro, títulos en mayúsculas y galería sin bordes.
 */
export const portfolio: DefinicionPlantilla = {
  clave: 'portfolio',
  version: 1,
  colores: { principal: '#161616', acento: '#c2362f' },
  css: `
:root{--fuente-titulos:"Helvetica Neue",Helvetica,Arial,sans-serif;
--fuente-texto:"Helvetica Neue",Helvetica,Arial,sans-serif;--radio:0}
h1,h2{text-transform:uppercase;letter-spacing:.04em}
.s:nth-of-type(even){background:var(--fondo)}
.s-portada{padding:8rem 0}
.galeria{gap:.5rem;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))}
.galeria img{aspect-ratio:1/1}
`,
  paginasIniciales: (e) => [
    {
      titulo: 'Inicio', ruta: '', es_inicio: true, en_menu: true, tipo: 'normal',
      secciones: [
        {
          tipo: 'portada',
          contenido: {
            titulo: e.nombre,
            subtitulo: '[Qué haces, en una línea: «Fotografía de producto y retrato».]',
            boton_texto: 'Ver trabajos',
            boton_enlace: '/trabajos',
          },
        },
        {
          tipo: 'texto',
          contenido: {
            titulo: 'Hola',
            cuerpo: '[Preséntate en dos o tres frases: qué haces, para quién y cómo trabajas.]',
          },
        },
      ],
    },
    {
      titulo: 'Trabajos', ruta: 'trabajos', es_inicio: false, en_menu: true, tipo: 'normal',
      secciones: [
        {
          tipo: 'texto',
          contenido: {
            titulo: '',
            cuerpo: '[Añade aquí una galería con tus trabajos desde el editor de la página.]',
          },
        },
      ],
    },
    {
      titulo: 'Sobre mí', ruta: 'sobre-mi', es_inicio: false, en_menu: true, tipo: 'normal',
      secciones: [
        {
          tipo: 'texto',
          contenido: {
            titulo: '',
            cuerpo: '[Tu trayectoria, tus clientes y tu forma de trabajar.]',
          },
        },
      ],
    },
    paginaContacto(e, 'Con cita previa'),
  ],
};
