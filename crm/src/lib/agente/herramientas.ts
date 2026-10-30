import 'server-only';

import { z } from 'zod';

import { actualizarEstadoOportunidad } from '@/app/actions/oportunidades';
import { guardarTarea, registrarInteraccion } from '@/app/actions/crm';
import { fecha, fechaYHora, horaMadridAISO, hoyMadrid, importe } from '@/lib/formato';
import { saldoVacaciones } from '@/lib/rrhh';
import type { sesionActual } from '@/lib/sesion';
import { ETIQUETAS_ESTADO, type EstadoOportunidad, type RolUsuario } from '@/types/database';
import type { Empleado, Vacaciones } from '@/types/rrhh';

/**
 * Herramientas del asistente (fase 7).
 *
 * Todas se ejecutan con el cliente de Supabase de QUIEN HABLA con el
 * asistente (su sesión): la base de datos aplica RLS y el agente solo ve y
 * toca lo que esa persona puede ver y tocar. Nunca se usa la clave de servicio.
 *
 * - Las de LECTURA se ejecutan directamente y quedan en el registro.
 * - Las de ESCRITURA no hacen nada al pedirlas: dejan una PROPUESTA en el
 *   registro. Solo se ejecutan cuando la persona pulsa «Confirmar», y lo
 *   hacen llamando a las mismas acciones del servidor que usan las
 *   pantallas (con sus validaciones y automatizaciones).
 */

type Sesion = Awaited<ReturnType<typeof sesionActual>>;
export interface Contexto {
  supabase: Sesion['supabase'];
  perfil: NonNullable<Sesion['perfil']>;
}

const CRM: RolUsuario[] = ['admin', 'comercial', 'administracion'];
const CRM_ESCRITURA: RolUsuario[] = ['admin', 'comercial'];
const TODOS: RolUsuario[] = ['admin', 'comercial', 'administracion', 'rrhh', 'empleado'];
const ESTADOS = ['nuevo_lead', 'en_contacto', 'propuesta_enviada', 'negociacion', 'cerrado_ganado', 'cerrado_perdido'] as const;

