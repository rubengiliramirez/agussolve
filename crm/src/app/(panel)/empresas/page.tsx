import Link from 'next/link';

import { guardarEmpresa } from '@/app/actions/crm';
import { CamposEmpresa } from '@/components/CamposEmpresa';
import { FormularioModal } from '@/components/FormularioModal';
import {
  CabeceraPagina, Chip, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio,
} from '@/components/ui';
import { euros } from '@/lib/formato';
import { clienteSupabase, comprobar } from '@/lib/sesion';
import type { Contacto, Empresa, Oportunidad } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function EmpresasPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const supabase = await clienteSupabase();
  const pagina = paginaDe((await searchParams).pagina);
  const desde = (pagina - 1) * POR_PAGINA;

  const empresasRes = await supabase
    .from('empresas')
    .select('*', { count: 'exact' })
    .order('nombre')
    .range(desde, desde + POR_PAGINA - 1);

  const empresas = comprobar(empresasRes, 'las empresas') as Empresa[];
  const total = empresasRes.count ?? empresas.length;
  const ids = empresas.map((e) => e.id);

  // Solo los contactos y oportunidades de las empresas de esta página.
  const [contactosRes, oportunidadesRes] = ids.length
    ? await Promise.all([
        supabase.from('contactos').select('id, empresa_id').in('empresa_id', ids),
        supabase.from('oportunidades').select('id, empresa_id, valor_estimado, estado').in('empresa_id', ids),
      ])
    : [{ data: [] }, { data: [] }];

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
        {total} {total === 1 ? 'empresa' : 'empresas'}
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

      <Paginacion ruta="/empresas" pagina={pagina} total={total} />
    </>
  );
}
