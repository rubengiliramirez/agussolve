import { NextResponse } from 'next/server';

import { sesionActual } from '@/lib/sesion';
import type { Tarea } from '@/types/database';

export const dynamic = 'force-dynamic';

/**
 * Exporta las tareas pendientes como archivo iCalendar (.ics).
 *
 * Es la integración con calendario sin depender de la API de Google: el
 * formato .ics es un estándar (RFC 5545) que entienden Google Calendar,
 * Outlook y Apple Calendario. El usuario lo descarga y lo importa.
 */
export async function GET() {
  const { supabase, perfil } = await sesionActual();
  if (!perfil) {
    return new NextResponse('No autorizado', { status: 401 });
  }

  const { data } = await supabase
    .from('tareas')
    .select('*')
    .eq('estado', 'pendiente')
    .order('fecha_vencimiento');

  const tareas = (data ?? []) as Tarea[];
  const ics = construirIcs(tareas);

  return new NextResponse(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="agenda-agussolve.ics"',
    },
  });
}

function construirIcs(tareas: Tarea[]): string {
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AgusSolve//CRM//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Agenda AgusSolve',
  ];

  for (const tarea of tareas) {
    const inicio = new Date(tarea.fecha_vencimiento);
    const fin = new Date(inicio.getTime() + 30 * 60000); // bloques de 30 min

    lineas.push(
      'BEGIN:VEVENT',
      `UID:${tarea.id}@agussolve`,
      `DTSTAMP:${formatearFecha(new Date())}`,
      `DTSTART:${formatearFecha(inicio)}`,
      `DTEND:${formatearFecha(fin)}`,
      `SUMMARY:${escapar(tarea.titulo)}`,
      `DESCRIPTION:${escapar(tarea.descripcion ?? '')}`,
      `PRIORITY:${tarea.prioridad === 'alta' ? 1 : tarea.prioridad === 'media' ? 5 : 9}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapar(tarea.titulo)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }

  lineas.push('END:VCALENDAR');
  return lineas.join('\r\n');
}

/** Formato UTC básico que exige el RFC: 20260923T090000Z */
function formatearFecha(fecha: Date): string {
  return fecha.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Los caracteres especiales del formato iCalendar necesitan escape. */
function escapar(texto: string): string {
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}
