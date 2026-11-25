import { paginaContacto } from '@/lib/web/plantillas/comun';
import type { DefinicionPlantilla } from '@/lib/web/tipos';

/**
 * Profesional: consultorías, despachos y clínicas. Seria y clara: mucho
 * blanco, tipografía del sistema y tarjetas con borde fino.
 */
export const profesional: DefinicionPlantilla = {
  clave: 'profesional',
  version: 1,
  colores: { principal: '#1f3a5f', acento: '#2a7d72' },
  css: `
:root{--fuente-titulos:"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;
--fuente-texto:"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;--radio:6px}
h1,h2{letter-spacing:-.01em}
.s-servicios .tarjeta{border-top:4px solid var(--ca)}
`,
  paginasIniciales: (e) => [
    {
      titulo: 'Inicio', ruta: '', es_inicio: true, en_menu: true, tipo: 'normal',
      secciones: [
        {
          tipo: 'portada',
          contenido: {
            titulo: e.nombre,
            subtitulo: 'Te ayudamos con [lo que hacéis]. Cuéntanos tu caso y te respondemos en 24 horas.',
            boton_texto: 'Pide información',
            boton_enlace: '/contacto',
          },
        },
        {
          tipo: 'servicios',
          contenido: {
            titulo: 'Qué hacemos',
            elementos: [
              { icono: 'check', nombre: '[Servicio 1]', descripcion: '[Explica en una o dos frases qué incluye.]' },
              { icono: 'grafico', nombre: '[Servicio 2]', descripcion: '[Explica en una o dos frases qué incluye.]' },
              { icono: 'escudo', nombre: '[Servicio 3]', descripcion: '[Explica en una o dos frases qué incluye.]' },
            ],
          },
        },
        {
          tipo: 'texto',
          contenido: {
            titulo: 'Por qué elegirnos',
            cuerpo: '[Cuenta en pocas líneas vuestra experiencia, cómo trabajáis y qué os diferencia.]',
          },
        },
      ],
    },
    {
      titulo: 'Servicios', ruta: 'servicios', es_inicio: false, en_menu: true, tipo: 'normal',
      secciones: [
        {
          tipo: 'servicios',
          contenido: {
            titulo: 'Lo que ofrecemos',
            introduccion: '[Una frase que resuma a quién ayudáis.]',
            elementos: [
              { icono: 'check', nombre: '[Servicio 1]', descripcion: '[Qué incluye y para quién es.]', precio: '' },
              { icono: 'grafico', nombre: '[Servicio 2]', descripcion: '[Qué incluye y para quién es.]', precio: '' },
            ],
          },
        },
        {
          tipo: 'preguntas',
          contenido: {
            titulo: 'Preguntas frecuentes',
            pares: [
              { pregunta: '¿Cuánto cuesta la primera consulta?', respuesta: '[Respuesta.]' },
              { pregunta: '¿Cuánto tardáis en responder?', respuesta: '[Respuesta.]' },
            ],
          },
        },
      ],
    },
    {
      titulo: 'Equipo', ruta: 'equipo', es_inicio: false, en_menu: true, tipo: 'normal',
      secciones: [
        {
          tipo: 'equipo',
          contenido: {
            titulo: 'Nuestro equipo',
            personas: [
              { nombre: '[Nombre y apellidos]', cargo: '[Cargo]' },
              { nombre: '[Nombre y apellidos]', cargo: '[Cargo]' },
            ],
          },
        },
      ],
    },
    paginaContacto(e, 'Lunes a viernes: 9:00–14:00 y 16:00–19:00'),
  ],
};
