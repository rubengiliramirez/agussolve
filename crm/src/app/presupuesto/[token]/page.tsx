import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { BotonImprimir } from '@/components/ventas/BotonImprimir';
import { FirmaCliente } from '@/components/ventas/FirmaCliente';
import { claseTh } from '@/components/ui';
import { fecha, fechaYHora, importe } from '@/lib/formato';
import { clienteAnonimo } from '@/lib/supabase/anonimo';
import { cantidad, desgloseImpuestos, porcentaje } from '@/lib/ventas';
import type { TipoLinea } from '@/types/ventas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Presupuesto · AgusSolve',
  robots: { index: false, follow: false },
};

interface Publico {
  numero: string;
  estado: 'enviado' | 'aceptado' | 'rechazado' | 'cancelado' | 'caducado';
  fecha_emision: string;
  valido_hasta: string;
  dias_pago: number;
  fecha_entrega_prevista: string | null;
  condiciones: string | null;
  total: number;
  emisor: Record<string, string | null> | null;
  cliente: Record<string, string | null>;
  contacto: { nombre: string } | null;
  aceptado: { nombre: string; fecha: string } | null;
  lineas: Array<{
    tipo: TipoLinea; descripcion: string; cantidad: number; precio_unitario: number;
    descuento_pct: number; porcentaje_impuesto: number; base: number; cuota: number;
  }>;
}

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lo que ve el cliente al abrir el enlace: el presupuesto y los botones para
 * aceptarlo (con firma) o rechazarlo. No necesita cuenta. La página no enlaza
 * con el resto del CRM.
 */
