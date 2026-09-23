import Link from 'next/link';

import { guardarEmpresa } from '@/app/actions/crm';
import { CamposEmpresa } from '@/components/CamposEmpresa';
import { FormularioModal } from '@/components/FormularioModal';
import { CabeceraPagina, Chip, Tarjeta, Vacio } from '@/components/ui';
import { euros } from '@/lib/formato';
import { sesionActual } from '@/lib/sesion';
import type { Contacto, Empresa, Oportunidad } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function EmpresasPage() {
  const { supabase } = await sesionActual();

  const [empresasRes, contactosRes, oportunidadesRes] = await Promise.all([
    supabase.from('empresas').select('*').order('nombre'),
    supabase.from('contactos').select('id, empresa_id'),
    supabase.from('oportunidades').select('id, empresa_id, valor_estimado, estado'),
  ]);

  const empresas = (empresasRes.data ?? []) as Empresa[];
  const contactos = (contactosRes.data ?? []) as Pick<Contacto, 'id' | 'empresa_id'>[];
  const oportunidades = (oportunidadesRes.data ?? []) as Pick<
    Oportunidad, 'id' | 'empresa_id' | 'valor_estimado' | 'estado'
  >[];

  // Agregados en memoria: el volumen de un CRM de clase no justifica
  // una vista más en la base de datos.
  const contactosPorEmpresa = new Map<string, number>();
  for (const c of contactos) {
    if (c.empresa_id) contactosPorEmpresa.set(c.empresa_id, (contactosPorEmpresa.get(c.empresa_id) ?? 0) + 1);
  }

  const valorPorEmpresa = new Map<string, number>();
  for (const o of oportunidades) {
    if (o.empresa_id) {
      valorPorEmpresa.set(o.empresa_id, (valorPorEmpresa.get(o.empresa_id) ?? 0) + Number(o.valor_estimado ?? 0));
    }
  }

  return (
    <>
      <CabeceraPagina sobretitulo="Cuentas de cliente" titulo="Empresas">
        <FormularioModal
          titulo="Nueva empresa"
          etiquetaAbrir="Nueva empresa"
          etiquetaGuardar="Crear empresa"
          accion={guardarEmpresa}
        >
          <CamposEmpresa />
        </FormularioModal>
      </CabeceraPagina>

      <p className="mb-space-md font-body-sm text-[13px] text-on-surface-variant">
        {empresas.length} {empresas.length === 1 ? 'empresa' : 'empresas'}
      </p>

      <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-3">
        {empresas.map((empresa) => (
          <Link key={empresa.id} href={`/empresas/${empresa.id}`}>
            <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
              <div className="flex items-start justify-between gap-space-sm">
                <p className="font-title-md text-title-md font-bold text-on-surface">
                  {empresa.nombre}
                </p>
                {empresa.sector && <Chip>{empresa.sector}</Chip>}
              </div>

              <p className="mt-1 font-body-sm text-[12px] text-on-surface-variant">
                {[empresa.ciudad, empresa.pais].filter(Boolean).join(', ') || 'Sin ubicación'}
                {empresa.num_empleados ? ` · ${empresa.num_empleados} empleados` : ''}
              </p>

              <div className="mt-space-md flex items-end justify-between border-t border-surface-container-high/60 pt-space-sm">
                <span className="font-body-sm text-[12px] text-on-surface-variant">
                  {contactosPorEmpresa.get(empresa.id) ?? 0} contactos
                </span>
                <span className="font-title-md text-[14px] font-bold text-primary">
                  {euros(valorPorEmpresa.get(empresa.id) ?? 0)}
                </span>
              </div>
            </Tarjeta>
          </Link>
        ))}
      </div>

      {empresas.length === 0 && <Vacio>Todavía no hay empresas registradas.</Vacio>}
    </>
  );
}
