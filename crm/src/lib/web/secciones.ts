import { z } from 'zod';

import { REGEX_ENLACE } from '@/lib/web/html';
import type { TipoSeccion } from '@/types/web';

/**
 * Los 10 tipos de sección de las webs (DW10).
 *
 * Cada tipo se describe UNA vez con su lista de campos. De esa lista salen:
 *   · el formulario del editor (fase 4), con sus etiquetas y ayudas;
 *   · la validación con zod, que es la que decide en la API (regla 5);
 *   · el contenido por defecto de una sección nueva.
 *
 * Añadir un tipo de sección = añadir una entrada a SECCIONES (y su forma de
 * pintarse en las plantillas). Añadir un campo = una línea en su lista.
 */

// ----------------------------------------------------------------- Campos

interface CampoBase {
  nombre: string;
  etiqueta: string;
  /** Texto de ayuda debajo del campo (ficha 3). */
  ayuda?: string;
  obligatorio?: boolean;
}

export type Campo =
  | (CampoBase & { tipo: 'texto' | 'textoLargo'; max: number })
  | (CampoBase & { tipo: 'email' | 'telefono' | 'enlace' })
  | (CampoBase & { tipo: 'imagen' })
  | (CampoBase & { tipo: 'booleano'; porDefecto: boolean })
  | (CampoBase & { tipo: 'opcion'; opciones: ReadonlyArray<{ valor: string; etiqueta: string }> })
  | (CampoBase & { tipo: 'lista'; min: number; max: number; elemento: string; campos: readonly Campo[] });

export interface DefinicionSeccion {
  tipo: TipoSeccion;
  etiqueta: string;
  descripcion: string;
  campos: readonly Campo[];
}

const titulo: Campo = { nombre: 'titulo', etiqueta: 'Título', tipo: 'texto', max: 80 };

/** Iconos que se pueden elegir en una tarjeta de servicio (se dibujan en la plantilla). */
export const ICONOS_SERVICIO = [
  { valor: 'estrella', etiqueta: 'Estrella' },
  { valor: 'check', etiqueta: 'Marca de verificación' },
  { valor: 'corazon', etiqueta: 'Corazón' },
  { valor: 'reloj', etiqueta: 'Reloj' },
  { valor: 'herramienta', etiqueta: 'Herramienta' },
  { valor: 'hoja', etiqueta: 'Hoja' },
  { valor: 'escudo', etiqueta: 'Escudo' },
  { valor: 'grafico', etiqueta: 'Gráfico' },
] as const;