export default async function PresupuestoPublicoPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN.test(token)) notFound();

  const { data } = await clienteAnonimo().rpc('presupuesto_publico', { p_token: token });
  if (!data) notFound();
  const p = data as unknown as Publico;

  const desglose = desgloseImpuestos(p.lineas.map((l) => ({ ...l, tipo_linea: l.tipo })));
  const base = desglose.reduce((s, d) => s + d.base, 0);
  const cuota = desglose.reduce((s, d) => s + d.cuota, 0);
  const e = p.emisor ?? {};

  return (
    <main className="h-screen overflow-y-auto bg-background px-margin-mobile py-space-xl print:h-auto print:overflow-visible print:bg-surface-container-lowest print:p-0">
      <article className="mx-auto max-w-3xl rounded-2xl bg-surface-container-lowest p-space-lg shadow-tier-2 print:shadow-none sm:p-space-xl">
        {/* Cabecera del documento */}
        <header className="flex flex-wrap items-start justify-between gap-space-md border-b border-surface-container-high pb-space-md">
          <div>
            <p className="font-headline-sm text-headline-sm font-bold text-primary">{e.razon_social ?? 'AgusSolve'}</p>
            <p className="font-body-sm text-[12px] text-on-surface-variant">
              {[e.nif, e.direccion, [e.codigo_postal, e.ciudad].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
            </p>
            <p className="font-body-sm text-[12px] text-on-surface-variant">{[e.email, e.telefono].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="text-right">
            <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">Presupuesto</p>
            <h1 className="font-headline-md text-headline-md font-bold text-primary">{p.numero}</h1>
            <p className="font-body-sm text-[13px] text-on-surface-variant">Fecha: {fecha(p.fecha_emision)}</p>
            <p className="font-body-sm text-[13px] text-on-surface-variant">Válido hasta: {fecha(p.valido_hasta)}</p>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-space-md py-space-md font-body-sm text-[13px] sm:grid-cols-2">
          <div>
            <p className="font-label-md text-[12px] font-bold text-on-surface-variant">Para</p>
            <p className="font-semibold text-on-surface">{p.cliente.nombre}</p>
            <p className="text-on-surface-variant">
              {[p.cliente.cif, p.cliente.direccion, [p.cliente.codigo_postal, p.cliente.ciudad].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
            </p>
            {p.contacto && <p className="text-on-surface-variant">A la atención de {p.contacto.nombre}</p>}
          </div>
          <div className="sm:text-right">
            <p className="font-label-md text-[12px] font-bold text-on-surface-variant">Condiciones</p>
            <p className="text-on-surface">Pago: {p.dias_pago === 0 ? 'al contado' : `a ${p.dias_pago} días`}</p>
            {p.fecha_entrega_prevista && <p className="text-on-surface">Entrega prevista: {fecha(p.fecha_entrega_prevista)}</p>}
          </div>
        </section>

        {/* Líneas: en el móvil, una tarjeta por línea; desde tablet, tabla */}
        <ul className="space-y-space-sm sm:hidden" aria-label="Detalle del presupuesto">
          {p.lineas.map((l, i) => (
            l.tipo === 'producto' ? (
              <li key={i} className="border-b border-surface-container-high/40 pb-space-sm last:border-0">
                <p className="whitespace-pre-wrap font-body-md text-[14px] text-on-surface">{l.descripcion}</p>
                <p className="mt-1 flex justify-between gap-space-sm font-body-sm text-[13px] text-on-surface-variant">
                  <span>
                    {cantidad(l.cantidad)} × {importe(l.precio_unitario)}
                    {Number(l.descuento_pct) > 0 ? ` · −${porcentaje(l.descuento_pct)}` : ''} · IVA {porcentaje(l.porcentaje_impuesto)}
                  </span>
                  <strong className="whitespace-nowrap font-bold text-primary">{importe(l.base)}</strong>
                </p>
              </li>
            ) : (
              <li key={i} className={l.tipo === 'seccion' ? 'pt-space-sm font-title-md text-[14px] font-bold text-primary' : 'whitespace-pre-wrap font-body-sm text-[13px] italic text-on-surface-variant'}>
                {l.descripcion}
              </li>
            )
          ))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full">
            <caption className="sr-only">Detalle del presupuesto</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Concepto</th>
                <th scope="col" className={`${claseTh} text-right`}>Cantidad</th>
                <th scope="col" className={`${claseTh} text-right`}>Precio</th>
                <th scope="col" className={`${claseTh} text-right`}>IVA</th>
                <th scope="col" className={`${claseTh} text-right`}>Importe</th>
              </tr>
            </thead>
            <tbody>
              {p.lineas.map((l, i) => (
                <tr key={i} className="border-b border-surface-container-high/40 align-top last:border-0">
                  {l.tipo === 'producto' ? (
                    <>
                      <td className="whitespace-pre-wrap py-space-sm pr-space-md font-body-md text-[14px] text-on-surface">
                        {l.descripcion}
                        {Number(l.descuento_pct) > 0 && <span className="block font-body-sm text-[12px] text-on-surface-variant">Descuento {porcentaje(l.descuento_pct)}</span>}
                      </td>
                      <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums">{cantidad(l.cantidad)}</td>
                      <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums">{importe(l.precio_unitario)}</td>
                      <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-body-sm text-[13px] tabular-nums">{porcentaje(l.porcentaje_impuesto)}</td>
                      <td className="whitespace-nowrap py-space-sm pl-space-sm pr-space-md text-right last:pr-0 font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(l.base)}</td>
                    </>
                  ) : (
                    <td colSpan={5} className={l.tipo === 'seccion'
                      ? 'pb-1 pt-space-md font-title-md text-[14px] font-bold text-primary'
                      : 'whitespace-pre-wrap py-space-sm font-body-sm text-[13px] italic text-on-surface-variant'}>
                      {l.descripcion}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="ml-auto mt-space-md w-full max-w-xs space-y-1 border-t border-surface-container-high pt-space-sm font-body-sm text-[13px]">
          <div className="flex justify-between gap-space-md"><dt className="text-on-surface-variant">Base imponible</dt><dd className="tabular-nums">{importe(base)}</dd></div>
          {desglose.map((d) => (
            <div key={d.porcentaje} className="flex justify-between gap-space-md">
              <dt className="text-on-surface-variant">IVA {porcentaje(d.porcentaje)}</dt><dd className="tabular-nums">{importe(d.cuota)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-space-md border-t border-surface-container-high pt-1">
            <dt className="font-bold text-primary">Total</dt>
            <dd className="font-headline-sm text-[20px] font-bold tabular-nums text-primary">{importe(base + cuota)}</dd>
          </div>
        </dl>

        {p.condiciones && (
          <section className="mt-space-lg border-t border-surface-container-high pt-space-md">
            <h2 className="font-label-md text-[13px] font-bold text-primary">Términos y condiciones</h2>
            <p className="mt-1 whitespace-pre-wrap font-body-sm text-[13px] text-on-surface-variant">{p.condiciones}</p>
          </section>
        )}

        {/* Respuesta del cliente */}
        <section className="mt-space-xl border-t border-surface-container-high pt-space-lg print:hidden" aria-labelledby="respuesta">
          <h2 id="respuesta" className="mb-space-md font-headline-sm text-headline-sm font-bold text-primary">
            {p.estado === 'enviado' ? '¿Te encaja?' : 'Estado del presupuesto'}
          </h2>
          {p.estado === 'enviado' && <FirmaCliente token={token} contacto={p.contacto?.nombre ?? null} />}
          {p.estado === 'aceptado' && (
            <p className="rounded-xl bg-brand-emerald-tint p-space-md font-body-md text-[15px] font-semibold text-on-secondary-fixed-variant">
              ✓ Aceptado por {p.aceptado?.nombre} el {p.aceptado ? fechaYHora(p.aceptado.fecha) : ''}. ¡Gracias!
            </p>
          )}
          {p.estado === 'caducado' && (
            <p className="rounded-xl bg-surface-container p-space-md font-body-md text-[15px] text-on-surface">
              ! Este presupuesto caducó el {fecha(p.valido_hasta)}. Escríbenos y te preparamos uno actualizado.
            </p>
          )}
          {p.estado === 'rechazado' && (
            <p className="rounded-xl bg-surface-container p-space-md font-body-md text-[15px] text-on-surface">
              Has indicado que no te interesa. Si cambias de idea, escríbenos.
            </p>
          )}
          {p.estado === 'cancelado' && (
            <p className="rounded-xl bg-surface-container p-space-md font-body-md text-[15px] text-on-surface">
              Este presupuesto ya no está disponible.
            </p>
          )}
        </section>

        <footer className="mt-space-lg flex flex-wrap items-center justify-between gap-space-sm print:hidden">
          <p className="font-body-sm text-[12px] text-on-surface-variant">
            Este enlace es personal: no lo compartas fuera de tu empresa.
          </p>
          <BotonImprimir />
        </footer>
      </article>
    </main>
  );
}
