import Link from 'next/link';

import { subirNomina } from '@/app/actions/rrhh';
import { FormularioModal } from '@/components/FormularioModal';
import { CamposNomina } from '@/components/rrhh-ui';
import { CabeceraPagina, Chip, Metrica, Tarjeta, Vacio } from '@/components/ui';
import { euros, fechaHora, hoyMadrid } from '@/lib/formato';
import { enlacesFirmados, exigirAdminRrhh } from '@/lib/rrhh';
import { clienteSupabase } from '@/lib/sesion';
import { MESES, nombreCompleto, type Empleado, type Nomina } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

export default async function NominasPage() {
  const supabase = await clienteSupabase();
  // El permiso se comprueba a la vez que salen las consultas (RLS ya las limita a RRHH)
  const sesionP = exigirAdminRrhh();
  sesionP.catch(() => {}); // si hay que redirigir, se relanza al esperarla más abajo

  const [empleadosRes, nominasRes] = await Promise.all([
    supabase.from('empleados').select('*').order('nombre'),
    supabase.from('nominas').select('*').order('anio', { ascending: false }).order('mes', { ascending: false }).limit(600),
  ]);
  await sesionP;

  const empleados = (empleadosRes.data ?? []) as Empleado[];
  const nominas = (nominasRes.data ?? []) as Nomina[];
  const porId = new Map(empleados.map((e) => [e.id, e]));
  const enlaces = await enlacesFirmados(supabase, nominas.flatMap((n) => [n.pdf_path, n.pdf_firmado_path]));

  const hoy = hoyMadrid();
  const esteMes = nominas.filter((n) => n.anio === Number(hoy.slice(0, 4)) && n.mes === Number(hoy.slice(5, 7)));
  const sinFirmar = nominas.filter((n) => !n.firmada_en);

  // Agrupadas por mes, del más reciente al más antiguo.
  const grupos = new Map<string, Nomina[]>();
  for (const n of nominas) {
    const clave = `${MESES[n.mes - 1]} ${n.anio}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), n]);
  }

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Nóminas">
        <FormularioModal titulo="Subir nómina" etiquetaAbrir="Subir nómina" etiquetaGuardar="Guardar nómina" accion={subirNomina}>
          <CamposNomina empleados={empleados.filter((e) => e.estado === 'activo')} />
        </FormularioModal>
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={String(esteMes.length)} etiqueta="Subidas este mes" />
        <Metrica valor={String(sinFirmar.length)} etiqueta="Sin firmar" acento={sinFirmar.length ? 'text-[#c25a00]' : 'text-brand-emerald'} />
        <Metrica valor={String(nominas.length - sinFirmar.length)} etiqueta="Firmadas" acento="text-brand-emerald" />
      </section>

      {grupos.size === 0 && <Vacio>Todavía no se ha subido ninguna nómina.</Vacio>}

      <div className="space-y-space-lg">
        {[...grupos.entries()].map(([periodo, lista]) => (
          <section key={periodo}>
            <h2 className="mb-space-sm font-headline-sm text-[18px] font-bold text-primary">{periodo}</h2>
            <Tarjeta className="!p-0">
              <ul className="divide-y divide-surface-container-high/60">
                {lista.map((n) => {
                  const e = porId.get(n.empleado_id);
                  const pdf = enlaces.get(n.pdf_path);
                  const firmado = n.pdf_firmado_path ? enlaces.get(n.pdf_firmado_path) : null;
                  return (
                    <li key={n.id} className="flex flex-wrap items-center justify-between gap-space-sm px-space-md py-3">
                      <div className="min-w-0">
                        {e ? (
                          <Link href={`/rrhh/empleados/${e.id}`} className="font-title-md text-[14px] font-bold text-on-surface hover:underline">{nombreCompleto(e)}</Link>
                        ) : (
                          <span className="font-title-md text-[14px] font-bold text-on-surface">Empleado</span>
                        )}
                        <p className="font-body-sm text-[12px] text-on-surface-variant">
                          {n.importe_neto !== null ? `${euros(n.importe_neto)} netos · ` : ''}
                          {n.firmada_en ? `Firmada el ${fechaHora(n.firmada_en)}` : `Subida el ${fechaHora(n.fecha_subida)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-space-sm">
                        <Chip tono={n.firmada_en ? 'bg-brand-emerald-tint text-on-secondary-fixed-variant' : 'bg-surface-container-highest text-on-surface-variant'}>
                          {n.firmada_en ? 'Firmada' : 'Sin firmar'}
                        </Chip>
                        {pdf && <a href={pdf} target="_blank" rel="noopener" className="font-label-md text-[13px] font-bold text-secondary hover:underline">PDF</a>}
                        {firmado && <a href={firmado} target="_blank" rel="noopener" className="font-label-md text-[13px] font-bold text-secondary hover:underline">Firmado</a>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          </section>
        ))}
      </div>
    </>
  );
}
