'use server';

import { revalidatePath, revalidateTag } from 'next/cache';

import { cargarBorrador, empresaWeb } from '@/lib/web/borrador';
import { existePlantilla, paginasDeAlta } from '@/lib/web/plantillas';
import { comprobarPublicacion } from '@/lib/web/publicacion';
import { contenidoInicial, esTipoSeccion, imagenesDe, validarContenido } from '@/lib/web/secciones';
import { BUCKET_WEB, esColor, problemaDireccion, rutaLibre } from '@/lib/web/utilidades';
import { fallo, OK, sesionActual, texto, tieneRol, type Resultado } from '@/lib/sesion';
import type { Instantanea } from '@/lib/web/tipos';
import type { DisenoSitio, SeccionWeb, SeoSitio, TipoSeccion } from '@/types/web';

/**
 * Acciones del módulo Web (fase 3: crear la web, sus páginas, diseño y ajustes).
 *
 * Usan la sesión de quien trabaja: RLS decide qué puede tocar cada rol y los
 * triggers de la migración 022 protegen el estado de la web y los límites.
 * Aquí se comprueban los datos para dar un mensaje claro junto al campo
 * antes de llegar a Postgres (regla 5: la API decide).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIN_PERMISO = 'Solo un comercial o un administrador puede crear y editar webs.';
const REDES = ['instagram', 'facebook', 'linkedin', 'x', 'youtube', 'tiktok'] as const;

function mensaje(error: { code?: string; message: string }): string {
  if (error.message.includes('row-level security') || error.code === '42501') return 'No tienes permiso para hacer esto.';
  if (error.code === '23505') {
    if (error.message.includes('direccion')) return 'Esa dirección ya la usa otra web. Prueba con otra.';
    if (error.message.includes('ruta')) return 'Ya hay una página con esa dirección en esta web.';
    return 'Ya existe un registro con esos datos.';
  }
  if (error.code === '23514' || error.code === '23502') return 'Revisa los datos: hay un valor que no es válido.';
  if (error.code === '23503') return 'Falta un dato relacionado (empresa, plantilla…) o ya no existe.';
  // Los mensajes de nuestros triggers ya están escritos para el usuario
  return error.message;
}

async function sesionWeb() {
  const sesion = await sesionActual();
  return {
    ...sesion,
    puedeEditar: tieneRol(sesion.perfil, 'admin', 'comercial'),
    esAdmin: tieneRol(sesion.perfil, 'admin'),
  };
}

function revalidarSitio(id: string) {
  revalidatePath('/web');
  revalidatePath(`/web/${id}`);
}

/** La web pública guarda en caché cada versión con la etiqueta web:<dirección> (DW5). */
function revalidarWebPublica(...direcciones: Array<string | null | undefined>) {
  for (const d of direcciones) if (d) revalidateTag(`web:${d}`);
}

// ===========================================================================
// DIRECCIÓN DE LA WEB
// ===========================================================================

/** Para el aviso mientras se escribe: ¿esta dirección vale y está libre? */
export async function comprobarDireccion(
  direccion: string, sitioId?: string,
): Promise<{ disponible: boolean; mensaje: string }> {
  const problema = problemaDireccion(direccion);
  if (problema) return { disponible: false, mensaje: problema };
  const { supabase } = await sesionWeb();
  let consulta = supabase.from('sitios_web').select('id').eq('direccion', direccion);
  if (sitioId && UUID.test(sitioId)) consulta = consulta.neq('id', sitioId);
  const { data } = await consulta.limit(1);
  return data && data.length
    ? { disponible: false, mensaje: 'Esa dirección ya la usa otra web.' }
    : { disponible: true, mensaje: '✓ Dirección libre' };
}

// ===========================================================================
// CREAR UNA WEB (asistente de 3 pasos)
// ===========================================================================

