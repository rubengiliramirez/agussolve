import Link from 'next/link';

import { CabeceraPagina, claseTh, MigasPan, Tarjeta, Vacio } from '@/components/ui';
import { fechaYHora } from '@/lib/formato';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { AVISO_VERIFACTU, type EslabonCadena } from '@/types/facturacion';

export const dynamic = 'force-dynamic';

/**
 * Comprobar la cadena de huellas. Cada vez que se abre, la base de datos
 * (comprobar_cadena) recalcula la huella de todas las facturas emitidas y
 * comprueba que cada una enlaza con la anterior. Si alguien ha tocado una
 * factura a mano en la base de datos, o ha borrado alguna, aparece aquí.
 */
export default async function CadenaPage() {
  const { supabase, perfil } = await sesionActual();
  const puede = tieneRol(perfil, 'admin', 'administracion');

  const cabecera = (
    <>
      <MigasPan items={[{ texto: 'Facturación', href: '/facturacion' }, { texto: 'Registro de facturas' }]} />
      <CabeceraPagina sobretitulo="Facturación" titulo="Registro de facturas" />
    </>
  );
  if (!puede) {
    return <>{cabecera}<Vacio>Solo Administración puede comprobar el registro de facturas.</Vacio></>;
  }

  const { data, error } = await supabase.rpc('comprobar_cadena');
  const eslabones = (data ?? []) as EslabonCadena[];
  const rotos = eslabones.filter((e) => !e.correcta);
  const facturas = eslabones.filter((e) => e.codigo).length;

  return (
    <>
      {cabecera}

      <p className="mb-space-md max-w-3xl font-body-md text-[14px] text-on-surface-variant">
        Cada factura emitida guarda una huella calculada con sus datos y con la huella de la anterior, como los
        eslabones de una cadena. Esta página la recalcula ahora mismo: si alguien ha cambiado o borrado una
        factura fuera del CRM, el eslabón aparece roto.
      </p>
      <p className="mb-space-lg max-w-3xl rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-[13px] text-on-surface-variant ring-1 ring-outline-variant">
        {AVISO_VERIFACTU}
      </p>

      {error ? (
        <p role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
          ! No se pudo comprobar: {error.message}
        </p>
      ) : facturas === 0 && rotos.length === 0 ? (
        <Vacio>Todavía no hay facturas emitidas. La cadena empieza con la primera que emitas.</Vacio>
      ) : (
        <>
          <Tarjeta className={`mb-space-lg ${rotos.length ? 'ring-2 ring-error/40' : ''}`}>
            {rotos.length === 0 ? (
              <p role="status" className="font-title-md text-title-md font-bold text-on-secondary-fixed-variant">
                ✓ Cadena correcta: {facturas} {facturas === 1 ? 'factura comprobada' : 'facturas comprobadas'}, ninguna modificada.
              </p>
            ) : (
              <p role="alert" className="font-title-md text-title-md font-bold text-error">
                ! {rotos.length} {rotos.length === 1 ? 'eslabón roto' : 'eslabones rotos'}: revisa {rotos[0].codigo ?? 'el final de la cadena'} y avisa al administrador.
              </p>
            )}
            <p className="mt-1 font-body-sm text-[12px] text-on-surface-variant">Comprobado el {fechaYHora(new Date().toISOString())}.</p>
          </Tarjeta>

          <Tarjeta className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <caption className="sr-only">Facturas de la cadena, en orden de registro</caption>
              <thead>
                <tr className="border-b border-surface-container-high text-left">
                  <th scope="col" className={claseTh}>N.º</th>
                  <th scope="col" className={claseTh}>Factura</th>
                  <th scope="col" className={claseTh}>Registrada</th>
                  <th scope="col" className={claseTh}>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {eslabones.map((e) => (
                  <tr key={`${e.orden}-${e.codigo}`} className={`border-b border-surface-container-high/40 last:border-0 ${e.correcta ? '' : 'bg-error-container/40'}`}>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{e.orden}</td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] font-bold">
                      {e.codigo ? (
                        <Link href={`/facturacion?q=${encodeURIComponent(e.codigo)}`} className="text-secondary hover:underline">{e.codigo}</Link>
                      ) : '—'}
                    </td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fechaYHora(e.registrada_en)}</td>
                    <td className="py-space-sm font-body-sm text-[13px]">
                      {e.correcta
                        ? <span className="font-semibold text-on-secondary-fixed-variant">✓ Correcta</span>
                        : <span className="font-semibold text-error">✕ {e.motivo}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Tarjeta>
        </>
      )}
    </>
  );
}
