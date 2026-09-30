import { guardarPlantilla } from '@/app/actions/crm';
import { FormularioModal } from '@/components/FormularioModal';
import { InterruptorRegla } from '@/components/InterruptorRegla';
import { CabeceraPagina, Campo, Chip, claseInput, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { fechaHora } from '@/lib/formato';
import { esAdmin, sesionActual } from '@/lib/sesion';
import {
  ETIQUETAS_ESTADO,
  type PlantillaMensaje, type RegistroAutomatizacion, type ReglaAutomatizacion,
} from '@/types/database';

export const dynamic = 'force-dynamic';

const ETIQUETAS_EVENTO: Record<string, string> = {
  lead_creado: 'Entra un lead nuevo',
  estado_cambiado: 'Cambia de fase',
  oportunidad_ganada: 'Se gana el negocio',
  oportunidad_perdida: 'Se pierde el negocio',
};

const ETIQUETAS_ACCION: Record<string, string> = {
  enviar_email: 'Enviar email',
  crear_tarea: 'Crear tarea',
  registrar_interaccion: 'Anotar en el historial',
};

export default async function AutomatizacionesPage() {
  const { supabase, perfil } = await sesionActual();
  const admin = esAdmin(perfil);

  const [reglasRes, plantillasRes, registroRes] = await Promise.all([
    supabase.from('reglas_automatizacion').select('*').order('fecha_creacion'),
    supabase.from('plantillas_mensaje').select('*').order('nombre'),
    supabase.from('registro_automatizaciones').select('*').order('fecha', { ascending: false }).limit(20),
  ]);

  const reglas = (reglasRes.data ?? []) as ReglaAutomatizacion[];
  const plantillas = (plantillasRes.data ?? []) as PlantillaMensaje[];
  const registro = (registroRes.data ?? []) as RegistroAutomatizacion[];

  const plantillasPorId = new Map(plantillas.map((p) => [p.id, p]));
  const activas = reglas.filter((r) => r.activa).length;
  const errores = registro.filter((r) => r.resultado === 'error').length;
  const correoConfigurado = Boolean(process.env.RESEND_API_KEY);

  return (
    <>
      <CabeceraPagina sobretitulo="Reglas y plantillas" titulo="Automatizaciones">
        {admin && (
        <FormularioModal
          titulo="Nueva plantilla"
          etiquetaAbrir="Nueva plantilla"
          etiquetaGuardar="Crear plantilla"
          accion={guardarPlantilla}
        >
          <CamposPlantilla />
        </FormularioModal>
        )}
      </CabeceraPagina>

      {!admin && (
        <p className="mb-space-lg rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
          Puedes consultar las reglas y plantillas, pero solo un administrador puede cambiarlas.
        </p>
      )}

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={`${activas}/${reglas.length}`} etiqueta="Reglas activas" />
        <Metrica valor={String(plantillas.length)} etiqueta="Plantillas" acento="text-brand-teal" />
        <Metrica
          valor={String(errores)}
          etiqueta="Errores recientes"
          acento={errores ? 'text-error' : 'text-brand-emerald'}
        />
      </section>

      {!correoConfigurado && (
        <div className="mb-space-lg rounded-xl bg-surface-container-high p-space-md">
          <p className="font-title-md text-title-md font-bold text-primary">
            Envío de correo en modo simulación
          </p>
          <p className="mt-1 font-body-sm text-[13px] text-on-surface-variant">
            No hay <code className="rounded bg-surface-container px-1">RESEND_API_KEY</code> definida,
            así que las reglas de email se ejecutan y quedan registradas, pero no sale ningún correo.
            Date de alta gratis en resend.com y añade la variable en Vercel para activarlo de verdad.
          </p>
        </div>
      )}

      {/* ---------------------------------------------------- Reglas */}
      <section className="mb-space-xl">
        <TituloSeccion>Reglas</TituloSeccion>
        <div className="space-y-space-sm">
          {reglas.map((regla) => (
            <Tarjeta key={regla.id}>
              <div className="flex flex-wrap items-start justify-between gap-space-md">
                <div className="min-w-0 flex-1">
                  <p className="font-title-md text-title-md font-bold text-on-surface">
                    {regla.nombre}
                  </p>
                  {regla.descripcion && (
                    <p className="mt-0.5 font-body-sm text-[13px] text-on-surface-variant">
                      {regla.descripcion}
                    </p>
                  )}

                  <div className="mt-space-sm flex flex-wrap items-center gap-space-xs">
                    <Chip tono="bg-surface-container text-on-surface-variant">
                      Cuando: {ETIQUETAS_EVENTO[regla.evento] ?? regla.evento}
                    </Chip>
                    {regla.estado_destino && (
                      <Chip tono="bg-primary-fixed text-on-primary-fixed">
                        → {ETIQUETAS_ESTADO[regla.estado_destino]}
                      </Chip>
                    )}
                    <Chip tono="bg-secondary/10 text-secondary">
                      Entonces: {ETIQUETAS_ACCION[regla.accion] ?? regla.accion}
                    </Chip>
                    {regla.plantilla_id && plantillasPorId.get(regla.plantilla_id) && (
                      <Chip tono="bg-brand-emerald-tint text-brand-emerald">
                        {plantillasPorId.get(regla.plantilla_id)!.nombre}
                      </Chip>
                    )}
                  </div>
                </div>

                <InterruptorRegla id={regla.id} activa={regla.activa} bloqueado={!admin} />
              </div>
            </Tarjeta>
          ))}
          {reglas.length === 0 && <Vacio>No hay reglas configuradas.</Vacio>}
        </div>
      </section>

      {/* ---------------------------------------------------- Plantillas */}
      <section className="mb-space-xl">
        <TituloSeccion>Plantillas de mensaje</TituloSeccion>
        <div className="grid grid-cols-1 gap-space-md md:grid-cols-2">
          {plantillas.map((plantilla) => (
            <Tarjeta key={plantilla.id}>
              <div className="flex items-start justify-between gap-space-sm">
                <p className="font-title-md text-title-md font-bold text-on-surface">
                  {plantilla.nombre}
                </p>
                <Chip tono={plantilla.canal === 'email' ? 'bg-secondary/10 text-secondary' : 'bg-brand-emerald-tint text-brand-emerald'}>
                  {plantilla.canal}
                </Chip>
              </div>
              {admin && (
                <div className="mt-space-sm">
                  <FormularioModal
                    titulo="Editar plantilla"
                    etiquetaAbrir="Editar"
                    etiquetaGuardar="Guardar cambios"
                    accion={guardarPlantilla}
                    variante="secundario"
                  >
                    <CamposPlantilla plantilla={plantilla} />
                  </FormularioModal>
                </div>
              )}
              {plantilla.asunto && (
                <p className="mt-space-sm font-label-md text-[13px] font-bold text-primary">
                  {plantilla.asunto}
                </p>
              )}
              <p className="mt-space-sm whitespace-pre-wrap rounded-lg bg-surface-container-low p-space-sm font-body-sm text-[12px] text-on-surface-variant">
                {plantilla.cuerpo}
              </p>
            </Tarjeta>
          ))}
        </div>
        <p className="mt-space-md font-body-sm text-[12px] text-on-surface-variant/70">
          Variables disponibles: <code>{'{{nombre}}'}</code>, <code>{'{{empresa}}'}</code>,{' '}
          <code>{'{{email}}'}</code>, <code>{'{{telefono}}'}</code>, <code>{'{{valor}}'}</code>,{' '}
          <code>{'{{comercial}}'}</code>.
        </p>
      </section>

      {/* ---------------------------------------------------- Registro */}
      <section>
        <TituloSeccion>Últimas ejecuciones</TituloSeccion>
        <Tarjeta>
          <ol className="divide-y divide-surface-container-high/40">
            {registro.map((linea) => (
              <li key={linea.id} className="flex items-start justify-between gap-space-md py-space-sm first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-body-md text-[13px] text-on-surface">{linea.detalle}</p>
                  <p className="font-body-sm text-[11px] text-on-surface-variant/70">
                    {fechaHora(linea.fecha)}
                  </p>
                </div>
                <Chip
                  tono={
                    linea.resultado === 'exito'
                      ? 'bg-brand-emerald-tint text-brand-emerald'
                      : linea.resultado === 'error'
                        ? 'bg-error-container text-on-error-container'
                        : 'bg-surface-container text-on-surface-variant'
                  }
                >
                  {linea.resultado}
                </Chip>
              </li>
            ))}
          </ol>
          {registro.length === 0 && (
            <Vacio>Todavía no se ha ejecutado ninguna automatización.</Vacio>
          )}
        </Tarjeta>
      </section>
    </>
  );
}

function CamposPlantilla({ plantilla }: { plantilla?: PlantillaMensaje }) {
  return (
    <>
      {plantilla && <input type="hidden" name="id" value={plantilla.id} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Nombre *" nombre="nombre">
          <input id="nombre" name="nombre" required defaultValue={plantilla?.nombre} className={claseInput} placeholder="Recordatorio de propuesta" />
        </Campo>
        <Campo etiqueta="Canal" nombre="canal">
          <select id="canal" name="canal" defaultValue={plantilla?.canal ?? 'email'} className={claseInput}>
            <option value="email">Email</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
        </Campo>
      </div>

      <Campo etiqueta="Asunto (solo email)" nombre="asunto">
        <input id="asunto" name="asunto" defaultValue={plantilla?.asunto ?? ''} className={claseInput} placeholder="Seguimiento de tu propuesta" />
      </Campo>

      <Campo etiqueta="Cuerpo del mensaje *" nombre="cuerpo">
        <textarea
          id="cuerpo"
          name="cuerpo"
          required
          rows={6}
          defaultValue={plantilla?.cuerpo}
          className={`${claseInput} resize-none font-mono text-[13px]`}
          placeholder={'Hola {{nombre}},\n\n…\n\n{{comercial}}'}
        />
      </Campo>
    </>
  );
}