export async function crearSitio(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionWeb();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const empresaId = texto(formData, 'empresa_id');
  if (!empresaId || !UUID.test(empresaId)) return fallo('Elige la empresa cliente (paso 1).');
  const plantilla = texto(formData, 'plantilla') ?? '';
  if (!existePlantilla(plantilla)) return fallo('Elige una plantilla (paso 2).');
  const nombre = texto(formData, 'nombre') ?? '';
  if (nombre.length < 2 || nombre.length > 120) return fallo('El nombre de la web necesita entre 2 y 120 caracteres.');
  const direccion = (texto(formData, 'direccion') ?? '').toLowerCase();
  const problema = problemaDireccion(direccion);
  if (problema) return fallo(problema);
  const colorPrincipal = texto(formData, 'color_principal');
  const colorAcento = texto(formData, 'color_acento');
  if (!esColor(colorPrincipal) || !esColor(colorAcento)) return fallo('Elige los dos colores de la web.');

  const [empresaRes, plantillaRes] = await Promise.all([
    supabase.from('empresas')
      .select('id, nombre, cif, direccion, codigo_postal, ciudad, provincia, telefono, email_facturacion')
      .eq('id', empresaId).maybeSingle(),
    supabase.from('plantillas_web').select('clave, activa').eq('clave', plantilla).maybeSingle(),
  ]);
  if (!empresaRes.data) return fallo('No se encuentra la empresa elegida.');
  if (!plantillaRes.data?.activa) return fallo('Esa plantilla no está disponible ahora mismo. Elige otra.');

  // Páginas y secciones de la plantilla, rellenas con los datos de la empresa
  const empresa = empresaWeb(empresaRes.data as never);
  const paginas = paginasDeAlta(plantilla, empresa).map((p, i) => ({
    titulo: p.titulo, ruta: p.ruta, es_inicio: p.es_inicio, en_menu: p.en_menu, tipo: p.tipo, orden: i + 1,
    secciones: p.secciones.map((s, j) => {
      const v = validarContenido(s.tipo, s.contenido);
      if (!v.ok) throw new Error(`La plantilla ${plantilla} tiene una sección ${s.tipo} no válida: ${JSON.stringify(v.errores)}`);
      return { tipo: s.tipo, orden: j + 1, contenido: v.contenido };
    }),
  }));

  const diseno: DisenoSitio = { color_principal: colorPrincipal, color_acento: colorAcento };
  const seo: SeoSitio = { titulo: nombre.slice(0, 70), idioma: 'es' };
  const { data, error } = await supabase.rpc('crear_sitio', {
    p_datos: { empresa_id: empresaId, plantilla, nombre, direccion, diseno, seo, paginas },
  });
  if (error) return fallo(mensaje(error));

  const id = data as unknown as string;
  revalidatePath('/web');
  return { ok: true, mensaje: 'Web creada.', href: `/web/${id}`, textoHref: 'Abrir la web' };
}

// ===========================================================================
// PÁGINAS
// ===========================================================================

/** Alta o edición de una página (título, dirección, menú y SEO). */
export async function guardarPagina(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionWeb();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const id = texto(formData, 'id');
  const sitioId = texto(formData, 'sitio_id');
  if (!sitioId || !UUID.test(sitioId)) return fallo('Falta la web.');
  const titulo = texto(formData, 'titulo') ?? '';
  if (!titulo || titulo.length > 80) return fallo('El título de la página necesita entre 1 y 80 caracteres.');
  const seoTitulo = texto(formData, 'seo_titulo');
  const seoDescripcion = texto(formData, 'seo_descripcion');
  if (seoTitulo && seoTitulo.length > 70) return fallo('El título para buscadores admite como máximo 70 caracteres.');
  if (seoDescripcion && seoDescripcion.length > 160) return fallo('La descripción para buscadores admite como máximo 160 caracteres.');

  const { data: existentes } = await supabase.from('paginas_web').select('id, ruta, es_inicio, tipo, orden').eq('sitio_id', sitioId);
  const paginas = (existentes ?? []) as Array<{ id: string; ruta: string; es_inicio: boolean; tipo: string; orden: number }>;
  const actual = id ? paginas.find((p) => p.id === id) : null;
  if (id && !actual) return fallo('No se encuentra la página.');

  // La de inicio no tiene dirección; las legales conservan la suya
  let ruta = actual?.ruta ?? '';
  if (!actual?.es_inicio && actual?.tipo !== 'aviso_legal' && actual?.tipo !== 'privacidad') {
    const pedida = (texto(formData, 'ruta') ?? '').toLowerCase();
    const ocupadas = paginas.filter((p) => p.id !== id).map((p) => p.ruta);
    if (pedida) {
      if (pedida.length > 40 || !/^[a-z0-9](-?[a-z0-9])*$/.test(pedida)) {
        return fallo('La dirección de la página admite hasta 40 minúsculas sin tilde, números y guiones sueltos (por ejemplo, sobre-nosotros).');
      }
      if (ocupadas.includes(pedida)) return fallo(`Ya hay otra página en /${pedida}. Elige otra dirección.`);
      ruta = pedida;
    } else {
      ruta = rutaLibre(titulo, ocupadas);
    }
  }

  const datos = {
    titulo,
    ruta,
    en_menu: formData.get('en_menu') === 'on',
    seo_titulo: seoTitulo,
    seo_descripcion: seoDescripcion,
  };
  const { error } = actual
    ? await supabase.from('paginas_web').update(datos).eq('id', actual.id)
    : await supabase.from('paginas_web').insert({
        ...datos, sitio_id: sitioId, tipo: 'normal', es_inicio: false,
        orden: Math.max(0, ...paginas.filter((p) => p.tipo === 'normal').map((p) => p.orden)) + 1,
      });
  if (error) return fallo(mensaje(error));

  revalidarSitio(sitioId);
  return { ok: true, mensaje: actual ? '✓ Página guardada.' : `✓ Página «${titulo}» creada en /${ruta}.` };
}

