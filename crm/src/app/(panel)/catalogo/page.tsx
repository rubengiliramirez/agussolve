import { guardarServicio } from '@/app/actions/crm';
import { FormularioModal } from '@/components/FormularioModal';
import { CabeceraPagina, Campo, Chip, claseInput, Metrica, Tarjeta, Vacio } from '@/components/ui';
import { euros } from '@/lib/formato';
import { comprobar, esAdmin, sesionActual } from '@/lib/sesion';
import type { Servicio } from '@/types/database';

export const dynamic = 'force-dynamic';

/**
 * Catálogo de servicios: lo que vende AgusSolve y su precio de partida.
 * Al añadir un servicio a una oportunidad, el precio se rellena con este.
 * Lo ve todo el equipo; solo un administrador lo cambia (RLS lo impone).
 */
export default async function CatalogoPage() {
  const { supabase, perfil } = await sesionActual();
  const admin = esAdmin(perfil);

  const [serviciosRes, usosRes] = await Promise.all([
    supabase.from('servicios').select('*').order('activo', { ascending: false }).order('nombre'),
    supabase.from('oportunidad_servicios').select('servicio_id'),
  ]);

  const servicios = comprobar(serviciosRes, 'el catálogo') as Servicio[];
  const usos = (usosRes.data ?? []) as { servicio_id: string }[];

  const vecesUsado = new Map<string, number>();
  for (const u of usos) vecesUsado.set(u.servicio_id, (vecesUsado.get(u.servicio_id) ?? 0) + 1);

  const activos = servicios.filter((s) => s.activo);
  const precioMedio = activos.length
    ? activos.reduce((suma, s) => suma + Number(s.precio_base), 0) / activos.length
    : 0;

  return (
    <>
      <CabeceraPagina sobretitulo="Lo que vendemos" titulo="Catálogo">
        {admin && (
          <FormularioModal
            titulo="Nuevo servicio"
            etiquetaAbrir="Nuevo servicio"
            etiquetaGuardar="Crear servicio"
            accion={guardarServicio}
          >
            <CamposServicio />
          </FormularioModal>
        )}
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={String(activos.length)} etiqueta="Servicios activos" />
        <Metrica valor={euros(precioMedio)} etiqueta="Precio base medio" acento="text-brand-teal" />
        <Metrica valor={String(usos.length)} etiqueta="Líneas en oportunidades" acento="text-brand-emerald" />
      </section>

      {!admin && (
        <p className="mb-space-lg rounded-xl bg-surface-container p-space-md font-body-sm text-[13px] text-on-surface-variant">
          Solo un administrador puede crear servicios o cambiar precios. En cada oportunidad
          puedes ajustar el precio de la línea sin tocar el catálogo.
        </p>
      )}

      <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-3">
        {servicios.map((servicio) => (
          <Tarjeta key={servicio.id} className={servicio.activo ? '' : 'opacity-60'}>
            <div className="flex items-start justify-between gap-space-sm">
              <p className="font-title-md text-title-md font-bold text-on-surface">{servicio.nombre}</p>
              <Chip tono={servicio.activo ? 'bg-brand-emerald-tint text-brand-emerald' : 'bg-surface-container text-on-surface-variant'}>
                {servicio.activo ? 'Activo' : 'Retirado'}
              </Chip>
            </div>
            {servicio.descripcion && (
              <p className="mt-1 font-body-sm text-[13px] text-on-surface-variant">{servicio.descripcion}</p>
            )}
            <div className="mt-space-md flex items-end justify-between border-t border-surface-container-high/60 pt-space-sm">
              <span className="font-headline-sm text-headline-sm font-bold text-primary">
                {euros(servicio.precio_base)}
              </span>
              <span className="font-body-sm text-[12px] text-on-surface-variant">
                En {vecesUsado.get(servicio.id) ?? 0} oportunidades
              </span>
            </div>
            {admin && (
              <div className="mt-space-sm">
                <FormularioModal
                  titulo="Editar servicio"
                  etiquetaAbrir="Editar"
                  etiquetaGuardar="Guardar cambios"
                  accion={guardarServicio}
                  variante="secundario"
                >
                  <CamposServicio servicio={servicio} />
                </FormularioModal>
              </div>
            )}
          </Tarjeta>
        ))}
      </div>

      {servicios.length === 0 && <Vacio>El catálogo está vacío.</Vacio>}

      <p className="mt-space-lg font-body-sm text-[12px] text-on-surface-variant/70">
        Cambiar un precio aquí no modifica las oportunidades que ya lo incluyen: cada línea
        guarda el precio con el que se ofertó. Un servicio retirado deja de aparecer al añadir
        líneas nuevas, pero se conserva en el histórico.
      </p>
    </>
  );
}

function CamposServicio({ servicio }: { servicio?: Servicio }) {
  return (
    <>
      {servicio && <input type="hidden" name="id" value={servicio.id} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Campo etiqueta="Nombre *" nombre="nombre">
            <input id="nombre" name="nombre" required maxLength={120} defaultValue={servicio?.nombre} className={claseInput} />
          </Campo>
        </div>
        <Campo etiqueta="Precio base (€) *" nombre="precio_base">
          <input id="precio_base" name="precio_base" type="number" min="0" step="1" required defaultValue={servicio?.precio_base ?? 0} className={claseInput} />
        </Campo>
      </div>
      <Campo etiqueta="Descripción" nombre="descripcion">
        <textarea id="descripcion" name="descripcion" rows={3} defaultValue={servicio?.descripcion ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
      <label className="flex items-center gap-2 font-body-sm text-[14px] text-on-surface">
        <input type="checkbox" name="activo" defaultChecked={servicio?.activo ?? true} className="h-4 w-4 accent-brand-teal" />
        Disponible para nuevas oportunidades
      </label>
    </>
  );
}
