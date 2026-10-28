import Link from 'next/link';

import { guardarMiPerfil } from '@/app/actions/crm';
import { FormularioModal } from '@/components/FormularioModal';
import { GestionMiembro } from '@/components/GestionMiembro';
import { CabeceraPagina, Campo, Chip, claseBotonSec, claseInput, Tarjeta, TituloSeccion } from '@/components/ui';
import { fechaCorta, iniciales } from '@/lib/formato';
import { ETIQUETAS_ROL } from '@/lib/roles';
import { esAdmin, sesionActual } from '@/lib/sesion';
import type { Perfil } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function PerfilPage() {
  const { supabase, perfil, user } = await sesionActual();
  if (!perfil || !user) return null;

  const admin = esAdmin(perfil);

  const { data } = admin
    ? await supabase.from('perfiles').select('*').order('activo').order('nombre_completo')
    : { data: [] };
  const equipo = (data ?? []) as Perfil[];
  const pendientes = equipo.filter((p) => !p.activo).length;

  return (
    <>
      <CabeceraPagina sobretitulo="Tu cuenta" titulo="Mi perfil" />

      <div className="grid grid-cols-1 gap-space-lg lg:grid-cols-3">
        <Tarjeta className="lg:col-span-1">
          <div className="flex items-center gap-space-md">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-secondary text-lg font-bold text-on-secondary">
              {iniciales(perfil.nombre_completo)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-title-md text-title-md font-bold text-on-surface">
                {perfil.nombre_completo}
              </p>
              <p className="truncate font-body-sm text-[13px] text-on-surface-variant">{perfil.email}</p>
            </div>
          </div>

          <dl className="mt-space-md space-y-1 border-t border-surface-container-high/60 pt-space-md font-body-sm text-[13px]">
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">Rol</dt>
              <dd className="font-semibold text-primary">{ETIQUETAS_ROL[perfil.rol]}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">Teléfono</dt>
              <dd className="font-semibold text-primary">{perfil.telefono ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-on-surface-variant">En el equipo desde</dt>
              <dd className="font-semibold text-primary">{fechaCorta(perfil.fecha_creacion)}</dd>
            </div>
          </dl>

          <div className="mt-space-md flex flex-wrap gap-space-sm">
            <FormularioModal
              titulo="Editar perfil"
              etiquetaAbrir="Editar datos"
              etiquetaGuardar="Guardar"
              accion={guardarMiPerfil}
            >
              <Campo etiqueta="Nombre completo *" nombre="nombre_completo">
                <input id="nombre_completo" name="nombre_completo" required minLength={2} maxLength={120} defaultValue={perfil.nombre_completo} className={claseInput} />
              </Campo>
              <Campo etiqueta="Teléfono" nombre="telefono">
                <input id="telefono" name="telefono" type="tel" maxLength={30} defaultValue={perfil.telefono ?? ''} className={claseInput} />
              </Campo>
              <p className="font-body-sm text-[12px] text-on-surface-variant">
                Tu nombre aparece en el historial, en las tareas y en la variable {'{{comercial}}'} de los mensajes.
              </p>
            </FormularioModal>
            <Link href="/nueva-contrasena" className={claseBotonSec}>
              Cambiar contraseña
            </Link>
          </div>
        </Tarjeta>

        {admin && (
          <section className="lg:col-span-2">
            <TituloSeccion>
              Equipo {pendientes > 0 && <Chip tono="bg-error-container text-on-error-container">{pendientes} pendiente{pendientes > 1 ? 's' : ''}</Chip>}
            </TituloSeccion>
            <Tarjeta>
              <ul className="divide-y divide-surface-container-high/50">
                {equipo.map((miembro) => (
                  <li key={miembro.id} className="flex flex-wrap items-center justify-between gap-space-sm py-space-sm first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-space-sm">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-[11px] font-bold text-on-primary">
                        {iniciales(miembro.nombre_completo)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-title-md text-[14px] font-bold text-on-surface">
                          {miembro.nombre_completo}
                          {miembro.id === perfil.id && <span className="font-normal text-on-surface-variant"> (tú)</span>}
                        </p>
                        <p className="truncate font-body-sm text-[12px] text-on-surface-variant">{miembro.email}</p>
                      </div>
                    </div>
                    {miembro.id === perfil.id ? (
                      <Chip tono="bg-brand-emerald-tint text-brand-emerald">Administrador</Chip>
                    ) : (
                      <GestionMiembro id={miembro.id} activo={miembro.activo} rol={miembro.rol} />
                    )}
                  </li>
                ))}
              </ul>
            </Tarjeta>
            <p className="mt-space-md font-body-sm text-[12px] text-on-surface-variant/70">
              Las cuentas nuevas se crean en Supabase → Authentication → Users y aparecen aquí
              desactivadas. Hasta que las actives no ven ningún dato: lo impide RLS en la base de
              datos, no solo esta pantalla.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