/** Sube o baja una página en el menú (intercambia su orden con la vecina). */
export async function moverPagina(id: string, sentido: 'arriba' | 'abajo'): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Página no válida.');

  const { data: pagina } = await supabase.from('paginas_web').select('id, sitio_id').eq('id', id).maybeSingle();
  if (!pagina) return fallo('No se encuentra la página.');
  const { data: todas } = await supabase.from('paginas_web').select('id, orden')
    .eq('sitio_id', pagina.sitio_id).eq('tipo', 'normal').order('orden').order('fecha_creacion');
  const lista = (todas ?? []) as Array<{ id: string; orden: number }>;
  const i = lista.findIndex((p) => p.id === id);
  const j = sentido === 'arriba' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= lista.length) return OK;

  // Se renumeran todas (1, 2, 3…) para que dos páginas nunca compartan orden
  [lista[i], lista[j]] = [lista[j], lista[i]];
  for (const [n, p] of lista.entries()) {
    const { error } = await supabase.from('paginas_web').update({ orden: n + 1 }).eq('id', p.id);
    if (error) return fallo(mensaje(error));
  }
  revalidarSitio(pagina.sitio_id);
  return OK;
}

/** Borra una página y sus secciones. La de inicio y las legales no se borran. */
export async function borrarPagina(id: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Página no válida.');

  const { data: pagina } = await supabase.from('paginas_web').select('id, sitio_id, titulo, es_inicio, tipo').eq('id', id).maybeSingle();
  if (!pagina) return fallo('No se encuentra la página.');
  if (pagina.es_inicio) return fallo('La página de inicio no se puede borrar: toda web necesita una.');
  if (pagina.tipo !== 'normal') return fallo('Las páginas legales se generan solas y no se pueden borrar.');

  const { error } = await supabase.from('paginas_web').delete().eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarSitio(pagina.sitio_id);
  return { ok: true, mensaje: `✓ Página «${pagina.titulo}» borrada.` };
}

// ===========================================================================
// DISEÑO (colores, logo y redes)
// ===========================================================================

export async function guardarDiseno(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionWeb();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const sitioId = texto(formData, 'sitio_id');
  if (!sitioId || !UUID.test(sitioId)) return fallo('Falta la web.');
  const principal = texto(formData, 'color_principal');
  const acento = texto(formData, 'color_acento');
  if (!esColor(principal)) return fallo('El color principal debe tener el formato #1f3a5f.');
  if (!esColor(acento)) return fallo('El color de acento debe tener el formato #2a7d72.');

  const logo = texto(formData, 'logo_recurso_id');
  if (logo && !UUID.test(logo)) return fallo('El logo no es válido.');
  if (logo) {
    const { data } = await supabase.from('recursos_web').select('id').eq('id', logo).eq('sitio_id', sitioId).maybeSingle();
    if (!data) return fallo('El logo no es de esta web. Súbelo otra vez.');
  }

  const redes: DisenoSitio['redes'] = {};
  for (const red of REDES) {
    const url = texto(formData, `red_${red}`);
    if (!url) continue;
    if (!/^https:\/\/[^\s"'<>]+$/i.test(url) || url.length > 300) {
      return fallo(`El enlace de ${red === 'x' ? 'X' : red[0].toUpperCase() + red.slice(1)} debe empezar por https://`);
    }
    redes[red] = url;
  }

  const diseno: DisenoSitio = { color_principal: principal, color_acento: acento, logo_recurso_id: logo, redes };
  const { error } = await supabase.from('sitios_web').update({ diseno }).eq('id', sitioId);
  if (error) return fallo(mensaje(error));
  revalidarSitio(sitioId);
  return { ok: true, mensaje: '✓ Diseño guardado.' };
}

/**
 * Registra una imagen que el navegador ya ha subido al bucket «web» (como
 * SubidaArchivo en RRHH: el archivo no pasa por Vercel). Devuelve su id.
 */
export async function registrarImagen(datos: {
  sitio_id: string; ruta: string; nombre_original: string; tipo_mime: string;
  bytes: number; ancho: number | null; alto: number | null; texto_alternativo: string | null;
}): Promise<Resultado & { id?: string }> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(datos.sitio_id) || !datos.ruta.startsWith(`${datos.sitio_id}/`)) return fallo('Imagen no válida.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(datos.tipo_mime)) return fallo('Solo se admiten imágenes JPG, PNG o WebP.');
  if (datos.bytes > 2 * 1024 * 1024) return fallo('La imagen pesa más de 2 MB.');

  const { data, error } = await supabase.from('recursos_web').insert({
    sitio_id: datos.sitio_id,
    ruta: datos.ruta,
    nombre_original: datos.nombre_original.slice(0, 200),
    tipo_mime: datos.tipo_mime,
    bytes: datos.bytes,
    ancho: datos.ancho,
    alto: datos.alto,
    texto_alternativo: datos.texto_alternativo?.slice(0, 200) || null,
  }).select('id').single();
  if (error) {
    // Si no se pudo registrar, la imagen subida no sirve: se quita del bucket
    await supabase.storage.from(BUCKET_WEB).remove([datos.ruta]);
    return fallo(mensaje(error));
  }
  revalidarSitio(datos.sitio_id);
  return { ok: true, id: data.id as string };
}

// ===========================================================================
// AJUSTES
// ===========================================================================

