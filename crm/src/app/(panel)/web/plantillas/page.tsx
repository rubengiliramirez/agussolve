import { cambiarPlantilla } from '@/app/actions/web';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CabeceraPagina, ChipEstado, MigasPan, Tarjeta } from '@/components/ui';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { portadaDeEjemplo } from '@/lib/web/ejemplo';
import { existePlantilla } from '@/lib/web/plantillas';
import type { EmpresaWeb } from '@/lib/web/tipos';
import type { PlantillaWeb } from '@/types/web';

export const dynamic = 'force-dynamic';

/** Empresa inventada para enseñar cómo queda cada plantilla. */
const EMPRESA_EJEMPLO: EmpresaWeb = {
  nombre: 'Tu empresa', cif: null, direccion: 'Calle Mayor 1', codigo_postal: '50001', ciudad: 'Zaragoza',
  provincia: 'Zaragoza', telefono: '976 000 000', email: 'hola@example.com',
};

const ACTIVA = { titulo: 'Activa', simbolo: '●', tono: 'bg-brand-emerald-tint text-on-secondary-fixed-variant' };
const INACTIVA = { titulo: 'Desactivada', simbolo: '▪', tono: 'bg-surface-container-highest text-on-surface-variant' };

/**
 * Pantalla 6 del plan: el catálogo de plantillas (DW4, DW11).
 * El diseño de cada una es código (lib/web/plantillas); aquí el administrador
 * decide cuáles se ofrecen al crear una web. Desactivar no rompe ninguna web.
 */
export default async function PlantillasWebPage() {
  const { supabase, perfil } = await sesionActual();
  const esAdmin = tieneRol(perfil, 'admin');

  const [plantillasRes, sitiosRes] = await Promise.all([
    supabase.from('plantillas_web').select('*').order('orden'),
    supabase.from('sitios_web').select('plantilla'),
  ]);
  const plantillas = (comprobar(plantillasRes, 'las plantillas') as PlantillaWeb[]).filter((p) => existePlantilla(p.clave));
  const usos = new Map<string, number>();
  for (const s of (sitiosRes.data ?? []) as Array<{ plantilla: string }>) usos.set(s.plantilla, (usos.get(s.plantilla) ?? 0) + 1);

  return (
    <>
      <MigasPan items={[{ texto: 'Web', href: '/web' }, { texto: 'Plantillas' }]} />
      <CabeceraPagina sobretitulo="Web" titulo="Plantillas" />
      <p className="mb-space-lg max-w-3xl font-body-sm text-[13px] text-on-surface-variant">
        Cada plantilla es un diseño con las páginas con las que nace la web. {esAdmin
          ? 'Las desactivadas no se ofrecen al crear una web ni al cambiar de plantilla, pero las webs que ya las usan siguen funcionando igual.'
          : 'Solo un administrador puede activarlas o desactivarlas.'}
      </p>
      <ul className="grid grid-cols-1 gap-space-lg md:grid-cols-2 2xl:grid-cols-3">
        {plantillas.map((p) => {
          const n = usos.get(p.clave) ?? 0;
          const usadaPor = n === 0 ? 'Ninguna web la usa' : n === 1 ? '1 web la usa' : `${n} webs la usan`;
          return (
            <li key={p.clave}>
              <Tarjeta className="h-full overflow-hidden p-0">
                <div className="pointer-events-none relative h-[220px] overflow-hidden bg-surface-container" aria-hidden>
                  <iframe title="" tabIndex={-1} sandbox="" loading="lazy"
                    srcDoc={portadaDeEjemplo(p.clave, EMPRESA_EJEMPLO, 'Tu empresa', 'ejemplo')}
                    style={{ width: 1280, height: 880, transform: 'scale(0.25)', transformOrigin: 'top left', border: 0 }} />
                </div>
                <div className="space-y-space-sm p-space-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-title-md text-[16px] font-bold text-primary">{p.nombre}</h2>
                    <ChipEstado estado={p.activa ? ACTIVA : INACTIVA} />
                  </div>
                  <p className="font-body-sm text-[12px] font-semibold text-on-surface-variant">{p.sector}</p>
                  <p className="font-body-sm text-[13px] text-on-surface">{p.descripcion}</p>
                  <p className="font-body-sm text-[12px] text-on-surface-variant">{usadaPor} · versión {p.version}</p>
                  {esAdmin && (
                    p.activa ? (
                      <BotonAccion
                        accion={cambiarPlantilla.bind(null, p.clave, false)}
                        texto="Desactivar" textoPendiente="Guardando…"
                        confirmar={n > 0
                          ? `¿Desactivar «${p.nombre}»? ${usadaPor}: seguirán funcionando y se podrán editar, pero no se ofrecerá para webs nuevas.`
                          : `¿Desactivar «${p.nombre}»? No se ofrecerá al crear webs.`}
                        textoConfirmar="Desactivar plantilla"
                      />
                    ) : (
                      <BotonAccion accion={cambiarPlantilla.bind(null, p.clave, true)} texto="Activar" textoPendiente="Guardando…" />
                    )
                  )}
                </div>
              </Tarjeta>
            </li>
          );
        })}
      </ul>
    </>
  );
}
