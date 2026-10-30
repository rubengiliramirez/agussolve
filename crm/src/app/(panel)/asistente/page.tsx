import Link from 'next/link';

import { ChatAsistente, type MensajeVista, type PropuestaVista } from '@/components/asistente/ChatAsistente';
import { CabeceraPagina, claseBotonSec, Vacio } from '@/components/ui';
import { configuracionAgente } from '@/lib/agente/bucle';
import { fechaYHora, hora } from '@/lib/formato';
import { sesionActual } from '@/lib/sesion';
import type { AgenteConversacion, AgenteMensaje, AgenteRegistro } from '@/types/agente';
import type { RolUsuario } from '@/types/database';

export const dynamic = 'force-dynamic';
// Una pregunta puede necesitar varias llamadas al modelo y el gratuito a veces tarda:
// 300 s es el máximo del plan gratuito de Vercel (con Fluid Compute)
export const maxDuration = 300;

const SUGERENCIAS: Record<RolUsuario, string[]> = {
  admin: ['¿Qué facturas están vencidas?', 'Resume las ventas de este año', '¿Qué oportunidades están en negociación?'],
  comercial: ['¿Qué tareas tengo esta semana?', '¿Qué oportunidades están en negociación?', '¿Qué presupuestos siguen enviados?'],
  administracion: ['¿Qué facturas están vencidas?', 'Resume las ventas de este año', '¿Qué presupuestos están aceptados?'],
  rrhh: ['¿Cuántos días de vacaciones me quedan?'],
  empleado: ['¿Cuántos días de vacaciones me quedan?', '¿Tengo la jornada abierta?'],
};

/**
 * Asistente IA (fase 7): conversación con el agente. Ve lo mismo que la
 * persona que lo usa (RLS) y cualquier cambio lo deja como propuesta.
 */
export default async function AsistentePage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { supabase, perfil } = await sesionActual();
  const { configurado } = configuracionAgente();
  const p = await searchParams;

  // La lista y los mensajes de la conversación abierta se piden a la vez; los
  // mensajes solo se usan si esa conversación está en la lista (RLS: solo las tuyas)
  const pedida = p.c && /^[0-9a-f-]{36}$/i.test(p.c) ? p.c : null;
  const [{ data: convRes }, { data: msgRes }] = await Promise.all([
    supabase.from('agente_conversaciones')
      .select('id, titulo, fecha_ultimo_mensaje').eq('canal', 'copiloto')
      .order('fecha_ultimo_mensaje', { ascending: false }).limit(20),
    pedida
      ? supabase.from('agente_mensajes')
        .select('id, rol, contenido, herramientas, fecha').eq('conversacion_id', pedida).in('rol', ['user', 'assistant']).order('fecha')
      : Promise.resolve({ data: null }),
  ]);
  const conversaciones = (convRes ?? []) as Array<Pick<AgenteConversacion, 'id' | 'titulo' | 'fecha_ultimo_mensaje'>>;
  const actual = conversaciones.find((c) => c.id === p.c) ?? null;

  let mensajes: MensajeVista[] = [];
  if (actual) {
    const filas = (msgRes ?? []) as Array<Pick<AgenteMensaje, 'id' | 'rol' | 'contenido' | 'herramientas' | 'fecha'>>;

    // Estado de cada propuesta: la propuesta y lo que vino después (confirmación, ejecución…)
    const ids = filas.flatMap((m) => ((m.herramientas as { propuestas?: string[] } | null)?.propuestas ?? []));
    const registros = ids.length
      ? ((await supabase.from('agente_registros').select('id, estado, argumentos, registro_origen_id, fecha')
          .or(`id.in.(${ids.join(',')}),registro_origen_id.in.(${ids.join(',')})`)).data ?? []) as Array<Pick<AgenteRegistro, 'id' | 'estado' | 'argumentos' | 'registro_origen_id' | 'fecha'>>
      : [];
    const estadoDe = (id: string): PropuestaVista => {
      const origen = registros.find((r) => r.id === id);
      const despues = registros.filter((r) => r.registro_origen_id === id).map((r) => r.estado);
      const resumen = String((origen?.argumentos as { resumen?: string } | null)?.resumen ?? 'Cambio propuesto');
      const estado: PropuestaVista['estado'] = despues.includes('ejecutada') ? 'ejecutada'
        : despues.includes('error') ? 'error'
        : despues.includes('rechazada') ? 'rechazada'
        : despues.includes('confirmada') ? 'confirmada'
        : origen && Date.now() - new Date(origen.fecha).getTime() > 30 * 60_000 ? 'caducada'
        : 'propuesta';
      return { id, resumen, estado };
    };
    mensajes = filas.map((m) => ({
      id: m.id, rol: m.rol as 'user' | 'assistant', contenido: m.contenido, hora: hora(m.fecha),
      propuestas: ((m.herramientas as { propuestas?: string[] } | null)?.propuestas ?? []).map(estadoDe),
    }));
  }

  return (
    <>
      <CabeceraPagina sobretitulo="Asistente IA" titulo={actual?.titulo ?? 'Nueva conversación'}>
        <div className="flex flex-wrap gap-space-sm">
          {actual && <Link href="/asistente" className={`${claseBotonSec} min-h-11`}>Nueva conversación</Link>}
          <Link href="/asistente/registro" className={`${claseBotonSec} min-h-11`}>Ver el registro</Link>
        </div>
      </CabeceraPagina>


      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-4">
        <aside className="xl:col-span-1" aria-label="Conversaciones anteriores">
          <h2 className="mb-space-sm font-label-md text-[13px] font-bold text-primary">Conversaciones</h2>
          {conversaciones.length === 0 ? (
            <Vacio>Todavía no hay ninguna.</Vacio>
          ) : (
            <ul className="space-y-1">
              {conversaciones.map((c) => (
                <li key={c.id}>
                  <Link href={`/asistente?c=${c.id}`} aria-current={c.id === actual?.id ? 'page' : undefined}
                    className={`block min-h-11 rounded-lg px-3 py-2 font-body-sm text-[13px] ${c.id === actual?.id ? 'bg-surface-container-highest font-bold text-primary' : 'text-on-surface hover:bg-surface-container-low'}`}>
                    <span className="line-clamp-2">{c.titulo ?? 'Sin título'}</span>
                    <span className="block text-[11px] font-normal text-on-surface-variant">{fechaYHora(c.fecha_ultimo_mensaje)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
        <section className="xl:col-span-3" aria-label="Conversación">
          <ChatAsistente
            key={actual?.id ?? 'nueva'}
            conversacionId={actual?.id ?? null}
            mensajes={mensajes}
            sugerencias={SUGERENCIAS[perfil?.rol ?? 'empleado']}
            desactivado={configurado ? undefined : 'El asistente no está configurado: falta la variable OPENROUTER_API_KEY en Vercel (y volver a desplegar).'}
          />
        </section>
      </div>
    </>
  );
}