export async function guardarAjustes(formData: FormData): Promise<Resultado> {
  const { supabase, perfil, puedeEditar } = await sesionWeb();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);

  const sitioId = texto(formData, 'sitio_id');
  if (!sitioId || !UUID.test(sitioId)) return fallo('Falta la web.');
  const nombre = texto(formData, 'nombre') ?? '';
  if (nombre.length < 2 || nombre.length > 120) return fallo('El nombre de la web necesita entre 2 y 120 caracteres.');
  const direccion = (texto(formData, 'direccion') ?? '').toLowerCase();
  const problema = problemaDireccion(direccion);
  if (problema) return fallo(problema);
  const plantilla = texto(formData, 'plantilla') ?? '';
  if (!existePlantilla(plantilla)) return fallo('Elige una plantilla.');
  const suscripcion = texto(formData, 'suscripcion_id');
  if (suscripcion && !UUID.test(suscripcion)) return fallo('La suscripción no es válida.');
  const seoTitulo = texto(formData, 'seo_titulo');
  const seoDescripcion = texto(formData, 'seo_descripcion');
  if (seoTitulo && seoTitulo.length > 70) return fallo('El título para buscadores admite como máximo 70 caracteres.');
  if (seoDescripcion && seoDescripcion.length > 160) return fallo('La descripción para buscadores admite como máximo 160 caracteres.');

  const { data: actual } = await supabase.from('sitios_web').select('empresa_id, plantilla, direccion').eq('id', sitioId).maybeSingle();
  if (!actual) return fallo('No se encuentra la web.');
  if (plantilla !== actual.plantilla) {
    const { data: p } = await supabase.from('plantillas_web').select('activa').eq('clave', plantilla).maybeSingle();
    if (!p?.activa) return fallo('Esa plantilla no está disponible ahora mismo.');
  }
  if (suscripcion) {
    const { data: s } = await supabase.from('suscripciones').select('empresa_id').eq('id', suscripcion).maybeSingle();
    if (!s || s.empresa_id !== actual.empresa_id) return fallo('La suscripción tiene que ser de la misma empresa que la web.');
  }

  const seo: SeoSitio = { titulo: seoTitulo ?? undefined, descripcion: seoDescripcion ?? undefined, idioma: 'es' };
  const { error } = await supabase.from('sitios_web').update({
    nombre, direccion, plantilla, suscripcion_id: suscripcion, seo,
  }).eq('id', sitioId);
  if (error) return fallo(mensaje(error));
  revalidarSitio(sitioId);
  // La web publicada se busca por su dirección: la vieja deja de responder y la nueva empieza
  if (direccion !== actual.direccion) revalidarWebPublica(actual.direccion as string, direccion);
  return { ok: true, mensaje: '✓ Ajustes guardados.' };
}

// ===========================================================================
// BORRAR LA WEB (DW15: solo el administrador, con confirmación)
// ===========================================================================

export async function borrarSitio(id: string): Promise<Resultado> {
  const { supabase, esAdmin } = await sesionWeb();
  if (!esAdmin) return fallo('Solo un administrador puede borrar una web.');
  if (!UUID.test(id)) return fallo('Web no válida.');

  const { data: recursos } = await supabase.from('recursos_web').select('ruta').eq('sitio_id', id);
  const { data, error } = await supabase.from('sitios_web').delete().eq('id', id).select('nombre, direccion');
  if (error) return fallo(mensaje(error));
  if (!data?.length) return fallo('No se pudo borrar la web (puede que ya no exista).');

  // Las imágenes del bucket no se van en cascada: se quitan aparte
  const rutas = (recursos ?? []).map((r) => r.ruta as string);
  if (rutas.length) await supabase.storage.from(BUCKET_WEB).remove(rutas);

  revalidarWebPublica(data[0].direccion as string);
  revalidatePath('/web');
  return { ok: true, mensaje: `✓ Web «${data[0].nombre}» borrada.`, href: '/web' };
}

// ===========================================================================
// SECCIONES (fase 4: el editor de cada página)
// ===========================================================================

type Supabase = Awaited<ReturnType<typeof sesionWeb>>['supabase'];

function revalidarEditor(sitioId: string, paginaId: string) {
  revalidatePath(`/web/${sitioId}`);
  revalidatePath(`/web/${sitioId}/paginas/${paginaId}`);
}

/** La página (con su web) a la que pertenece una sección, o null si no existe o RLS no deja verla. */
async function paginaDeSeccion(supabase: Supabase, seccionId: string) {
  const { data } = await supabase.from('secciones_web')
    .select('id, tipo, pagina_id, pagina:paginas_web(id, sitio_id, tipo)')
    .eq('id', seccionId).maybeSingle();
  if (!data) return null;
  const pagina = data.pagina as unknown as { id: string; sitio_id: string; tipo: string } | null;
  return pagina ? { tipo: data.tipo as TipoSeccion, pagina } : null;
}

/** Renumera las secciones de una página (1, 2, 3…) en el orden dado. */
async function renumerar(supabase: Supabase, ids: string[]): Promise<string | null> {
  for (const [n, id] of ids.entries()) {
    const { error } = await supabase.from('secciones_web').update({ orden: n + 1 }).eq('id', id);
    if (error) return mensaje(error);
  }
  return null;
}

/**
 * Guarda el contenido de una sección. La API decide (regla 5): se valida con
 * el esquema de su tipo y, si algo falla, se devuelve el error de cada campo
 * para enseñarlo junto a él (ficha 4).
 */
