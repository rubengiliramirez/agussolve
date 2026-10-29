import Link from 'next/link';

import { facturarSuscripciones, guardarSuscripcion } from '@/app/actions/finanzas';
import { CamposSuscripcion, type ProductoSuscripcion } from '@/components/facturacion/CamposSuscripcion';
import { Filtros, Indicador } from '@/components/facturacion/Indicador';
import { FormularioModal } from '@/components/FormularioModal';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { CabeceraPagina, ChipEstado, claseTh, Tarjeta, Vacio } from '@/components/ui';
import { cuotaMensual, ESTADO_SUSCRIPCION } from '@/lib/finanzas';
import { fecha, hoyMadrid, importe } from '@/lib/formato';
import { comprobar, sesionActual, tieneRol } from '@/lib/sesion';
import type { Suscripcion } from '@/types/facturacion';
import { ETIQUETAS_PERIODICIDAD, type TipoImpuesto } from '@/types/ventas';

export const dynamic = 'force-dynamic';

const FILTROS = [
  { valor: '', titulo: 'Activas' },
  { valor: 'pausada', titulo: 'En pausa' },
  { valor: 'cancelada', titulo: 'Canceladas' },
  { valor: 'todas', titulo: 'Todas' },
] as const;
type Filtro = (typeof FILTROS)[number]['valor'];

/**
 * Suscripciones: servicios que se facturan cada mes, trimestre o año. El CRM
 * no emite solo: «Facturar periodos pendientes» crea BORRADORES (DV7) que
 * alguien revisa y emite.
 */
