
import type { SupabaseClient } from '@supabase/supabase-js';

import { enviarEmail } from '@/lib/email';
import { horaMadridAISO, isoAHoraMadrid, renderizarPlantilla } from '@/lib/formato';
import type {
  Database, EstadoOportunidad, EventoAutomatizacion,
  Oportunidad, PlantillaMensaje, ReglaAutomatizacion,
} from '@/types/database';

type Cliente = SupabaseClient<Database>;

/**
 * Motor de reglas.
 *
 * Se invoca desde las Server Actions justo después de que un cambio se haya
 * guardado. Es deliberadamente sencillo: busca las reglas activas que casan
 * con el evento y ejecuta su acción, dejando constancia de cada intento en
 * `registro_automatizaciones`.
 *
 * Decisión de diseño: si una regla falla, NO se propaga el error. Mover una
 * oportunidad de fase no puede romperse porque un correo no salga. El fallo
 * queda registrado y visible en la pantalla de Automatizaciones.
 */
export async function ejecutarAutomatizaciones(
  supabase: Cliente,
  evento: EventoAutomatizacion,
  oportunidad: Oportunidad,
  contexto: { nombreComercial?: string; estadoNuevo?: EstadoOportunidad } = {},
): Promise<void> {
  const { data: reglas } = await supabase
    .from('reglas_automatizacion')
    .select('*')
    .eq('evento', evento)
    .eq('activa', true);

  if (!reglas?.length) return;

  for (const regla of reglas as ReglaAutomatizacion[]) {
    // Para estado_cambiado, la regla solo aplica a su fase destino.
    if (
      regla.evento === 'estado_cambiado' &&
      regla.estado_destino &&
      regla.estado_destino !== (contexto.estadoNuevo ?? oportunidad.estado)
    ) {
      continue;
    }

    try {
      const detalle = await ejecutarAccion(supabase, regla, oportunidad, contexto);
      await registrar(supabase, regla.id, oportunidad.id, 'exito', detalle);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'error desconocido';
      await registrar(supabase, regla.id, oportunidad.id, 'error', mensaje);
    }
  }
}

async function ejecutarAccion(
  supabase: Cliente,
  regla: ReglaAutomatizacion,
  oportunidad: Oportunidad,
  contexto: { nombreComercial?: string },
): Promise<string> {
  const variables = {
    nombre: oportunidad.nombre,
    empresa: oportunidad.empresa,
    email: oportunidad.email,
    telefono: oportunidad.telefono ?? '',
    valor: oportunidad.valor_estimado,
    comercial: contexto.nombreComercial ?? 'El equipo de AgusSolve',
  };

  switch (regla.accion) {
    case 'enviar_email': {
      if (!regla.plantilla_id) throw new Error('La regla no tiene plantilla asociada.');

      const { data: plantilla } = await supabase
        .from('plantillas_mensaje')
        .select('*')
        .eq('id', regla.plantilla_id)
        .single();

      if (!plantilla) throw new Error('Plantilla no encontrada.');
      const p = plantilla as PlantillaMensaje;

      const resultado = await enviarEmail({
        para: oportunidad.email,
        asunto: renderizarPlantilla(p.asunto ?? 'Mensaje de AgusSolve', variables),
        cuerpo: renderizarPlantilla(p.cuerpo, variables),
      });

      if (!resultado.ok) throw new Error(resultado.detalle);
      return resultado.detalle;
    }

    case 'crear_tarea': {
      const params = regla.parametros as {
        titulo?: string; tipo?: string; dias?: number; prioridad?: string;
      };
      const dias = Number(params.dias ?? 1);
      // Vence a las 9:00 (hora de Madrid) del día que toque.
      const dia = isoAHoraMadrid(new Date(Date.now() + dias * 86400000)).slice(0, 10);
      const vencimiento = horaMadridAISO(`${dia}T09:00`)!;

      const { error } = await supabase.from('tareas').insert({
        titulo: renderizarPlantilla(params.titulo ?? 'Seguimiento', variables),
        descripcion: `Creada automáticamente por la regla "${regla.nombre}".`,
        tipo: (params.tipo ?? 'seguimiento') as never,
        prioridad: (params.prioridad ?? 'media') as never,
        fecha_vencimiento: vencimiento,
        oportunidad_id: oportunidad.id,
        contacto_id: oportunidad.contacto_id,
        empresa_id: oportunidad.empresa_id,
        asignado_a: oportunidad.asignado_a,
      });

      if (error) throw new Error(error.message);
      return `Tarea creada con vencimiento en ${dias} día(s).`;
    }

    case 'registrar_interaccion': {
      const params = regla.parametros as { asunto?: string; descripcion?: string };
      const { error } = await supabase.from('interacciones').insert({
        oportunidad_id: oportunidad.id,
        contacto_id: oportunidad.contacto_id,
        empresa_id: oportunidad.empresa_id,
        tipo: 'nota',
        asunto: renderizarPlantilla(params.asunto ?? 'Anotación automática', variables),
        descripcion: renderizarPlantilla(params.descripcion ?? '', variables),
      });
      if (error) throw new Error(error.message);
      return 'Interacción registrada.';
    }

    default:
      return 'Acción no reconocida, omitida.';
  }
}

async function registrar(
  supabase: Cliente,
  reglaId: string,
  oportunidadId: string,
  resultado: 'exito' | 'error' | 'omitido',
  detalle: string,
): Promise<void> {
  await supabase.from('registro_automatizaciones').insert({
    regla_id: reglaId,
    oportunidad_id: oportunidadId,
    resultado,
    detalle: detalle.slice(0, 500),
  });
}