export async function guardarSeccion(
  id: string, contenido: unknown,
): Promise<Resultado & { errores?: Record<string, string> }> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Sección no válida.');

  const actual = await paginaDeSeccion(supabase, id);
  if (!actual) return fallo('No se encuentra la sección.');
  const v = validarContenido(actual.tipo, contenido);
  if (!v.ok) {
    const n = Object.keys(v.errores).length;
    return { ok: false, error: n === 1 ? 'Hay un campo por revisar.' : `Hay ${n} campos por revisar.`, errores: v.errores };
  }

  // Las imágenes tienen que ser de la biblioteca de ESTA web
  const ids = imagenesDe(actual.tipo, v.contenido);
  if (ids.length) {
    const { data } = await supabase.from('recursos_web').select('id').eq('sitio_id', actual.pagina.sitio_id).in('id', ids);
    if ((data ?? []).length !== new Set(ids).size) return fallo('Alguna imagen no es de esta web. Elígela de su biblioteca.');
  }

  const { error } = await supabase.from('secciones_web').update({ contenido: v.contenido }).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarEditor(actual.pagina.sitio_id, actual.pagina.id);
  return { ok: true, mensaje: '✓ Sección guardada.' };
}

/** Añade una sección nueva detrás de `despuesDe` (o al final) y la devuelve. */
export async function anadirSeccion(
  paginaId: string, tipo: string, despuesDe: string | null,
): Promise<Resultado & { seccion?: SeccionWeb }> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(paginaId)) return fallo('Página no válida.');
  if (!esTipoSeccion(tipo)) return fallo('Ese tipo de sección no existe.');

  const { data: pagina } = await supabase.from('paginas_web').select('id, sitio_id, tipo').eq('id', paginaId).maybeSingle();
  if (!pagina) return fallo('No se encuentra la página.');
  if (pagina.tipo !== 'normal') return fallo('Las páginas legales se generan solas: no admiten secciones.');

  const { data: existentes } = await supabase.from('secciones_web').select('id')
    .eq('pagina_id', paginaId).order('orden').order('fecha_creacion');
  const orden = (existentes ?? []).map((x) => x.id as string);

  const { data, error } = await supabase.from('secciones_web')
    .insert({ pagina_id: paginaId, tipo, orden: orden.length + 1, contenido: contenidoInicial(tipo) })
    .select('*').single();
  if (error) return fallo(mensaje(error));

  const nueva = data as SeccionWeb;
  const posicion = despuesDe ? orden.indexOf(despuesDe) + 1 : orden.length;
  if (posicion > 0 && posicion < orden.length) {
    orden.splice(posicion, 0, nueva.id);
    const fallido = await renumerar(supabase, orden);
    if (fallido) return fallo(fallido);
  }
  revalidarEditor(pagina.sitio_id, paginaId);
  return { ok: true, seccion: nueva };
}

/** Guarda el orden de las secciones (arrastrando o con «Subir» y «Bajar»). */
export async function ordenarSecciones(paginaId: string, ids: string[]): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(paginaId) || !ids.every((x) => UUID.test(x))) return fallo('Orden no válido.');

  const { data: pagina } = await supabase.from('paginas_web').select('sitio_id').eq('id', paginaId).maybeSingle();
  if (!pagina) return fallo('No se encuentra la página.');
  const { data: actuales } = await supabase.from('secciones_web').select('id').eq('pagina_id', paginaId);
  const conjunto = new Set((actuales ?? []).map((x) => x.id as string));
  if (ids.length !== conjunto.size || !ids.every((x) => conjunto.has(x))) {
    return fallo('La página ha cambiado mientras la editabas. Recarga para ver el orden actual.');
  }
  const fallido = await renumerar(supabase, ids);
  if (fallido) return fallo(fallido);
  revalidarEditor(pagina.sitio_id, paginaId);
  return OK;
}

/** Oculta o vuelve a mostrar una sección sin borrarla. */
export async function cambiarVisibilidadSeccion(id: string, visible: boolean): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Sección no válida.');
  const actual = await paginaDeSeccion(supabase, id);
  if (!actual) return fallo('No se encuentra la sección.');
  const { error } = await supabase.from('secciones_web').update({ visible }).eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarEditor(actual.pagina.sitio_id, actual.pagina.id);
  return { ok: true, mensaje: visible ? '✓ Sección visible.' : '✓ Sección oculta: no saldrá en la web.' };
}

export async function borrarSeccion(id: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Sección no válida.');
  const actual = await paginaDeSeccion(supabase, id);
  if (!actual) return fallo('No se encuentra la sección.');
  const { error } = await supabase.from('secciones_web').delete().eq('id', id);
  if (error) return fallo(mensaje(error));
  revalidarEditor(actual.pagina.sitio_id, actual.pagina.id);
  return { ok: true, mensaje: '✓ Sección borrada.' };
}

// ===========================================================================
// BIBLIOTECA DE IMÁGENES
// ===========================================================================

