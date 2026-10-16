'use client';

import { useEffect, useId, useState, useTransition } from 'react';

import { crearCuentaFicha, restablecerContrasenaFicha } from '@/app/actions/rrhh';
import { CredencialesAcceso } from '@/components/CredencialesAcceso';
import { claseBoton, claseBotonSec } from '@/components/ui';
import type { Resultado } from '@/lib/sesion';

/**
 * Cuenta de acceso de una ficha (solo RRHH):
 *  - sin cuenta → «Crear cuenta de acceso» (elige el rol);
 *  - con cuenta → «Restablecer contraseña» (pide confirmación).
 * En los dos casos enseña una vez el usuario y la contraseña temporal.
 */
export function AccesoEmpleado({
  empleadoId, nombre, tieneCuenta,
}: { empleadoId: string; nombre: string; tieneCuenta: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [rol, setRol] = useState<'empleado' | 'comercial'>('empleado');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pendiente, startTransition] = useTransition();
  const idTitulo = useId();

  const cerrar = () => { if (!pendiente) { setAbierto(false); setResultado(null); } };
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  });

  const ejecutar = () => startTransition(async () => {
    setResultado(tieneCuenta ? await restablecerContrasenaFicha(empleadoId) : await crearCuentaFicha(empleadoId, rol));
  });

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={claseBotonSec}>
        {tieneCuenta ? 'Restablecer contraseña' : 'Crear cuenta de acceso'}
      </button>

      {abierto && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inverse-surface/40 p-space-md">
          <div role="dialog" aria-modal="true" aria-labelledby={idTitulo}
            className="my-space-xl w-full max-w-lg rounded-2xl bg-surface-container-lowest p-space-lg text-left shadow-flyout">
            <h2 id={idTitulo} className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">
              {tieneCuenta ? `Restablecer la contraseña de ${nombre}` : `Crear la cuenta de ${nombre}`}
            </h2>

            {resultado?.ok ? (
              <CredencialesAcceso
                correo={resultado.credenciales?.correo}
                contrasena={resultado.credenciales?.contrasena}
                onCerrar={cerrar}
              />
            ) : (
              <div className="space-y-space-md">
                {tieneCuenta ? (
                  <p className="font-body-md text-[14px] text-on-surface">
                    Se le pondrá una contraseña temporal nueva y la actual dejará de funcionar. Al entrar tendrá que
                    elegir otra.
                  </p>
                ) : (
                  <div className="space-y-1">
                    <label htmlFor={`${idTitulo}-rol`} className="font-label-md text-[13px] font-bold text-primary">Acceso al CRM *</label>
                    <select id={`${idTitulo}-rol`} value={rol} onChange={(e) => setRol(e.target.value as 'empleado' | 'comercial')}
                      className="w-full rounded-lg bg-surface-container-low px-3 py-2 font-body-md text-[14px] text-on-surface outline-none focus:ring-2 focus:ring-brand-teal">
                      <option value="empleado">Solo su espacio de RRHH (fichar, vacaciones, nóminas…)</option>
                      <option value="comercial">RRHH y ventas (comercial)</option>
                    </select>
                    <p className="font-body-sm text-[12px] text-on-surface-variant">Su usuario será su correo corporativo.</p>
                  </div>
                )}
                {resultado && !resultado.ok && (
                  <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
                    {resultado.error}
                  </p>
                )}
                <div className="flex justify-end gap-space-sm">
                  <button type="button" onClick={cerrar} disabled={pendiente} className={claseBotonSec}>Cancelar</button>
                  <button type="button" onClick={ejecutar} disabled={pendiente} className={claseBoton}>
                    {pendiente ? 'Creando…' : tieneCuenta ? 'Restablecer contraseña' : 'Crear cuenta'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
