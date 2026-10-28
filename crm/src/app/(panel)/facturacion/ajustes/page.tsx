import { guardarDatosEmisor } from '@/app/actions/facturacion';
import { FormularioModal } from '@/components/FormularioModal';
import { CabeceraPagina, Campo, claseInput, claseTh, MigasPan, Tarjeta, TituloSeccion } from '@/components/ui';
import { sesionActual, tieneRol } from '@/lib/sesion';
import { porcentaje } from '@/lib/ventas';
import type { DatosEmisor, SerieFactura } from '@/types/facturacion';
import type { TipoImpuesto } from '@/types/ventas';

export const dynamic = 'force-dynamic';

/**
 * Ajustes de facturación: datos fiscales de AgusSolve (los cambia el
 * administrador), series con su último número y tipos de IVA.
 */
export default async function AjustesFacturacionPage() {
  const { supabase, perfil } = await sesionActual();
  const admin = tieneRol(perfil, 'admin');

  const [emisorRes, seriesRes, impuestosRes] = await Promise.all([
    supabase.from('datos_emisor').select('*').eq('id', 1).maybeSingle(),
    supabase.from('series_factura').select('*').order('anio', { ascending: false }).order('codigo'),
    supabase.from('tipos_impuesto').select('*').order('porcentaje', { ascending: false }),
  ]);
  const e = emisorRes.data as DatosEmisor | null;
  const series = (seriesRes.data ?? []) as SerieFactura[];
  const impuestos = (impuestosRes.data ?? []) as TipoImpuesto[];
  const deEjemplo = !e || e.nif === 'B00000000' || e.razon_social.includes('ejemplo');

  return (
    <>
      <MigasPan items={[{ texto: 'Facturación', href: '/facturacion' }, { texto: 'Ajustes' }]} />
      <CabeceraPagina sobretitulo="Facturación" titulo="Ajustes" />

      <section className="mb-space-xl">
        <TituloSeccion
          accion={admin && e ? (
            <FormularioModal titulo="Datos fiscales de la empresa" etiquetaAbrir="Editar datos" etiquetaGuardar="Guardar datos" accion={guardarDatosEmisor} variante="secundario">
              <p className="font-body-sm text-[13px] text-on-surface-variant">
                Se imprimen en las facturas nuevas. Las ya emitidas guardan los datos que tenían al emitirse.
              </p>
              <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
                <Campo etiqueta="Razón social *" nombre="razon_social"><input id="razon_social" name="razon_social" required defaultValue={e.razon_social} className={claseInput} /></Campo>
                <Campo etiqueta="NIF *" nombre="nif"><input id="nif" name="nif" required maxLength={9} defaultValue={e.nif} className={`${claseInput} uppercase`} placeholder="B12345678" /></Campo>
                <Campo etiqueta="Dirección" nombre="direccion"><input id="direccion" name="direccion" defaultValue={e.direccion ?? ''} className={claseInput} /></Campo>
                <Campo etiqueta="Código postal" nombre="codigo_postal"><input id="codigo_postal" name="codigo_postal" defaultValue={e.codigo_postal ?? ''} className={claseInput} /></Campo>
                <Campo etiqueta="Ciudad" nombre="ciudad"><input id="ciudad" name="ciudad" defaultValue={e.ciudad ?? ''} className={claseInput} /></Campo>
                <Campo etiqueta="Provincia" nombre="provincia"><input id="provincia" name="provincia" defaultValue={e.provincia ?? ''} className={claseInput} /></Campo>
                <Campo etiqueta="País" nombre="pais"><input id="pais" name="pais" defaultValue={e.pais} className={claseInput} /></Campo>
                <Campo etiqueta="Correo" nombre="email"><input id="email" name="email" type="email" defaultValue={e.email ?? ''} className={claseInput} /></Campo>
                <Campo etiqueta="Teléfono" nombre="telefono"><input id="telefono" name="telefono" defaultValue={e.telefono ?? ''} className={claseInput} /></Campo>
                <Campo etiqueta="IBAN para transferencias" nombre="iban"><input id="iban" name="iban" defaultValue={e.iban ?? ''} className={`${claseInput} uppercase`} /></Campo>
              </div>
              <Campo etiqueta="Pie de factura" nombre="pie_factura">
                <textarea id="pie_factura" name="pie_factura" rows={2} maxLength={1000} defaultValue={e.pie_factura ?? ''} className={`${claseInput} resize-none`}
                  placeholder="Inscrita en el Registro Mercantil de Zaragoza…" />
              </Campo>
            </FormularioModal>
          ) : undefined}
        >
          Datos fiscales de AgusSolve
        </TituloSeccion>
        {deEjemplo && (
          <p role="alert" className="mb-space-md rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
            ! Son datos de ejemplo. {admin ? 'Pon los reales antes de emitir facturas de verdad.' : 'Pide al administrador que ponga los reales.'}
          </p>
        )}
        <Tarjeta>
          {e ? (
            <dl className="grid grid-cols-1 gap-x-space-lg gap-y-space-sm font-body-sm text-[13px] sm:grid-cols-2">
              <Dato titulo="Razón social">{e.razon_social}</Dato>
              <Dato titulo="NIF">{e.nif}</Dato>
              <Dato titulo="Dirección">{[e.direccion, e.codigo_postal, e.ciudad, e.provincia, e.pais].filter(Boolean).join(', ') || '—'}</Dato>
              <Dato titulo="Contacto">{[e.email, e.telefono].filter(Boolean).join(' · ') || '—'}</Dato>
              <Dato titulo="IBAN">{e.iban ?? '—'}</Dato>
              <Dato titulo="Pie de factura">{e.pie_factura ?? '—'}</Dato>
            </dl>
          ) : <p className="font-body-sm text-[13px] text-on-surface-variant">Sin datos.</p>}
        </Tarjeta>
      </section>

      <div className="grid grid-cols-1 gap-space-lg lg:grid-cols-2">
        <section>
          <TituloSeccion>Series de numeración</TituloSeccion>
          <p className="mb-space-sm font-body-sm text-[13px] text-on-surface-variant">
            F para facturas y R para rectificativas y abonos. La numeración empieza de cero cada año y no deja huecos: la pone la base de datos al emitir.
          </p>
          <Tarjeta>
            <table className="w-full">
              <caption className="sr-only">Series</caption>
              <thead><tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Serie</th><th scope="col" className={claseTh}>Año</th>
                <th scope="col" className={`${claseTh} text-right`}>Emitidas</th><th scope="col" className={claseTh}>Siguiente</th>
              </tr></thead>
              <tbody>
                {series.map((s) => (
                  <tr key={s.id} className="border-b border-surface-container-high/40 last:border-0">
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] font-bold">{s.codigo} · {s.tipo === 'ordinaria' ? 'Facturas' : 'Rectificativas'}</td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums">{s.anio}</td>
                    <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] tabular-nums">{s.ultimo_numero}</td>
                    <td className="py-space-sm font-mono text-[12px]">{s.codigo}{s.anio}-{String(s.ultimo_numero + 1).padStart(4, '0')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Tarjeta>
        </section>

        <section>
          <TituloSeccion>Tipos de IVA</TituloSeccion>
          <p className="mb-space-sm font-body-sm text-[13px] text-on-surface-variant">El que se usa por defecto en productos y líneas nuevas está marcado.</p>
          <Tarjeta>
            <ul className="divide-y divide-surface-container-high/50 font-body-sm text-[13px]">
              {impuestos.map((i) => (
                <li key={i.id} className="flex flex-wrap justify-between gap-space-sm py-space-sm">
                  <span className="font-semibold text-on-surface">{i.nombre}{i.por_defecto ? ' · ✓ por defecto' : ''}</span>
                  <span className="tabular-nums text-on-surface-variant">{porcentaje(i.porcentaje)}</span>
                  {i.causa_exencion && <span className="basis-full text-[12px] text-on-surface-variant">{i.causa_exencion}</span>}
                </li>
              ))}
            </ul>
          </Tarjeta>
        </section>
      </div>
    </>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-on-surface-variant">{titulo}:</dt>
      <dd className="text-on-surface">{children}</dd>
    </div>
  );
}