export async function guardarTextoAlternativo(id: string, texto: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Imagen no válida.');
  const limpio = texto.trim();
  if (limpio.length > 200) return fallo('El texto alternativo admite como máximo 200 caracteres.');
  const { data, error } = await supabase.from('recursos_web')
    .update({ texto_alternativo: limpio || null }).eq('id', id).select('sitio_id');
  if (error) return fallo(mensaje(error));
  if (!data?.length) return fallo('No se encuentra la imagen.');
  revalidatePath(`/web/${data[0].sitio_id}`);
  return { ok: true, mensaje: limpio ? '✓ Texto alternativo guardado.' : 'Texto alternativo quitado.' };
}

const EN_PUBLICADA = 'la versión publicada';

/** Dónde se usa una imagen: en el logo, en qué páginas o en la versión publicada (para no borrarla en uso). */
async function usosDeImagen(supabase: Supabase, sitioId: string, recursoId: string): Promise<string[]> {
  const [{ data: sitio }, { data: paginas }] = await Promise.all([
    supabase.from('sitios_web').select('diseno, version_publicada').eq('id', sitioId).maybeSingle(),
    supabase.from('paginas_web').select('id, titulo').eq('sitio_id', sitioId),
  ]);
  const usos: string[] = [];
  if ((sitio?.diseno as DisenoSitio | undefined)?.logo_recurso_id === recursoId) usos.push('el logo');
  const listaPaginas = (paginas ?? []) as Array<{ id: string; titulo: string }>;
  if (listaPaginas.length) {
    const { data: secciones } = await supabase.from('secciones_web').select('pagina_id, tipo, contenido')
      .in('pagina_id', listaPaginas.map((p) => p.id));
    for (const s of (secciones ?? []) as Array<{ pagina_id: string; tipo: TipoSeccion; contenido: Record<string, unknown> }>) {
      if (imagenesDe(s.tipo, s.contenido).includes(recursoId)) {
        const titulo = listaPaginas.find((p) => p.id === s.pagina_id)?.titulo ?? 'una página';
        const uso = `la página «${titulo}»`;
        if (!usos.includes(uso)) usos.push(uso);
      }
    }
  }
  // La versión publicada también la usa hasta que se vuelva a publicar sin ella
  if (sitio?.version_publicada) {
    const { data: version } = await supabase.from('versiones_web').select('instantanea')
      .eq('sitio_id', sitioId).eq('numero', sitio.version_publicada as number).maybeSingle();
    const inst = version?.instantanea as Instantanea | undefined;
    const enPublicada = !!inst && (inst.sitio?.diseno?.logo_recurso_id === recursoId
      || inst.paginas.some((p) => p.secciones.some((s) => imagenesDe(s.tipo, s.contenido).includes(recursoId))));
    if (enPublicada) usos.push(EN_PUBLICADA);
  }
  return usos;
}

/** Borra una imagen de la biblioteca si no se usa en ningún sitio. */
export async function borrarImagen(id: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(id)) return fallo('Imagen no válida.');
  const { data: recurso } = await supabase.from('recursos_web').select('id, sitio_id, ruta').eq('id', id).maybeSingle();
  if (!recurso) return fallo('No se encuentra la imagen.');

  const usos = await usosDeImagen(supabase, recurso.sitio_id as string, id);
  const enPublicada = usos.includes(EN_PUBLICADA);
  const enBorrador = usos.filter((u) => u !== EN_PUBLICADA);
  if (enBorrador.length) {
    const lista = enBorrador.length > 1 ? `${enBorrador.slice(0, -1).join(', ')} y ${enBorrador[enBorrador.length - 1]}` : enBorrador[0];
    return fallo(`No se puede borrar: se usa en ${lista}. Cámbiala allí primero${enPublicada ? ' y vuelve a publicar' : ''}.`);
  }
  if (enPublicada) {
    return fallo('No se puede borrar: la web publicada todavía la enseña. Vuelve a publicar sin ella y podrás borrarla.');
  }

  const { error } = await supabase.from('recursos_web').delete().eq('id', id);
  if (error) return fallo(mensaje(error));
  await supabase.storage.from(BUCKET_WEB).remove([recurso.ruta as string]);
  revalidatePath(`/web/${recurso.sitio_id}`);
  return { ok: true, mensaje: '✓ Imagen borrada.' };
}

// ===========================================================================
// PUBLICAR (fase 5: DW6, DW8, DW13)
// ===========================================================================

const NOTA_MAXIMA = 300;

/**
 * Publica el borrador como una versión nueva. Solo el administrador (DW8):
 * lo comprueba aquí, en publicar_sitio() y en el trigger de sitios_web.
 * Antes vuelve a pasar las comprobaciones de la ficha: con un bloqueo no se publica.
 */
