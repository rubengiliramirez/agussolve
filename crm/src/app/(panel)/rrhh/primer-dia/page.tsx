import Link from 'next/link';

import { anadirTareaPlantilla } from '@/app/actions/rrhh';
import { FormularioModal } from '@/components/FormularioModal';
import { AccionesPlantilla } from '@/components/rrhh-cliente';
import { Avatar, Progreso } from '@/components/rrhh-ui';
import { CabeceraPagina, Campo, Chip, claseInput, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { enlacesFirmados, exigirAdminRrhh } from '@/lib/rrhh';
import { nombreCompleto, type Empleado, type PlantillaOnboarding, type TareaOnboarding } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

/**
 * Tareas del primer día (solo RRHH).
 *  - La plantilla: las tareas que se copian a cada ficha nueva.
 *  - Quién tiene todavía tareas pendientes.
 */
export default async function PrimerDiaPage() {
  const { supabase } = await exigirAdminRrhh();

  const [plantillaRes, tareasRes, empleadosRes] = await Promise.all([
    supabase.from('plantilla_onboarding').select('*').order('orden'),
    supabase.from('tareas_onboarding').select('empleado_id, completada').limit(5000),
    supabase.from('empleados').select('*').eq('estado', 'activo').order('nombre'),
  ]);

  const plantilla = (plantillaRes.data ?? []) as PlantillaOnboarding[];
  const tareas = (tareasRes.data ?? []) as Pick<TareaOnboarding, 'empleado_id' | 'completada'>[];
  const empleados = (empleadosRes.data ?? []) as Empleado[];

  const conPendientes = empleados
    .map((e) => {
      const suyas = tareas.filter((t) => t.empleado_id === e.id);
      return { e, total: suyas.length, hechas: suyas.filter((t) => t.completada).length };
    })
    .filter((x) => x.total > 0 && x.hechas < x.total);
  const fotos = await enlacesFirmados(supabase, conPendientes.map((x) => x.e.foto_path));

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Tareas del primer día">
        <FormularioModal titulo="Añadir tarea a la plantilla" etiquetaAbrir="Añadir tarea" etiquetaGuardar="Añadir tarea" accion={anadirTareaPlantilla}>
          <Campo etiqueta="Tarea *" nombre="titulo">
            <input id="titulo" name="titulo" required minLength={3} maxLength={120} className={claseInput} />
          </Campo>
          <p className="font-body-sm text-[12px] text-on-surface-variant">
            Por ejemplo: «Explicar el registro de jornada». Se añade al final de la lista y la recibirán
            todas las fichas nuevas.
          </p>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg bg-surface-container-low px-3 py-2.5">
            <input type="checkbox" name="a_fichas_existentes" value="si" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-teal" />
            <span className="font-body-md text-[14px] text-on-surface">
              Añadirla también a las fichas activas que ya existen
              <span className="block font-body-sm text-[12px] text-on-surface-variant">Quien ya la tenga no la recibirá dos veces.</span>
            </span>
          </label>
        </FormularioModal>
      </CabeceraPagina>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-2">
        <section>
          <TituloSeccion>Plantilla</TituloSeccion>
          <p className="mb-space-md font-body-sm text-[13px] text-on-surface-variant">
            Al crear una ficha, a mano o al contratar a un candidato, se copian las tareas activas en este
            orden. Para las fichas que ya existen, marca la casilla al añadir la tarea, o añádela desde la
            ficha de cada persona.
          </p>
          <Tarjeta className="!p-0">
            {plantilla.length > 0 ? (
              <ol className="divide-y divide-surface-container-high/60">
                {plantilla.map((t, i) => (
                  <li key={t.id} className="flex items-center justify-between gap-space-sm px-space-md py-1">
                    <div className="flex min-w-0 items-center gap-space-sm">
                      <span className="w-6 shrink-0 text-right font-body-sm text-[13px] tabular-nums text-on-surface-variant">{i + 1}.</span>
                      <span className={`font-body-md text-[14px] ${t.activa ? 'text-on-surface' : 'text-on-surface-variant line-through'}`}>{t.titulo}</span>
                      {t.fija && <Chip tono="bg-primary-fixed text-on-primary-fixed">Obligatoria</Chip>}
                      {!t.activa && <Chip tono="bg-surface-container text-on-surface-variant">Desactivada</Chip>}
                    </div>
                    <AccionesPlantilla id={t.id} titulo={t.titulo} activa={t.activa} fija={t.fija}
                      primera={i === 0} ultima={i === plantilla.length - 1} />
                  </li>
                ))}
              </ol>
            ) : (
              <div className="p-space-md"><Vacio>La plantilla está vacía. Pulsa «Añadir tarea» para crear la primera.</Vacio></div>
            )}
          </Tarjeta>
          <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
            «Obligatoria»: forma parte del requisito y no se puede quitar, renombrar ni desactivar.
          </p>
        </section>

        <section>
          <TituloSeccion>Pendientes</TituloSeccion>
          {conPendientes.length > 0 ? (
            <Tarjeta className="!p-0">
              <ul className="divide-y divide-surface-container-high/60">
                {conPendientes.map(({ e, total, hechas }) => (
                  <li key={e.id} className="flex items-center gap-space-md px-space-md py-3">
                    <Avatar nombre={nombreCompleto(e)} url={e.foto_path ? fotos.get(e.foto_path) : null} tamano="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-title-md text-[14px] font-bold text-on-surface">{nombreCompleto(e)}</p>
                      <Progreso hechas={hechas} total={total} />
                    </div>
                    <Link href={`/rrhh/empleados/${e.id}`} className="flex min-h-11 items-center font-label-md text-[13px] font-bold text-secondary hover:underline">
                      Ver ficha
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          ) : (
            <Vacio>Nadie tiene tareas del primer día pendientes.</Vacio>
          )}
        </section>
      </div>
    </>
  );
}
