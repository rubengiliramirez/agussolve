'use client';

import Link from 'next/link';
import { useState } from 'react';

import { claseBoton, claseBotonSec } from '@/components/ui';

/**
 * Usuario y contraseña temporal de una cuenta recién creada.
 * Se enseña UNA vez: no se guarda en ningún sitio que se pueda volver a leer.
 */
export function CredencialesAcceso({
  correo, contrasena, aviso, mensaje, href, textoHref = 'Ir a la ficha', onCerrar,
}: {
  correo?: string; contrasena?: string; aviso?: string; mensaje?: string;
  href?: string; textoHref?: string; onCerrar: () => void;
}) {
  return (
    <div className="space-y-space-md">
      {mensaje && !contrasena && <p role="status" className="font-body-md text-[14px] text-on-surface">{mensaje}</p>}
      {correo && contrasena && (
        <>
          <p className="font-body-md text-[14px] text-on-surface">
            ✓ Cuenta creada. Dale estos datos a la persona para que entre al CRM:
          </p>
          <dl className="space-y-space-sm rounded-xl bg-surface-container-low p-space-md">
            <Dato etiqueta="Correo (usuario)" valor={correo} />
            <Dato etiqueta="Contraseña temporal" valor={contrasena} />
          </dl>
          <p className="font-body-sm text-[12px] text-on-surface-variant">
            Apúntala ahora: no se volverá a mostrar. La primera vez que entre, el CRM le pedirá que elija su
            propia contraseña. Si la pierde, usa «Restablecer contraseña» en su ficha.
          </p>
        </>
      )}
      {aviso && (
        <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
          ! {aviso}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-space-sm">
        {href ? (
          <>
            <button type="button" onClick={onCerrar} className={claseBotonSec}>Cerrar</button>
            <Link href={href} onClick={onCerrar} className={claseBoton}>{textoHref}</Link>
          </>
        ) : (
          <button type="button" onClick={onCerrar} className={claseBoton}>Hecho</button>
        )}
      </div>
    </div>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-space-sm">
      <div className="min-w-0">
        <dt className="font-label-md text-[12px] font-bold text-on-surface-variant">{etiqueta}</dt>
        <dd className="break-all font-mono text-[16px] font-semibold text-primary">{valor}</dd>
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(valor);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch { /* sin permiso de portapapeles: se copia a mano */ }
        }}
        className="min-h-11 rounded-lg px-3 font-label-md text-[13px] font-bold text-secondary hover:bg-surface-container"
      >
        <span aria-live="polite">{copiado ? '✓ Copiado' : 'Copiar'}</span>
      </button>
    </div>
  );
}