export default async function SuscripcionesPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { supabase, perfil } = await sesionActual();
  const puedeEditar = tieneRol(perfil, 'admin', 'administracion');
  const p = await searchParams;
  const filtro: Filtro = FILTROS.some((f) => f.valor === p.estado) ? (p.estado as Filtro) : '';
  const hoy = hoyMadrid();

  const [todasRes, empresasRes, productosRes, impuestosRes] = await Promise.all([
    supabase.from('suscripciones').select('*').order('proxima_facturacion'),
    supabase.from('empresas').select('id, nombre, cif').order('nombre'),
    puedeEditar ? supabase.from('servicios').select('id, nombre, codigo, precio_base, tipo_impuesto_id, periodicidad').eq('activo', true).order('nombre') : Promise.resolve({ data: [] }),
    puedeEditar ? supabase.from('tipos_impuesto').select('*').eq('activo', true).order('porcentaje', { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  const todas = comprobar(todasRes, 'las suscripciones') as Suscripcion[];
  const empresas = (empresasRes.data ?? []) as Array<{ id: string; nombre: string; cif: string | null }>;
  const nombreEmpresa = new Map(empresas.map((e) => [e.id, e.nombre]));

  const activas = todas.filter((s) => s.estado === 'activa');
  const porFacturar = activas.filter((s) => s.proxima_facturacion <= hoy && (!s.fecha_fin || s.proxima_facturacion <= s.fecha_fin));
  const proximas30 = activas.filter((s) => s.proxima_facturacion > hoy && s.proxima_facturacion <= sumarDias(hoy, 30));
  const mensual = activas.reduce((t, s) => t + cuotaMensual(s), 0);
  const lista = filtro === 'todas' ? todas : todas.filter((s) => s.estado === (filtro || 'activa'));
  const enlace = (estado: string) => (estado ? `/facturacion/suscripciones?estado=${estado}` : '/facturacion/suscripciones');

  const nueva = puedeEditar ? (
    <FormularioModal titulo="Nueva suscripción" etiquetaAbrir="Nueva suscripción" etiquetaGuardar="Crear suscripción" accion={guardarSuscripcion} variante="secundario">
      <CamposSuscripcion empresas={empresas} productos={(productosRes.data ?? []) as ProductoSuscripcion[]} impuestos={(impuestosRes.data ?? []) as TipoImpuesto[]} hoy={hoy} />
    </FormularioModal>
  ) : null;

  return (
    <>
      <CabeceraPagina sobretitulo="Facturación" titulo="Suscripciones">
        <div className="flex flex-wrap items-start gap-space-sm">
          {nueva}
          {puedeEditar && (
            <BotonAccion
              variante="principal"
              texto={`Facturar periodos pendientes${porFacturar.length ? ` (${porFacturar.length})` : ''}`}
              textoPendiente="Creando borradores…"
              accion={facturarSuscripciones}
              confirmar={porFacturar.length
                ? `Se creará un borrador de factura por cada periodo que ya toca, con los consumos del periodo. No se emite nada: los revisas y los emites desde Facturas. ¿Seguimos?`
                : undefined}
              textoConfirmar="Crear borradores"
            />
          )}
        </div>
      </CabeceraPagina>

      <section aria-label="Resumen" className="mb-space-lg grid grid-cols-2 gap-space-md lg:grid-cols-4">
        <Indicador href={enlace('')} valor={String(activas.length)} titulo="Suscripciones activas" nota={`${todas.length - activas.length} en pausa o canceladas`} />
        <Indicador href={enlace('')} valor={importe(mensual)} titulo="Ingreso recurrente al mes" nota="Sin IVA; trimestrales y anuales, prorrateadas" />
        <Indicador href={enlace('')} valor={String(porFacturar.length)} titulo="Periodos por facturar hoy" nota="Pulsa «Facturar periodos pendientes»" aviso={porFacturar.length > 0} />
        <Indicador href={enlace('')} valor={String(proximas30.length)} titulo="Se facturan en 30 días" nota="Próximas facturas" />
      </section>

      <Filtros etiqueta="Filtrar suscripciones" opciones={FILTROS} actual={filtro} enlace={enlace} />

      {lista.length === 0 ? (
        todas.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-outline-variant/50 p-space-xl text-center">
            <p className="font-title-md text-title-md font-bold text-primary">Todavía no hay suscripciones</p>
            <p className="mx-auto mt-1 max-w-md font-body-sm text-[13px] text-on-surface-variant">
              Úsalas para lo que se cobra cada periodo: mantenimiento, alojamiento, soporte… El CRM prepara la factura de cada periodo.
            </p>
            {nueva && <div className="mt-space-md flex justify-center">{nueva}</div>}
          </div>
        ) : (
          <Vacio>No hay suscripciones con este filtro.</Vacio>
        )
      ) : (
        <Tarjeta className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <caption className="sr-only">Suscripciones</caption>
            <thead>
              <tr className="border-b border-surface-container-high text-left">
                <th scope="col" className={claseTh}>Cliente</th>
                <th scope="col" className={claseTh}>Qué se factura</th>
                <th scope="col" className={claseTh}>Cada</th>
                <th scope="col" className={`${claseTh} text-right`}>Importe</th>
                <th scope="col" className={claseTh}>Próxima factura</th>
                <th scope="col" className={claseTh}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((s) => {
                const toca = s.estado === 'activa' && s.proxima_facturacion <= hoy;
                return (
                  <tr key={s.id} className="border-b border-surface-container-high/40 last:border-0 hover:bg-surface-container-low">
                    <td className="py-space-sm pr-space-md">
                      <Link href={`/facturacion/suscripciones/${s.id}`} className="font-title-md text-[14px] font-bold text-secondary hover:underline">
                        {nombreEmpresa.get(s.empresa_id) ?? 'Cliente'}
                      </Link>
                    </td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface">{s.descripcion}</td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] text-on-surface-variant">{ETIQUETAS_PERIODICIDAD[s.periodicidad]}</td>
                    <td className="whitespace-nowrap py-space-sm pr-space-md text-right font-title-md text-[14px] font-bold tabular-nums text-primary">
                      {importe(Number(s.precio) * Number(s.cantidad))}
                      <span className="block font-body-sm text-[11px] font-normal text-on-surface-variant">sin IVA</span>
                    </td>
                    <td className="py-space-sm pr-space-md font-body-sm text-[13px] tabular-nums">
                      {s.estado === 'cancelada' ? '—' : fecha(s.proxima_facturacion)}
                      {toca && <span className="block font-semibold text-error">! Toca facturar</span>}
                    </td>
                    <td className="py-space-sm"><ChipEstado estado={ESTADO_SUSCRIPCION[s.estado]} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Tarjeta>
      )}
    </>
  );
}

function sumarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