/** Texto de búsqueda limpio para usar dentro de un filtro .or() de PostgREST. */
const limpio = (t: string | undefined) => (t ?? '').replace(/[,()"'\\%_*:]/g, ' ').trim().slice(0, 60);

interface Definicion<S extends z.ZodTypeAny> {
  nombre: string;
  descripcion: string;
  tipo: 'lectura' | 'escritura';
  roles: RolUsuario[];
  esquema: S;
  /** Lectura: devuelve los datos. Escritura: prepara la propuesta (valida y describe). */
  preparar: (ctx: Contexto, args: z.infer<S>) => Promise<unknown>;
  /** Solo escritura: lo que se hace al confirmar. */
  ejecutar?: (ctx: Contexto, args: z.infer<S>) => Promise<{ ok: boolean; mensaje: string }>;
}

function definir<S extends z.ZodTypeAny>(d: Definicion<S>) {
  return d as unknown as Definicion<z.ZodTypeAny>;
}

/** Error que se le devuelve al modelo (y a la persona) tal cual. */
export class ErrorHerramienta extends Error {}

export const HERRAMIENTAS = [
  // ===================================================================== LECTURA
  definir({
    nombre: 'buscar_oportunidades',
    descripcion: 'Busca oportunidades de venta (leads y negocios) por texto (título, empresa o persona) y/o por fase. Devuelve como mucho 10.',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({
      texto: z.string().max(60).optional().describe('Parte del título, la empresa o el nombre de contacto'),
      fase: z.enum(ESTADOS).optional().describe('Fase del pipeline'),
    }),
    async preparar({ supabase }, { texto, fase }) {
      let q = supabase.from('oportunidades')
        .select('id, titulo, nombre, empresa, estado, valor_estimado, probabilidad, fecha_cierre_prevista, fecha_creacion')
        .order('fecha_actualizacion', { ascending: false }).limit(10);
      const t = limpio(texto);
      if (t) q = q.or(`titulo.ilike.%${t}%,empresa.ilike.%${t}%,nombre.ilike.%${t}%`);
      if (fase) q = q.eq('estado', fase);
      const { data, error } = await q;
      if (error) throw new ErrorHerramienta('No se pudieron leer las oportunidades.');
      return (data ?? []).map((o) => ({
        id: o.id, titulo: o.titulo ?? o.empresa, empresa: o.empresa, contacto: o.nombre,
        fase: ETIQUETAS_ESTADO[o.estado as EstadoOportunidad], valor: importe(o.valor_estimado), probabilidad: `${o.probabilidad} %`,
        cierre_previsto: o.fecha_cierre_prevista ? fecha(o.fecha_cierre_prevista) : null, alta: fecha(o.fecha_creacion),
      }));
    },
  }),
  definir({
    nombre: 'ver_oportunidad',
    descripcion: 'Detalle de una oportunidad por su id: datos, últimas interacciones y tareas pendientes.',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({ id: z.string().uuid().describe('id de la oportunidad (de buscar_oportunidades)') }),
    async preparar({ supabase }, { id }) {
      const [o, inter, tareas] = await Promise.all([
        supabase.from('oportunidades').select('*').eq('id', id).maybeSingle(),
        supabase.from('interacciones').select('tipo, asunto, descripcion, fecha').eq('oportunidad_id', id).order('fecha', { ascending: false }).limit(5),
        supabase.from('tareas').select('titulo, tipo, fecha_vencimiento, estado').eq('oportunidad_id', id).eq('estado', 'pendiente').order('fecha_vencimiento').limit(5),
      ]);
      if (!o.data) throw new ErrorHerramienta('No existe esa oportunidad o no tienes acceso.');
      const d = o.data;
      return {
        id: d.id, titulo: d.titulo ?? d.empresa, empresa: d.empresa, contacto: d.nombre, email: d.email, telefono: d.telefono,
        fase: ETIQUETAS_ESTADO[d.estado as EstadoOportunidad], valor: importe(d.valor_estimado), probabilidad: `${d.probabilidad} %`,
        mensaje_del_lead: d.mensaje, origen: d.origen,
        ultimas_interacciones: (inter.data ?? []).map((i) => ({ tipo: i.tipo, asunto: i.asunto, detalle: i.descripcion, fecha: fechaYHora(i.fecha) })),
        tareas_pendientes: (tareas.data ?? []).map((t) => ({ titulo: t.titulo, tipo: t.tipo, vence: fechaYHora(t.fecha_vencimiento) })),
      };
    },
  }),
  definir({
    nombre: 'buscar_empresas',
    descripcion: 'Busca empresas (clientes) por nombre o CIF. Devuelve como mucho 10.',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({ texto: z.string().min(1).max(60).describe('Parte del nombre o del CIF') }),
    async preparar({ supabase }, { texto }) {
      const t = limpio(texto);
      const { data, error } = await supabase.from('empresas')
        .select('id, nombre, cif, sector, ciudad, email_facturacion').or(`nombre.ilike.%${t}%,cif.ilike.%${t}%`).limit(10);
      if (error) throw new ErrorHerramienta('No se pudieron leer las empresas.');
      return data ?? [];
    },
  }),
  definir({
    nombre: 'mis_tareas',
    descripcion: 'Tareas pendientes asignadas a la persona que habla, ordenadas por fecha (las vencidas primero).',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({
      hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Solo las que vencen hasta este día (AAAA-MM-DD)'),
    }),
    async preparar({ supabase, perfil }, { hasta }) {
      let q = supabase.from('tareas').select('titulo, tipo, prioridad, fecha_vencimiento, oportunidad_id')
        .eq('asignado_a', perfil.id).eq('estado', 'pendiente').order('fecha_vencimiento').limit(20);
      if (hasta) q = q.lte('fecha_vencimiento', horaMadridAISO(`${hasta}T23:59`)!);
      const { data, error } = await q;
      if (error) throw new ErrorHerramienta('No se pudieron leer tus tareas.');
      const ahora = new Date().toISOString();
      return (data ?? []).map((t) => ({
        titulo: t.titulo, tipo: t.tipo, prioridad: t.prioridad, vence: fechaYHora(t.fecha_vencimiento),
        vencida: t.fecha_vencimiento < ahora, oportunidad_id: t.oportunidad_id,
      }));
    },
  }),
  definir({
    nombre: 'resumen_ventas',
    descripcion: 'Ventas de un año: total sin IVA, por mes, número de facturas y embudo de presupuestos (enviados, aceptados).',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({ anio: z.number().int().min(2020).max(2100).optional().describe('Año; por defecto el actual') }),
    async preparar({ supabase }, { anio }) {
      const a = anio ?? Number(hoyMadrid().slice(0, 4));
      const [f, e] = await Promise.all([
        supabase.from('vista_informe_facturas').select('mes, tipo, base_imponible').eq('anio', a),
        supabase.from('vista_informe_embudo').select('enviado, aceptado').eq('anio', a),
      ]);
      if (f.error || e.error) throw new ErrorHerramienta('No se pudieron leer las ventas.');
      const filas = f.data ?? [];
      const porMes: Record<string, number> = {};
      for (const x of filas) porMes[x.mes] = (porMes[x.mes] ?? 0) + Number(x.base_imponible);
      const emb = e.data ?? [];
      return {
        anio: a,
        ventas_netas_sin_iva: importe(filas.reduce((s, x) => s + Number(x.base_imponible), 0)),
        facturas: filas.filter((x) => x.tipo === 'ordinaria').length,
        rectificativas_y_abonos: filas.filter((x) => x.tipo !== 'ordinaria').length,
        por_mes: Object.fromEntries(Object.entries(porMes).sort().map(([m, v]) => [m, importe(v)])),
        presupuestos_enviados: emb.filter((x) => x.enviado).length,
        presupuestos_aceptados: emb.filter((x) => x.aceptado).length,
      };
    },
  }),
  definir({
    nombre: 'buscar_facturas',
    descripcion: 'Facturas emitidas o borradores, por situación de cobro y/o cliente. Devuelve como mucho 15 y la suma de lo pendiente. '
      + 'Para «pendientes de cobro», «qué nos deben» o «por cobrar» usa situacion «por_cobrar» (incluye pendientes, cobradas en parte y vencidas).',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({
      situacion: z.enum(['por_cobrar', 'pendiente', 'parcial', 'vencida', 'cobrada', 'anulada', 'borrador']).optional(),
      cliente: z.string().max(60).optional().describe('Parte del nombre del cliente'),
    }),
    async preparar({ supabase }, { situacion, cliente }) {
      let q = supabase.from('vista_facturas')
        .select('codigo, tipo, empresa_nombre, fecha_expedicion, fecha_vencimiento, total, pendiente, estado_cobro, dias_vencida')
        .order('fecha_expedicion', { ascending: false, nullsFirst: true }).limit(15);
      // «pendiente» en la vista es solo lo no cobrado nada; para «lo que nos deben» hacen falta los tres estados
      if (situacion === 'por_cobrar') q = q.in('estado_cobro', ['pendiente', 'parcial', 'vencida']);
      else if (situacion) q = q.eq('estado_cobro', situacion);
      const c = limpio(cliente);
      if (c) q = q.ilike('empresa_nombre', `%${c}%`);
      const { data, error } = await q;
      if (error) throw new ErrorHerramienta('No se pudieron leer las facturas.');
      const filas = data ?? [];
      const sumaPendiente = filas.reduce((t, x) => t + (x.estado_cobro === 'anulada' ? 0 : Number(x.pendiente ?? 0)), 0);
      return {
        suma_pendiente: importe(sumaPendiente),
        facturas: filas.map((x) => ({
        numero: x.codigo ?? 'borrador', tipo: x.tipo, cliente: x.empresa_nombre, fecha: fecha(x.fecha_expedicion),
        vence: fecha(x.fecha_vencimiento), total: importe(x.total), pendiente: importe(x.pendiente),
        situacion: x.estado_cobro, dias_vencida: x.dias_vencida || undefined,
        })),
      };
    },
  }),
  definir({
    nombre: 'buscar_presupuestos',
    descripcion: 'Presupuestos por estado y/o cliente. Devuelve como mucho 10.',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({
      estado: z.enum(['borrador', 'enviado', 'caducado', 'aceptado', 'rechazado', 'cancelado']).optional(),
      cliente: z.string().max(60).optional(),
    }),
    async preparar({ supabase }, { estado, cliente }) {
      let q = supabase.from('vista_presupuestos')
        .select('numero, empresa_nombre, estado_visible, fecha_emision, valido_hasta, total, comercial_nombre')
        .order('fecha_emision', { ascending: false }).limit(10);
      if (estado) q = q.eq('estado_visible', estado);
      const c = limpio(cliente);
      if (c) q = q.ilike('empresa_nombre', `%${c}%`);
      const { data, error } = await q;
      if (error) throw new ErrorHerramienta('No se pudieron leer los presupuestos.');
      return (data ?? []).map((x) => ({
        numero: x.numero, cliente: x.empresa_nombre, estado: x.estado_visible, fecha: fecha(x.fecha_emision),
        valido_hasta: fecha(x.valido_hasta), total: importe(x.total), comercial: x.comercial_nombre,
      }));
    },
  }),
  definir({
    nombre: 'mi_espacio_rrhh',
    descripcion: 'Datos de RRHH de la persona que habla: puesto, días de vacaciones disponibles, solicitudes y si tiene la jornada abierta.',
    tipo: 'lectura',
    roles: TODOS,
    esquema: z.object({}),
    async preparar({ supabase, perfil }) {
      const { data: emp } = await supabase.from('empleados').select('*').eq('perfil_id', perfil.id).maybeSingle();
      if (!emp) return { aviso: 'No tienes ficha de empleado (el administrador no la tiene).' };
      const e = emp as Empleado;
      const anio = hoyMadrid().slice(0, 4);
      const [vac, fich] = await Promise.all([
        supabase.from('vacaciones').select('*').eq('empleado_id', e.id).gte('fecha_inicio', `${anio}-01-01`).order('fecha_inicio'),
        supabase.from('fichajes').select('entrada, salida').eq('empleado_id', e.id).is('salida', null).limit(1),
      ]);
      const solicitudes = (vac.data ?? []) as Vacaciones[];
      const saldo = saldoVacaciones(e, solicitudes);
      return {
        nombre: `${e.nombre} ${e.apellidos ?? ''}`.trim(), puesto: e.puesto, departamento: e.departamento,
        vacaciones: { dias_al_anio: e.dias_vacaciones, usados: saldo.usados, pedidos_pendientes: saldo.pedidos, disponibles: saldo.disponibles },
        solicitudes: solicitudes.map((s) => ({ del: fecha(s.fecha_inicio), al: fecha(s.fecha_fin), dias: s.dias, estado: s.estado })),
        jornada_abierta_desde: fich.data?.[0] ? fechaYHora(fich.data[0].entrada) : null,
      };
    },
  }),

  definir({
    nombre: 'ver_empresa',
    descripcion: 'Ficha de un cliente (empresa) por su id: datos, contactos, oportunidades abiertas, últimos presupuestos y lo que debe.',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({ id: z.string().uuid().describe('id de la empresa (de buscar_empresas)') }),
    async preparar({ supabase }, { id }) {
      const [e, contactos, oportunidades, presupuestos, facturas] = await Promise.all([
        supabase.from('empresas').select('*').eq('id', id).maybeSingle(),
        supabase.from('contactos').select('nombre, apellidos, cargo, email, telefono, es_principal').eq('empresa_id', id).limit(5),
        supabase.from('oportunidades').select('id, titulo, estado, valor_estimado').eq('empresa_id', id).not('estado', 'in', '(cerrado_ganado,cerrado_perdido)').limit(10),
        supabase.from('vista_presupuestos').select('numero, estado_visible, total, fecha_emision').eq('empresa_id', id).order('fecha_emision', { ascending: false }).limit(5),
        supabase.from('vista_facturas').select('codigo, total, pendiente, fecha_vencimiento, estado_cobro').eq('empresa_id', id).in('estado_cobro', ['pendiente', 'parcial', 'vencida']),
      ]);
      if (!e.data) throw new ErrorHerramienta('No existe esa empresa o no tienes acceso.');
      const d = e.data as Record<string, unknown>;
      const pendientes = facturas.data ?? [];
      return {
        id, nombre: d.nombre, cif: d.cif, sector: d.sector, ciudad: d.ciudad, email_facturacion: d.email_facturacion, dias_pago: d.dias_pago,
        contactos: (contactos.data ?? []).map((c) => ({ nombre: `${c.nombre} ${c.apellidos ?? ''}`.trim(), cargo: c.cargo, email: c.email, telefono: c.telefono, principal: c.es_principal })),
        oportunidades_abiertas: (oportunidades.data ?? []).map((o) => ({ id: o.id, titulo: o.titulo, fase: ETIQUETAS_ESTADO[o.estado as EstadoOportunidad], valor: importe(o.valor_estimado) })),
        ultimos_presupuestos: (presupuestos.data ?? []).map((p) => ({ numero: p.numero, estado: p.estado_visible, total: importe(p.total), fecha: fecha(p.fecha_emision) })),
        facturas_pendientes: pendientes.map((f) => ({ numero: f.codigo, pendiente: importe(f.pendiente), vence: fecha(f.fecha_vencimiento), situacion: f.estado_cobro })),
        total_pendiente: importe(pendientes.reduce((t, f) => t + Number(f.pendiente), 0)),
      };
    },
  }),
  definir({
    nombre: 'ver_factura',
    descripcion: 'Detalle de una factura por su id o por su número (por ejemplo F2026-0004): cliente, líneas, totales, vencimiento y cobros.',
    tipo: 'lectura',
    roles: CRM,
    esquema: z.object({
      id: z.string().uuid().optional(),
      numero: z.string().max(20).optional().describe('Número, p. ej. F2026-0004'),
    }),
    async preparar({ supabase }, { id, numero }) {
      if (!id && !numero) throw new ErrorHerramienta('Indica el id o el número de la factura.');
      let q = supabase.from('vista_facturas').select('*');
      q = id ? q.eq('id', id) : q.eq('codigo', limpio(numero).toUpperCase());
      const { data: f } = await q.maybeSingle();
      if (!f) throw new ErrorHerramienta('No existe esa factura o no tienes acceso.');
      const [lineas, cobros] = await Promise.all([
        supabase.from('factura_lineas').select('tipo_linea, descripcion, cantidad, precio_unitario, porcentaje_impuesto, base').eq('factura_id', f.id).order('orden'),
        supabase.from('cobros').select('fecha, importe, metodo').eq('factura_id', f.id).order('fecha'),
      ]);
      return {
        numero: f.codigo ?? 'borrador', tipo: f.tipo, cliente: f.empresa_nombre, fecha: fecha(f.fecha_expedicion), vence: fecha(f.fecha_vencimiento),
        base: importe(f.base_imponible), iva: importe(f.cuota_impuestos), total: importe(f.total), cobrado: importe(f.importe_cobrado),
        pendiente: importe(f.pendiente), situacion: f.estado_cobro, rectifica_a: f.factura_origen_codigo,
        lineas: (lineas.data ?? []).filter((l) => l.tipo_linea === 'producto').map((l) => ({ concepto: l.descripcion, cantidad: l.cantidad, precio: importe(l.precio_unitario), iva: `${l.porcentaje_impuesto} %`, importe: importe(l.base) })),
        cobros: (cobros.data ?? []).map((c) => ({ fecha: fecha(c.fecha), importe: importe(c.importe), forma: c.metodo })),
      };
    },
  }),

  // =================================================================== ESCRITURA
  definir({
    nombre: 'crear_tarea',
    descripcion: 'PROPONE crear una tarea en la agenda de la persona que habla. No la crea: la persona la confirma con un botón.',
    tipo: 'escritura',
    roles: CRM_ESCRITURA,
    esquema: z.object({
      titulo: z.string().min(3).max(200),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Día de vencimiento (AAAA-MM-DD)'),
      hora: z.string().regex(/^\d{2}:\d{2}$/).optional().describe('Hora (HH:MM); por defecto 09:00'),
      tipo: z.enum(['llamada', 'email', 'reunion', 'seguimiento', 'otro']).optional(),
      prioridad: z.enum(['baja', 'media', 'alta']).optional(),
      oportunidad_id: z.string().uuid().optional().describe('Oportunidad relacionada, si la hay'),
      descripcion: z.string().max(1000).optional(),
    }),
    async preparar({ supabase }, a) {
      if (a.fecha < hoyMadrid()) throw new ErrorHerramienta('La fecha de la tarea ya ha pasado.');
      let relacion = '';
      if (a.oportunidad_id) {
        const { data } = await supabase.from('oportunidades').select('titulo, empresa').eq('id', a.oportunidad_id).maybeSingle();
        if (!data) throw new ErrorHerramienta('No existe esa oportunidad o no tienes acceso.');
        relacion = ` en «${data.titulo ?? data.empresa}»`;
      }
      return { resumen: `Crear la tarea «${a.titulo}»${relacion} para el ${fecha(a.fecha)} a las ${a.hora ?? '09:00'}` };
    },
    async ejecutar(_ctx, a) {
      const fd = new FormData();
      fd.set('titulo', a.titulo);
      fd.set('fecha_vencimiento', `${a.fecha}T${a.hora ?? '09:00'}`);
      fd.set('tipo', a.tipo ?? 'seguimiento');
      fd.set('prioridad', a.prioridad ?? 'media');
      if (a.oportunidad_id) fd.set('oportunidad_id', a.oportunidad_id);
      if (a.descripcion) fd.set('descripcion', a.descripcion);
      const r = await guardarTarea(fd);
      return { ok: r.ok, mensaje: r.ok ? 'Tarea creada en tu agenda.' : r.error ?? 'No se pudo crear la tarea.' };
    },
  }),
  definir({
    nombre: 'anotar_en_oportunidad',
    descripcion: 'PROPONE anotar una interacción (llamada, email, reunión o nota) en una oportunidad. La persona la confirma con un botón.',
    tipo: 'escritura',
    roles: CRM_ESCRITURA,
    esquema: z.object({
      oportunidad_id: z.string().uuid(),
      asunto: z.string().min(3).max(200),
      tipo: z.enum(['llamada', 'email', 'reunion', 'nota']).optional(),
      descripcion: z.string().max(2000).optional(),
    }),
    async preparar({ supabase }, a) {
      const { data } = await supabase.from('oportunidades').select('titulo, empresa').eq('id', a.oportunidad_id).maybeSingle();
      if (!data) throw new ErrorHerramienta('No existe esa oportunidad o no tienes acceso.');
      return { resumen: `Anotar ${a.tipo ?? 'nota'} «${a.asunto}» en «${data.titulo ?? data.empresa}»` };
    },
    async ejecutar(_ctx, a) {
      const fd = new FormData();
      fd.set('oportunidad_id', a.oportunidad_id);
      fd.set('asunto', a.asunto);
      fd.set('tipo', a.tipo ?? 'nota');
      if (a.descripcion) fd.set('descripcion', a.descripcion);
      const r = await registrarInteraccion(fd);
      return { ok: r.ok, mensaje: r.ok ? 'Anotado en la oportunidad.' : r.error ?? 'No se pudo anotar.' };
    },
  }),
  definir({
    nombre: 'mover_oportunidad',
    descripcion: 'PROPONE cambiar de fase una oportunidad del pipeline. La persona la confirma con un botón.',
    tipo: 'escritura',
    roles: CRM_ESCRITURA,
    esquema: z.object({ oportunidad_id: z.string().uuid(), fase: z.enum(ESTADOS) }),
    async preparar({ supabase }, a) {
      const { data } = await supabase.from('oportunidades').select('titulo, empresa, estado').eq('id', a.oportunidad_id).maybeSingle();
      if (!data) throw new ErrorHerramienta('No existe esa oportunidad o no tienes acceso.');
      if (data.estado === a.fase) throw new ErrorHerramienta(`Ya está en «${ETIQUETAS_ESTADO[a.fase]}».`);
      return { resumen: `Mover «${data.titulo ?? data.empresa}» de «${ETIQUETAS_ESTADO[data.estado as EstadoOportunidad]}» a «${ETIQUETAS_ESTADO[a.fase]}»` };
    },
    async ejecutar(_ctx, a) {
      const r = await actualizarEstadoOportunidad(a.oportunidad_id, a.fase);
      return { ok: r.ok, mensaje: r.ok ? `Oportunidad movida a «${ETIQUETAS_ESTADO[a.fase]}».` : r.error ?? 'No se pudo mover.' };
    },
  }),
];

export type Herramienta = (typeof HERRAMIENTAS)[number];

/** Las herramientas que puede usar un rol (RLS lo vuelve a comprobar en cada consulta). */
export function herramientasDe(rol: RolUsuario): Herramienta[] {
  return HERRAMIENTAS.filter((h) => h.roles.includes(rol));
}

export function buscarHerramienta(nombre: string): Herramienta | undefined {
  return HERRAMIENTAS.find((h) => h.nombre === nombre);
}
