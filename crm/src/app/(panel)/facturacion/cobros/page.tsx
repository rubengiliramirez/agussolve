import Link from 'next/link';

import { marcarRecordatorio, prepararRecordatorios } from '@/app/actions/finanzas';
import { Indicador } from '@/components/facturacion/Indicador';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CabeceraPagina, Chip, claseTh, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { enlaceCorreo, nivelRecordatorio, NIVELES_RECORDATORIO } from '@/lib/finanzas';
import { fecha, fechaYHora, hoyMadrid, importe, plural } from '@/lib/formato';
import { clienteSupabase, comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import { ESTADO_COBRO, type Cobro, type FacturaVista, type RecordatorioCobro } from '@/types/facturacion';
import { ETIQUETAS_FORMA_PAGO } from '@/types/ventas';

export const dynamic = 'force-dynamic';

type Pendiente = Pick<FacturaVista, 'id' | 'codigo' | 'empresa_id' | 'empresa_nombre' | 'pendiente' | 'fecha_vencimiento' | 'dias_vencida' | 'estado_cobro' | 'receptor'>;

/**
 * Cobros y recobro: lo que falta por cobrar, los recordatorios de las
 * facturas vencidas (se preparan aquí y se envían desde el correo de quien
 * los revisa, DV8) y los últimos cobros registrados.
 */
export default async function CobrosPage() {
  const supabase = await clienteSupabase();
  // El perfil (solo para lo que se enseña) se resuelve a la vez que las consultas
  const sesionP = sesionActual();
  const hoy = hoyMadrid();
  const inicioMes = `${hoy.slice(0, 7)}-01`;

  const [pendientesRes, recordatoriosRes, cobrosRes, cobrosMesRes] = await Promise.all([
    supabase.from('vista_facturas')
      .select('id, codigo, empresa_id, empresa_nombre, pendiente, fecha_vencimiento, dias_vencida, estado_cobro, receptor')
      .in('estado_cobro', ['pendiente', 'parcial', 'vencida'])
      .order('fecha_vencimiento', { ascending: true }),
    supabase.from('recordatorios_cobro').select('*').order('fecha_creacion', { ascending: false }).limit(200),
    supabase.from('cobros').select('*').order('fecha', { ascending: false }).order('fecha_creacion', { ascending: false }).limit(25),
    supabase.from('cobros').select('importe').gte('fecha', inicioMes),
  ]);
  const { perfil } = await sesionP;
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  const pendientes = comprobar(pendientesRes, 'las facturas pendientes') as Pendiente[];
  const recordatorios = comprobar(recordatoriosRes, 'los recordatorios') as RecordatorioCobro[];
  const cobros = comprobar(cobrosRes, 'los cobros') as Cobro[];
  const cobradoMes = ((cobrosMesRes.data ?? []) as Array<{ importe: number }>).reduce((s, c) => s + Number(c.importe), 0);

  // Datos de las facturas de los recordatorios y de los cobros (código, cliente, correo)
  const idsFacturas = [...new Set([...recordatorios.map((r) => r.factura_id), ...cobros.map((c) => c.factura_id)])];
  const { data: facturasRes } = idsFacturas.length
    ? await supabase.from('vista_facturas').select('id, codigo, empresa_id, empresa_nombre, pendiente, dias_vencida, estado_cobro, receptor').in('id', idsFacturas)
    : { data: [] };
  const facturas = new Map(((facturasRes ?? []) as Pendiente[]).map((f) => [f.id, f]));
  const idsEmpresas = [...new Set([...facturas.values()].map((f) => f.empresa_id))];
  const { data: empresasRes } = idsEmpresas.length
    ? await supabase.from('empresas').select('id, email_facturacion').in('id', idsEmpresas)
    : { data: [] };
  const correoEmpresa = new Map(((empresasRes ?? []) as Array<{ id: string; email_facturacion: string | null }>).map((e) => [e.id, e.email_facturacion]));
  const correoDe = (f: Pendiente | undefined) =>
    f ? ((f.receptor as Record<string, string | null> | null)?.email ?? correoEmpresa.get(f.empresa_id) ?? null) : null;

  const vencidas = pendientes.filter((f) => f.estado_cobro === 'vencida');
  // Un recordatorio solo tiene sentido si su factura sigue vencida; si ya se cobró o se anuló, sobra
  const preparados = recordatorios.filter((r) => r.estado === 'preparado');
  const porEnviar = preparados.filter((r) => facturas.get(r.factura_id)?.estado_cobro === 'vencida');
  const sobran = preparados.filter((r) => facturas.get(r.factura_id)?.estado_cobro !== 'vencida');
  const ultimoDe = (facturaId: string) => recordatorios.find((r) => r.factura_id === facturaId && r.estado !== 'cancelado');
  const suma = (lista: Pendiente[]) => lista.reduce((s, f) => s + Number(f.pendiente), 0);

  return (
    <>
      <CabeceraPagina sobretitulo="Facturación" titulo="Cobros y recobro">
        {puedeEditar && (
          <BotonAccion variante="principal" texto="Preparar recordatorios" textoPendiente="Preparando…" accion={prepararRecordatorios.bind(null, undefined)} />
        )}
      </CabeceraPagina>

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href="/facturacion?estado=pendiente" valor={importe(suma(pendientes))} titulo="Pendiente de cobro" nota={plural(pendientes.length, 'factura')} />
        <Indicador href="#vencidas" valor={importe(suma(vencidas))} titulo="Vencido" nota={plural(vencidas.length, 'factura')} aviso={vencidas.length > 0} />
        <Indicador href="#cobros" valor={importe(cobradoMes)} titulo="Cobrado este mes" nota="Ver los últimos cobros" />
        <Indicador href="#recordatorios" valor={String(porEnviar.length)} titulo="Recordatorios por enviar" nota="Revísalos y envíalos" />
      </section>

      {/* ------------------------------------------------ recordatorios */}
      <section id="recordatorios" className="mb-space-xl scroll-mt-space-lg">
        <TituloSeccion>Recordatorios por enviar</TituloSeccion>
        {porEnviar.length === 0 ? (
          <Vacio>
            No hay recordatorios pendientes.
            {puedeEditar && vencidas.length > 0 && ' Pulsa «Preparar recordatorios» para las facturas vencidas.'}
          </Vacio>
        ) : (
          <ul className="grid grid-cols-1 gap-space-md xl:grid-cols-2">
            {porEnviar.map((r) => {
              const f = facturas.get(r.factura_id);
              return (
                <li key={r.id}>
                  <Tarjeta className="h-full">
                    <div className="flex flex-wrap items-center justify-between gap-space-sm">
                      <Chip tono={r.nivel === 3 ? 'bg-error-container text-on-error-container' : 'bg-surface-container-highest text-primary'}>
                        Nivel {r.nivel} · {NIVELES_RECORDATORIO[r.nivel].titulo}
                      </Chip>
                      <span className="font-body-sm text-[12px] text-on-surface-variant">Preparado el {fecha(r.fecha_creacion)}</span>
                    </div>
                    <p className="mt-space-sm font-body-sm text-[13px] text-on-surface">
                      <Link href={`/facturacion/facturas/${r.factura_id}`} className="font-bold text-secondary hover:underline">{f?.codigo}</Link>
                      {' · '}{f?.empresa_nombre}{f && f.dias_vencida > 0 ? ` · vencida hace ${f.dias_vencida} días · ${importe(f.pendiente)}` : ''}
                    </p>
                    <p className="mt-space-sm font-label-md text-[14px] font-bold text-primary">{r.asunto}</p>
                    <details className="mt-1">
                      <summary className="cursor-pointer font-body-sm text-[13px] font-semibold text-secondary">Ver el texto</summary>
                      <p className="mt-1 whitespace-pre-wrap rounded-lg bg-surface-container-low p-space-sm font-body-sm text-[13px] text-on-surface">{r.cuerpo}</p>
                    </details>
                    <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
                      Para: {correoDe(f) ?? 'el cliente no tiene correo de facturación (añádelo en su ficha de empresa)'}
                    </p>
                    {puedeEditar && (
                      <div className="mt-space-md flex flex-wrap items-start gap-space-sm">
                        <a href={enlaceCorreo(correoDe(f), r.asunto, r.cuerpo)} className="inline-flex min-h-11 items-center rounded-lg bg-brand-navy px-4 font-label-md text-[14px] font-bold text-on-primary hover:bg-brand-navy-hover">
                          Preparar correo
                        </a>
                        <BotonAccion texto="Marcar como enviado" accion={marcarRecordatorio.bind(null, r.id, 'marcado_enviado')} />
                        <BotonAccion
                          variante="texto" texto="Descartar" textoPendiente="Descartando…"
                          accion={marcarRecordatorio.bind(null, r.id, 'cancelado')}
                          confirmar={`¿Descartar el recordatorio de ${f?.codigo}? No se enviará. Se podrá preparar otro más adelante si sigue sin pagarse.`}
                          textoConfirmar="Descartar recordatorio"
                        />
                      </div>
                    )}
                  </Tarjeta>
                </li>
              );
            })}
          </ul>
        )}

        {sobran.length > 0 && (
          <div className="mt-space-md rounded-lg bg-surface-container-low p-space-md ring-1 ring-outline-variant">
            <p className="font-body-sm text-[13px] font-semibold text-on-surface">
              {plural(sobran.length, 'recordatorio ya no hace falta', 'recordatorios ya no hacen falta')}: la factura se ha cobrado o se ha anulado.
            </p>
            <ul className="mt-space-sm space-y-space-sm">
              {sobran.map((r) => {
                const f = facturas.get(r.factura_id);
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-space-sm font-body-sm text-[13px]">
                    <Link href={`/facturacion/facturas/${r.factura_id}`} className="font-bold text-secondary hover:underline">{f?.codigo}</Link>
                    <span className="text-on-surface-variant">{f?.empresa_nombre} · nivel {r.nivel} · {f ? ESTADO_COBRO[f.estado_cobro].titulo.toLowerCase() : ''}</span>
                    {puedeEditar && (
                      <BotonAccion variante="texto" texto="Descartar" textoPendiente="Descartando…" accion={marcarRecordatorio.bind(null, r.id, 'cancelado')} />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* ------------------------------------------------ vencidas */}
      <section id="vencidas" className="mb-space-xl scroll-mt-space-lg">
        <TituloSeccion>Facturas vencidas</TituloSeccion>
        <p className="-mt-space-sm mb-space-md font-body-sm text-[13px] text-on-surface-variant">
          Avisos: {Object.entries(NIVELES_RECORDATORIO).map(([n, v]) => `nivel ${n}, ${v.titulo.toLowerCase()} (${v.desde})`).join(' · ')}.
        </p>
        {vencidas.length === 0 ? (
          <Vacio>✓ No hay facturas vencidas.</Vacio>
        ) : (
          <Tarjeta className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <caption className="sr-only">Facturas vencidas</caption>
              <thead>
                <tr className="border-b border-surface-container-high text-left">
                  <th scope="col" className={claseTh}>Factura</th>
                  <th scope="col" className={claseTh}>Cliente</th>
                  <th scope="col" className={claseTh}>Venció</th>
                  <th scope="col" className={`${claseTh} text-right`}>Días</th>
                  <th scope="col" className={`${claseTh} text-right`}>Pendiente</th>
                  <th scope="col" className={claseTh}>Último aviso</th>
                </tr>
              </thead>
              <tbody>
                {vencidas.map((f) => {
                  const ultimo = ultimoDe(f.id);
                  const toca = nivelRecordatorio(f.dias_vencida);
                  return (
                    <tr key={f.id} className="border-b border-surface-container-high/40 last:border-0">
                      <td className="py-space-sm pr-space-md">
                        <Link href={`/facturacion/facturas/${f.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">{f.codigo}</Link>
                      </td>
                      <td className="py-space-sm pr-space-md font-body-md text-[14px]">{f.empresa_nombre}</td>
                      <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums text-on-surface-variant">{fecha(f.fecha_vencimiento)}</td>
                      <td className="py-space-sm pr-space-md text-right font-body-sm text-[13px] font-bold tabular-nums text-error">{f.dias_vencida}</td>
                      <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(f.pendiente)}</td>
                      <td className="py-space-sm font-body-sm text-[13px] text-on-surface-variant">
                        {ultimo
                          ? `Nivel ${ultimo.nivel} · ${ultimo.estado === 'preparado' ? 'por enviar' : `enviado ${fecha(ultimo.marcado_enviado_en)}`}`
                          : 'Ninguno'}
                        {toca && (!ultimo || ultimo.nivel < toca) && ultimo?.estado !== 'preparado' && (
                          <span className="block font-semibold text-error">! Toca el nivel {toca}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Tarjeta>
        )}
      </section>

      {/* ------------------------------------------------ últimos cobros */}
      <section id="cobros" className="scroll-mt-space-lg">
        <TituloSeccion>Últimos cobros</TituloSeccion>
        {cobros.length === 0 ? (
          <Vacio>Todavía no hay cobros. Se registran en la ficha de cada factura o al conciliar el banco.</Vacio>
        ) : (
          <Tarjeta className="overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <caption className="sr-only">Últimos cobros</caption>
              <thead>
                <tr className="border-b border-surface-container-high text-left">
                  <th scope="col" className={claseTh}>Fecha</th>
                  <th scope="col" className={claseTh}>Factura</th>
                  <th scope="col" className={claseTh}>Cliente</th>
                  <th scope="col" className={claseTh}>Cómo</th>
                  <th scope="col" className={`${claseTh} text-right`}>Importe</th>
                </tr>
              </thead>
              <tbody>
                {cobros.map((c) => {
                  const f = facturas.get(c.factura_id);
                  return (
                    <tr key={c.id} className="border-b border-surface-container-high/40 last:border-0">
                      <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums">{fecha(c.fecha)}</td>
                      <td className="py-space-sm pr-space-md">
                        <Link href={`/facturacion/facturas/${c.factura_id}`} className="font-bold text-secondary hover:underline">{f?.codigo}</Link>
                      </td>
                      <td className="py-space-sm pr-space-md font-body-md text-[14px]">{f?.empresa_nombre}</td>
                      <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">
                        {ETIQUETAS_FORMA_PAGO[c.metodo]}{c.movimiento_banco_id ? ' · desde el banco' : ''}
                        <span className="block text-[11px]">Registrado el {fechaYHora(c.fecha_creacion)}</span>
                      </td>
                      <td className="whitespace-nowrap py-space-sm text-right font-title-md text-[14px] font-bold tabular-nums text-primary">{importe(c.importe)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Tarjeta>
        )}
      </section>
    </>
  );
}
