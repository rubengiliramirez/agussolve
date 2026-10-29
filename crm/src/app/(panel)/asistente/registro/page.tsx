import Link from 'next/link';

import { Filtros, Indicador } from '@/components/facturacion/Indicador';
import { CabeceraPagina, ChipEstado, claseTh, MigasPan, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio } from '@/components/ui';
import { configuracionAgente } from '@/lib/agente/bucle';
import { fechaYHora, horaMadridAISO, hoyMadrid, plural } from '@/lib/formato';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { ESTADO_REGISTRO_AGENTE, type AgenteRegistro } from '@/types/agente';

export const dynamic = 'force-dynamic';

const FILTROS = [
  { valor: '', titulo: 'Todo' },
  { valor: 'llm', titulo: 'Llamadas al modelo' },
  { valor: 'lectura', titulo: 'Consultas' },
  { valor: 'escritura', titulo: 'Cambios' },
  { valor: 'error', titulo: 'Errores' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];

const TIPO: Record<AgenteRegistro['tipo'], string> = { llm: 'Modelo', lectura: 'Consulta', escritura: 'Cambio' };

/**
 * Registro del agente: todo lo que ha hecho, en una tabla que solo admite
 * inserciones (nadie puede editarla ni borrarla). Cada uno ve lo suyo; el
 * administrador lo ve todo. Un cambio deja tres filas: propuesta →
 * confirmada (o descartada) → ejecutada (o error).
 */
export default async function RegistroAgentePage({ searchParams }: { searchParams: Promise<{ tipo?: string; pagina?: string }> }) {
  const { supabase, perfil } = await sesionActual();
  const admin = tieneRol(perfil, 'admin');
  const { modelo } = configuracionAgente();
  const p = await searchParams;
  const filtro: Filtro = FILTROS.some((f) => f.valor === p.tipo) ? (p.tipo as Filtro) : '';
  const pagina = paginaDe(p.pagina);
  const desde = (pagina - 1) * POR_PAGINA;
  // Medianoche de Madrid en UTC (el registro guarda timestamptz)
  const hoy = horaMadridAISO(`${hoyMadrid()}T00:00`)!;
  const hace7 = new Date(Date.now() - 7 * 86_400_000).toISOString();

  let consulta = supabase.from('agente_registros').select('*', { count: 'exact' })
    .order('fecha', { ascending: false }).range(desde, desde + POR_PAGINA - 1);
  if (filtro === 'error') consulta = consulta.eq('estado', 'error');
  else if (filtro) consulta = consulta.eq('tipo', filtro);

  const [listaRes, hoyRes, propuestasRes, decisionesRes, erroresRes, perfilesRes] = await Promise.all([
    consulta,
    supabase.from('agente_registros').select('tokens_entrada, tokens_salida').eq('tipo', 'llm').gte('fecha', hoy),
    supabase.from('agente_registros').select('id, fecha').eq('estado', 'propuesta').gte('fecha', new Date(Date.now() - 30 * 60_000).toISOString()),
    supabase.from('agente_registros').select('registro_origen_id').in('estado', ['confirmada', 'rechazada']).gte('fecha', new Date(Date.now() - 60 * 60_000).toISOString()),
    supabase.from('agente_registros').select('id', { count: 'exact', head: true }).eq('estado', 'error').gte('fecha', hace7),
    admin ? supabase.from('perfiles').select('id, nombre_completo') : Promise.resolve({ data: [] }),
  ]);
  const registros = comprobar(listaRes, 'el registro del agente') as AgenteRegistro[];
  const total = listaRes.count ?? registros.length;
  const llamadasHoy = (hoyRes.data ?? []) as Array<{ tokens_entrada: number | null; tokens_salida: number | null }>;
  const tokensHoy = llamadasHoy.reduce((s, r) => s + (r.tokens_entrada ?? 0) + (r.tokens_salida ?? 0), 0);
  const decididas = new Set(((decisionesRes.data ?? []) as Array<{ registro_origen_id: string }>).map((d) => d.registro_origen_id));
  const pendientes = ((propuestasRes.data ?? []) as Array<{ id: string }>).filter((x) => !decididas.has(x.id)).length;
  const nombre = new Map(((perfilesRes.data ?? []) as Array<{ id: string; nombre_completo: string | null }>).map((x) => [x.id, x.nombre_completo ?? '—']));
  const enlace = (tipo: string) => (tipo ? `/asistente/registro?tipo=${tipo}` : '/asistente/registro');

  return (
    <>
      <MigasPan items={[{ texto: 'Asistente IA', href: '/asistente' }, { texto: 'Registro del agente' }]} />
      <CabeceraPagina sobretitulo="Asistente IA" titulo="Registro del agente" />

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href={enlace('llm')} valor={String(llamadasHoy.length)} titulo={admin ? 'Llamadas al modelo hoy' : 'Tus llamadas al modelo hoy'} nota="Con el plan gratuito: 50 al día en total" aviso={llamadasHoy.length >= 45} />
        <Indicador href={enlace('llm')} valor={tokensHoy.toLocaleString('es-ES')} titulo="Tokens hoy" nota={`Entrada y salida · ${modelo}`} />
        <Indicador href={enlace('escritura')} valor={String(pendientes)} titulo="Propuestas sin decidir" nota="Caducan a los 30 minutos" />
        <Indicador href={enlace('error')} valor={String(erroresRes.count ?? 0)} titulo="Errores en 7 días" nota="Del modelo o de las herramientas" aviso={(erroresRes.count ?? 0) > 0} />
      </section>

      <p className="mb-space-md font-body-sm text-[13px] text-on-surface-variant">
        {admin ? 'Ves la actividad de todo el equipo.' : 'Ves solo tu actividad con el asistente.'} Este registro no se puede modificar ni borrar, tampoco desde la base de datos con la aplicación.
      </p>

      <Filtros etiqueta="Filtrar el registro" opciones={FILTROS} actual={filtro} enlace={enlace} />

      {registros.length === 0 ? (
        <Vacio>{filtro ? 'Nada con este filtro.' : 'Todavía no hay actividad. Habla con el asistente y aparecerá aquí.'}</Vacio>
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <caption className="sr-only">Registro del agente</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Cuándo</th>
                {admin && <th scope="col" className={claseTh}>Quién</th>}
                <th scope="col" className={claseTh}>Qué</th>
                <th scope="col" className={claseTh}>Detalle</th>
                <th scope="col" className={claseTh}>Estado</th>
                <th scope="col" className={`${claseTh} text-right`}>Tiempo</th>
              </tr>
            </thead>
            <tbody>
              {registros.map((r) => {
                const args = (r.argumentos ?? {}) as Record<string, unknown>;
                const resultado = (r.resultado ?? {}) as Record<string, unknown>;
                const detalle = r.tipo === 'llm'
                  ? `${r.modelo ?? ''}${r.tokens_entrada !== null ? ` · ${(r.tokens_entrada ?? 0) + (r.tokens_salida ?? 0)} tokens` : ''}${Array.isArray(resultado.herramientas_pedidas) && resultado.herramientas_pedidas.length ? ` · pide ${(resultado.herramientas_pedidas as string[]).join(', ')}` : ''}`
                  : r.tipo === 'escritura'
                    ? String(args.resumen ?? '')
                    : `${Object.entries(args).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}: ${String(v)}`).join(' · ') || 'sin filtros'}${typeof resultado.filas === 'number' ? ` → ${plural(resultado.filas, 'resultado')}` : ''}`;
                return (
                  <tr key={r.id} className="border-b border-surface-container-high/40 align-top last:border-0">
                    <td className="whitespace-nowrap py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums">{fechaYHora(r.fecha)}</td>
                    {admin && <td className="py-space-sm pr-space-md font-body-sm text-[13px]">{nombre.get(r.usuario_id ?? '') ?? '—'}</td>}
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px]">
                      <span className="font-semibold text-on-surface">{TIPO[r.tipo]}</span>
                      {r.herramienta && <span className="block font-mono text-[11px] text-on-surface-variant">{r.herramienta}</span>}
                    </td>
                    <td className="max-w-md py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface">
                      {detalle}
                      {r.error && <span className="block font-semibold text-error">! {r.error}</span>}
                      {r.registro_origen_id && <span className="block text-[11px] text-on-surface-variant">Sobre la propuesta {r.registro_origen_id.slice(0, 8)}</span>}
                      {r.conversacion_id && r.usuario_id === perfil?.id && (
                        <Link href={`/asistente?c=${r.conversacion_id}`} className="inline-flex min-h-8 items-center text-[12px] font-bold text-secondary underline">Ver la conversación</Link>
                      )}
                    </td>
                    <td className="py-space-sm pr-space-md"><ChipEstado estado={ESTADO_REGISTRO_AGENTE[r.estado]} /></td>
                    <td className="whitespace-nowrap py-space-sm text-right font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                      {r.duracion_ms !== null ? `${(r.duracion_ms / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} s` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Tarjeta>
      )}
      <Paginacion ruta="/asistente/registro" pagina={pagina} total={total} extra={{ tipo: filtro || undefined }} />
    </>
  );
}