export const SECCIONES: Record<TipoSeccion, DefinicionSeccion> = {
  portada: {
    tipo: 'portada',
    etiqueta: 'Portada',
    descripcion: 'Lo primero que se ve: un título grande, una frase y un botón.',
    campos: [
      { ...titulo, obligatorio: true },
      { nombre: 'subtitulo', etiqueta: 'Frase debajo del título', tipo: 'textoLargo', max: 200 },
      { nombre: 'imagen', etiqueta: 'Imagen de fondo', tipo: 'imagen' },
      { nombre: 'boton_texto', etiqueta: 'Texto del botón', tipo: 'texto', max: 30, ayuda: 'Por ejemplo, «Pide cita». Déjalo vacío si no quieres botón.' },
      { nombre: 'boton_enlace', etiqueta: 'Adónde lleva el botón', tipo: 'enlace', ayuda: 'Una página de la web (/contacto), una dirección https://, mailto: o tel:.' },
    ],
  },
  texto: {
    tipo: 'texto',
    etiqueta: 'Texto',
    descripcion: 'Uno o varios párrafos, por ejemplo «Quiénes somos».',
    campos: [
      titulo,
      {
        nombre: 'cuerpo', etiqueta: 'Texto', tipo: 'textoLargo', max: 4000, obligatorio: true,
        ayuda: 'Deja una línea en blanco entre párrafos. Puedes usar **negrita**, *cursiva* y [texto del enlace](https://…).',
      },
    ],
  },
  servicios: {
    tipo: 'servicios',
    etiqueta: 'Servicios',
    descripcion: 'Tarjetas con lo que ofrece el negocio.',
    campos: [
      titulo,
      { nombre: 'introduccion', etiqueta: 'Introducción', tipo: 'textoLargo', max: 300 },
      {
        nombre: 'elementos', etiqueta: 'Servicios', tipo: 'lista', elemento: 'servicio', min: 1, max: 12,
        campos: [
          { nombre: 'icono', etiqueta: 'Icono', tipo: 'opcion', opciones: ICONOS_SERVICIO },
          { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', max: 60, obligatorio: true },
          { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textoLargo', max: 300 },
          { nombre: 'precio', etiqueta: 'Precio', tipo: 'texto', max: 30, ayuda: 'Opcional. Por ejemplo, «Desde 25 €».' },
        ],
      },
    ],
  },
  galeria: {
    tipo: 'galeria',
    etiqueta: 'Galería',
    descripcion: 'Una cuadrícula de fotos.',
    campos: [
      titulo,
      {
        nombre: 'imagenes', etiqueta: 'Imágenes', tipo: 'lista', elemento: 'imagen', min: 1, max: 24,
        campos: [
          { nombre: 'imagen', etiqueta: 'Imagen', tipo: 'imagen', obligatorio: true },
          { nombre: 'pie', etiqueta: 'Pie de foto', tipo: 'texto', max: 120 },
        ],
      },
    ],
  },
  equipo: {
    tipo: 'equipo',
    etiqueta: 'Equipo',
    descripcion: 'Las personas del negocio, con foto y cargo.',
    campos: [
      titulo,
      {
        nombre: 'personas', etiqueta: 'Personas', tipo: 'lista', elemento: 'persona', min: 1, max: 12,
        campos: [
          { nombre: 'foto', etiqueta: 'Foto', tipo: 'imagen' },
          { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', max: 80, obligatorio: true },
          { nombre: 'cargo', etiqueta: 'Cargo', tipo: 'texto', max: 80 },
        ],
      },
    ],
  },
  opiniones: {
    tipo: 'opiniones',
    etiqueta: 'Opiniones',
    descripcion: 'Lo que dicen los clientes del negocio.',
    campos: [
      titulo,
      {
        nombre: 'citas', etiqueta: 'Opiniones', tipo: 'lista', elemento: 'opinión', min: 1, max: 8,
        ayuda: 'Solo opiniones reales de clientes, con su permiso para publicarlas.',
        campos: [
          { nombre: 'texto', etiqueta: 'Opinión', tipo: 'textoLargo', max: 400, obligatorio: true },
          { nombre: 'autor', etiqueta: 'Quién la escribió', tipo: 'texto', max: 80, obligatorio: true },
        ],
      },
    ],
  },
  precios: {
    tipo: 'precios',
    etiqueta: 'Precios',
    descripcion: 'De 1 a 4 planes o tarifas para comparar.',
    campos: [
      titulo,
      {
        nombre: 'planes', etiqueta: 'Planes', tipo: 'lista', elemento: 'plan', min: 1, max: 4,
        campos: [
          { nombre: 'nombre', etiqueta: 'Nombre del plan', tipo: 'texto', max: 40, obligatorio: true },
          { nombre: 'precio', etiqueta: 'Precio', tipo: 'texto', max: 30, obligatorio: true, ayuda: 'Por ejemplo, «29 €».' },
          { nombre: 'periodo', etiqueta: 'Periodo', tipo: 'texto', max: 30, ayuda: 'Por ejemplo, «al mes».' },
          { nombre: 'caracteristicas', etiqueta: 'Qué incluye', tipo: 'textoLargo', max: 600, ayuda: 'Una cosa por línea.' },
          { nombre: 'destacado', etiqueta: 'Destacar este plan', tipo: 'booleano', porDefecto: false },
        ],
      },
    ],
  },
  preguntas: {
    tipo: 'preguntas',
    etiqueta: 'Preguntas frecuentes',
    descripcion: 'Preguntas que se despliegan para ver la respuesta.',
    campos: [
      titulo,
      {
        nombre: 'pares', etiqueta: 'Preguntas', tipo: 'lista', elemento: 'pregunta', min: 1, max: 20,
        campos: [
          { nombre: 'pregunta', etiqueta: 'Pregunta', tipo: 'texto', max: 200, obligatorio: true },
          { nombre: 'respuesta', etiqueta: 'Respuesta', tipo: 'textoLargo', max: 1000, obligatorio: true },
        ],
      },
    ],
  },
  contacto: {
    tipo: 'contacto',
    etiqueta: 'Contacto',
    descripcion: 'Teléfono, correo, horario y, si quieres, un formulario.',
    campos: [
      titulo,
      { nombre: 'texto', etiqueta: 'Texto de introducción', tipo: 'textoLargo', max: 300 },
      { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'telefono' },
      { nombre: 'email', etiqueta: 'Correo', tipo: 'email' },
      { nombre: 'direccion', etiqueta: 'Dirección', tipo: 'textoLargo', max: 200 },
      { nombre: 'horario', etiqueta: 'Horario', tipo: 'textoLargo', max: 400, ayuda: 'Una línea por día o grupo de días. Por ejemplo, «Lunes a viernes: 8:00–14:00».' },
      {
        nombre: 'formulario', etiqueta: 'Mostrar formulario de contacto', tipo: 'booleano', porDefecto: true,
        ayuda: 'Los mensajes llegan a Web › Mensajes del CRM.',
      },
    ],
  },
  mapa: {
    tipo: 'mapa',
    etiqueta: 'Cómo llegar',
    descripcion: 'La dirección con un enlace al mapa (sin incrustar mapas que pongan cookies).',
    campos: [
      titulo,
      { nombre: 'direccion', etiqueta: 'Dirección', tipo: 'textoLargo', max: 200, obligatorio: true },
    ],
  },
};

export const TIPOS_SECCION = Object.keys(SECCIONES) as TipoSeccion[];

export function esTipoSeccion(valor: unknown): valor is TipoSeccion {
  return typeof valor === 'string' && valor in SECCIONES;
}

// --------------------------------------------------- Validación con zod

const REGEX_TELEFONO = /^\+?[0-9 ()-]{6,20}$/;

/** Campo opcional: '', null (una imagen quitada) o ausente se guardan como ausentes. */
function opcional<T extends z.ZodTypeAny>(esquema: T) {
  return z.preprocess((v) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v), esquema.optional());
}

function esquemaCampo(campo: Campo): z.ZodTypeAny {
  const falta = `Falta «${campo.etiqueta.toLowerCase()}».`;
  let base: z.ZodTypeAny;

  switch (campo.tipo) {
    case 'texto':
    case 'textoLargo':
      base = z.string(falta).trim().min(1, falta).max(campo.max, `«${campo.etiqueta}» admite como máximo ${campo.max} caracteres.`);
      break;
    case 'email':
      base = z.string(falta).trim().max(254).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Escribe un correo completo, por ejemplo hola@panaderia.es.');
      break;
    case 'telefono':
      base = z.string(falta).trim().regex(REGEX_TELEFONO, 'Escribe solo números, espacios y, si quieres, el prefijo +34.');
      break;
    case 'enlace':
      base = z.string(falta).trim().max(300).regex(
        REGEX_ENLACE,
        'El enlace debe ser una página de la web (/contacto), una dirección https://, mailto: o tel:.',
      );
      break;
    case 'imagen':
      base = z.string(falta).uuid('Elige una imagen de la biblioteca de la web.');
      break;
    case 'booleano':
      // Los formularios mandan 'on' / 'true'; el JSON, true/false
      return z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()).default(campo.porDefecto);
    case 'opcion': {
      const valores = campo.opciones.map((o) => o.valor) as [string, ...string[]];
      base = z.enum(valores, 'Elige una de las opciones.');
      break;
    }
    case 'lista':
      base = z.array(esquemaObjeto(campo.campos))
        .min(campo.min, `Añade al menos ${campo.min === 1 ? 'un' : campo.min} ${campo.elemento}.`)
        .max(campo.max, `Como máximo ${campo.max} en «${campo.etiqueta}».`);
      return campo.obligatorio || campo.min > 0 ? base : opcional(base);
  }

  return campo.obligatorio ? base : opcional(base);
}

function esquemaObjeto(campos: readonly Campo[]) {
  // strip: cualquier clave que no esté en la definición se descarta
  return z.object(Object.fromEntries(campos.map((c) => [c.nombre, esquemaCampo(c)])));
}

const ESQUEMAS: Record<string, z.ZodTypeAny> = Object.fromEntries(
  TIPOS_SECCION.map((t) => [t, esquemaObjeto(SECCIONES[t].campos)]),
);

export type ResultadoValidacion =
  | { ok: true; contenido: Record<string, unknown> }
  /** errores: ruta del campo («elementos.2.nombre») → mensaje para ponerlo junto a él (ficha 4). */
  | { ok: false; errores: Record<string, string> };

/** La API decide: el contenido se guarda solo si pasa por aquí (regla 5). */
export function validarContenido(tipo: TipoSeccion, contenido: unknown): ResultadoValidacion {
  const r = ESQUEMAS[tipo].safeParse(contenido ?? {});
  // El paso por JSON quita los campos opcionales vacíos (undefined): se guarda lo que se ve
  if (r.success) return { ok: true, contenido: JSON.parse(JSON.stringify(r.data)) as Record<string, unknown> };
  const errores: Record<string, string> = {};
  for (const problema of r.error.issues) {
    const ruta = problema.path.join('.') || '_';
    errores[ruta] ??= problema.message;
  }
  return { ok: false, errores };
}

// ----------------------------------------------------- Valores por defecto

function vacio(campo: Campo, ejemplo: boolean): unknown {
  switch (campo.tipo) {
    case 'booleano': return campo.porDefecto;
    case 'opcion': return campo.opciones[0].valor;
    case 'lista': return Array.from({ length: campo.min }, () => valoresIniciales(campo.campos, ejemplo));
    case 'imagen': return null;
    case 'texto':
    case 'textoLargo':
      // Con «ejemplo», lo obligatorio lleva un marcador visible en la vista previa: «[Título]»
      return ejemplo && campo.obligatorio ? `[${campo.etiqueta}]` : '';
    default: return '';
  }
}

/** Valores de partida de un grupo de campos (un elemento nuevo de una lista, por ejemplo). */
export function valoresIniciales(campos: readonly Campo[], ejemplo = false): Record<string, unknown> {
  return Object.fromEntries(campos.map((c) => [c.nombre, vacio(c, ejemplo)]));
}

/**
 * Contenido de una sección recién añadida. Lo obligatorio sale con un marcador
 * entre corchetes para que se vea en la vista previa qué falta por escribir.
 */
export function contenidoInicial(tipo: TipoSeccion): Record<string, unknown> {
  return valoresIniciales(SECCIONES[tipo].campos, true);
}

/** Resumen de una línea para la lista de secciones del editor. */
export function resumenSeccion(tipo: TipoSeccion, contenido: Record<string, unknown>): string {
  for (const clave of ['titulo', 'cuerpo', 'direccion', 'texto']) {
    const v = contenido[clave];
    if (typeof v === 'string' && v.trim()) return v.trim().replace(/\s+/g, ' ').slice(0, 60);
  }
  return SECCIONES[tipo].descripcion;
}

/** Ids de imagen que usa un contenido (para comprobar el texto alternativo al publicar). */
export function imagenesDe(tipo: TipoSeccion, contenido: Record<string, unknown>): string[] {
  const ids: string[] = [];
  const recorrer = (campos: readonly Campo[], datos: Record<string, unknown> | undefined) => {
    if (!datos) return;
    for (const c of campos) {
      const v = datos[c.nombre];
      if (c.tipo === 'imagen' && typeof v === 'string' && v) ids.push(v);
      if (c.tipo === 'lista' && Array.isArray(v)) v.forEach((e) => recorrer(c.campos, e as Record<string, unknown>));
    }
  };
  recorrer(SECCIONES[tipo].campos, contenido);
  return ids;
}