export async function publicarSitio(sitioId: string, nota: string): Promise<Resultado> {
  const { supabase, esAdmin } = await sesionWeb();
  if (!esAdmin) return fallo('Solo un administrador puede publicar. Usa «Solicitar publicación».');
  if (!UUID.test(sitioId)) return fallo('Web no válida.');
  const limpia = nota.trim();
  if (limpia.length > NOTA_MAXIMA) return fallo(`La nota admite como máximo ${NOTA_MAXIMA} caracteres.`);

  const borrador = await cargarBorrador(supabase, sitioId);
  if (!borrador) return fallo('No se encuentra la web.');
  const { bloqueos } = comprobarPublicacion(borrador.instantanea, borrador.imagenes, !!borrador.sitio.suscripcion_id);
  if (bloqueos.length) {
    return fallo(bloqueos.length === 1 ? `No se puede publicar: ${bloqueos[0].texto}` : `No se puede publicar: hay ${bloqueos.length} cosas por arreglar.`);
  }

  const { data: numero, error } = await supabase.rpc('publicar_sitio', { p_sitio: sitioId, p_nota: limpia || null });
  if (error) return fallo(mensaje(error));

  // Las solicitudes de publicación pendientes de esta web quedan hechas
  await supabase.from('tareas').update({ estado: 'completada' })
    .eq('estado', 'pendiente').like('titulo', 'Publicar la web%').like('descripcion', `%/web/${sitioId}%`);

  revalidarWebPublica(borrador.sitio.direccion);
  revalidarSitio(sitioId);
  revalidatePath('/agenda');
  revalidatePath('/');
  return {
    ok: true, mensaje: `✓ Versión ${numero} publicada.`,
    href: `/w/${borrador.sitio.direccion}`, textoHref: 'Ver la web publicada',
  };
}

/**
 * El comercial no publica: pide la publicación (DW8). Se crea una tarea para
 * el administrador, que enlaza a la web. Si ya hay una pendiente, no se repite.
 */
export async function solicitarPublicacion(sitioId: string, nota: string): Promise<Resultado> {
  const { supabase, perfil, puedeEditar, esAdmin } = await sesionWeb();
  if (!perfil) return fallo('Sesión caducada.');
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (esAdmin) return fallo('Como administrador puedes publicar directamente.');
  if (!UUID.test(sitioId)) return fallo('Web no válida.');
  const limpia = nota.trim();
  if (limpia.length > NOTA_MAXIMA) return fallo(`La nota admite como máximo ${NOTA_MAXIMA} caracteres.`);

  const { data: sitio } = await supabase.from('sitios_web').select('id, nombre, empresa_id').eq('id', sitioId).maybeSingle();
  if (!sitio) return fallo('No se encuentra la web.');

  const { data: pendiente } = await supabase.from('tareas').select('id')
    .eq('estado', 'pendiente').like('titulo', 'Publicar la web%').like('descripcion', `%/web/${sitioId}%`).limit(1);
  if (pendiente?.length) return { ok: true, mensaje: 'Ya hay una solicitud pendiente para esta web: el administrador la tiene en sus tareas.' };

  const { data: admin } = await supabase.from('perfiles').select('id')
    .eq('rol', 'admin').eq('activo', true).order('fecha_creacion').limit(1);

  const { error } = await supabase.from('tareas').insert({
    titulo: `Publicar la web «${sitio.nombre}»`.slice(0, 200),
    descripcion: [
      `${perfil.nombre_completo ?? 'Un comercial'} pide publicar los cambios de la web.`,
      limpia ? `Nota: ${limpia}` : '',
      `Revisar y publicar en /web/${sitioId}`,
    ].filter(Boolean).join('\n'),
    tipo: 'otro',
    prioridad: 'media',
    empresa_id: sitio.empresa_id as string,
    asignado_a: (admin?.[0]?.id as string | undefined) ?? null,
    creado_por: perfil.id,
  });
  if (error) return fallo(mensaje(error));
  revalidatePath('/agenda');
  revalidatePath('/');
  return { ok: true, mensaje: '✓ Solicitud enviada: el administrador la verá en sus tareas.' };
}

/** Retira la web de internet sin borrarla (solo admin). */
export async function archivarSitio(id: string): Promise<Resultado> {
  const { supabase, esAdmin } = await sesionWeb();
  if (!esAdmin) return fallo('Solo un administrador puede archivar una web.');
  if (!UUID.test(id)) return fallo('Web no válida.');
  const { data: sitio } = await supabase.from('sitios_web').select('direccion').eq('id', id).maybeSingle();
  if (!sitio) return fallo('No se encuentra la web.');
  const { error } = await supabase.rpc('archivar_sitio', { p_sitio: id });
  if (error) return fallo(mensaje(error));
  revalidarWebPublica(sitio.direccion as string);
  revalidarSitio(id);
  return { ok: true, mensaje: '✓ Web archivada: ya no se ve en internet.' };
}

/**
 * Saca una web archivada para volver a editarla. Queda como borrador (no se
 * ve en internet) hasta que el administrador la publique otra vez.
 */
export async function recuperarSitio(id: string): Promise<Resultado> {
  const { supabase, esAdmin } = await sesionWeb();
  if (!esAdmin) return fallo('Solo un administrador puede recuperar una web archivada.');
  if (!UUID.test(id)) return fallo('Web no válida.');
  const { data, error } = await supabase.from('sitios_web').update({ estado: 'borrador' })
    .eq('id', id).eq('estado', 'archivada').select('id');
  if (error) return fallo(mensaje(error));
  if (!data?.length) return fallo('La web no está archivada.');
  revalidarSitio(id);
  return { ok: true, mensaje: '✓ Web recuperada como borrador. Publícala cuando esté lista.' };
}

/**
 * Copia una versión al borrador (DW13). No publica: lo que ve el visitante no
 * cambia hasta volver a publicar. restaurar_version() lo hace todo o nada.
 */
export async function restaurarVersion(versionId: string): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo(SIN_PERMISO);
  if (!UUID.test(versionId)) return fallo('Versión no válida.');
  const { data: version } = await supabase.from('versiones_web').select('numero, sitio_id').eq('id', versionId).maybeSingle();
  if (!version) return fallo('No se encuentra la versión.');
  const { data: sitio } = await supabase.from('sitios_web').select('estado').eq('id', version.sitio_id as string).maybeSingle();
  if (sitio?.estado === 'archivada') return fallo('La web está archivada. Recupérala antes de restaurar una versión.');

  const { error } = await supabase.rpc('restaurar_version', { p_version: versionId });
  if (error) return fallo(mensaje(error));
  const sitioId = version.sitio_id as string;
  revalidatePath(`/web/${sitioId}`, 'layout');
  return {
    ok: true,
    mensaje: `✓ Versión ${version.numero} copiada al borrador. La web publicada no cambia hasta que se publique.`,
    href: `/web/${sitioId}?pestana=paginas`, textoHref: 'Revisar el borrador',
  };
}

// ===========================================================================
// MENSAJES DEL FORMULARIO (fase 6: DW7)
// ===========================================================================

/** Marca un mensaje como leído o como no leído (admin y comercial, RLS). */
export async function marcarMensaje(id: string, leido: boolean): Promise<Resultado> {
  const { supabase, puedeEditar } = await sesionWeb();
  if (!puedeEditar) return fallo('Solo un comercial o un administrador puede gestionar los mensajes.');
  if (!UUID.test(id)) return fallo('Mensaje no válido.');
  const { data, error } = await supabase.from('mensajes_web').update({ leido }).eq('id', id).select('sitio_id');
  if (error) return fallo(mensaje(error));
  if (!data?.length) return fallo('No se encuentra el mensaje.');
  revalidatePath('/web/mensajes');
  revalidatePath('/web');
  revalidatePath(`/web/${data[0].sitio_id}`);
  return { ok: true, mensaje: leido ? '✓ Marcado como leído.' : '✓ Marcado como no leído.' };
}

/**
 * «Marcar como no leído» y cerrar el mensaje: si siguiera abierto, abrirlo lo
 * volvería a marcar como leído. `volver` es la lista de donde venía.
 */
export async function marcarNoLeido(id: string, volver: string): Promise<Resultado> {
  const r = await marcarMensaje(id, false);
  if (!r.ok) return r;
  const destino = volver.startsWith('/web') && !volver.startsWith('//') ? volver : '/web/mensajes';
  return { ...r, href: destino };
}

/** Borra un mensaje (solo el administrador, DW8; RLS lo vuelve a comprobar). */
export async function borrarMensaje(id: string, volver: string): Promise<Resultado> {
  const { supabase, esAdmin } = await sesionWeb();
  if (!esAdmin) return fallo('Solo un administrador puede borrar mensajes.');
  if (!UUID.test(id)) return fallo('Mensaje no válido.');
  const { data, error } = await supabase.from('mensajes_web').delete().eq('id', id).select('sitio_id');
  if (error) return fallo(mensaje(error));
  if (!data?.length) return fallo('No se encuentra el mensaje.');
  revalidatePath('/web');
  revalidatePath(`/web/${data[0].sitio_id}`);
  const destino = volver.startsWith('/web') && !volver.startsWith('//') ? volver : '/web/mensajes';
  return { ok: true, mensaje: '✓ Mensaje borrado.', href: destino };
}

// ===========================================================================
// PLANTILLAS (fase 6: pantalla 6)
// ===========================================================================

/**
 * Activa o desactiva una plantilla del catálogo (solo admin; RLS de
 * plantillas_web también). Desactivarla solo la quita del asistente y de
 * Ajustes: las webs que ya la usan siguen funcionando igual.
 */
export async function cambiarPlantilla(clave: string, activa: boolean): Promise<Resultado> {
  const { supabase, esAdmin } = await sesionWeb();
  if (!esAdmin) return fallo('Solo un administrador puede activar o desactivar plantillas.');
  if (!existePlantilla(clave)) return fallo('Esa plantilla no existe.');
  if (!activa) {
    const { count } = await supabase.from('plantillas_web').select('clave', { count: 'exact', head: true }).eq('activa', true);
    if ((count ?? 0) <= 1) return fallo('Tiene que quedar al menos una plantilla activa para poder crear webs.');
  }
  const { data, error } = await supabase.from('plantillas_web').update({ activa }).eq('clave', clave).select('nombre');
  if (error) return fallo(mensaje(error));
  if (!data?.length) return fallo('No se encuentra la plantilla.');
  revalidatePath('/web/plantillas');
  revalidatePath('/web/nueva');
  return { ok: true, mensaje: activa ? `✓ «${data[0].nombre}» activada.` : `✓ «${data[0].nombre}» desactivada: ya no se ofrece al crear webs.` };
}
