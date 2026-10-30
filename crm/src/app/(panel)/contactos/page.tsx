import Link from 'next/link';

import { guardarContacto } from '@/app/actions/crm';
import { CamposContacto } from '@/components/CamposContacto';
import { FormularioModal } from '@/components/FormularioModal';
import {
  CabeceraPagina, Chip, claseInput, Paginacion, paginaDe, POR_PAGINA, Tarjeta, Vacio,
} from '@/components/ui';
import { fechaCorta, iniciales } from '@/lib/formato';
import { clienteSupabase, comprobar } from '@/lib/sesion';
import type { ContactoConEmpresa, Empresa } from '@/types/database';

export const dynamic = 'force-dynamic';

/**
 * El texto de búsqueda va dentro de un filtro `or` de PostgREST, donde la
 * coma, los paréntesis y las comillas tienen significado. Sin limpiar, buscar
 * "Pérez, Ana" rompía la consulta. Se quitan esos caracteres y los comodines.
 */
function limpiarBusqueda(texto: string): string {
  return texto.replace(/[,()"'\\%_*:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export default async function ContactosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string }>;
}) {
  const supabase = await clienteSupabase();
  const parametros = await searchParams;
  const busqueda = limpiarBusqueda(parametros.q ?? '');
  const pagina = paginaDe(parametros.pagina);
  const desde = (pagina - 1) * POR_PAGINA;

  let consulta = supabase
    .from('contactos')
    .select('*, empresas:empresa_id(id,nombre,sector)', { count: 'exact' })
    .order('fecha_creacion', { ascending: false })
    .range(desde, desde + POR_PAGINA - 1);

  if (busqueda) {
    // `or` de PostgREST: busca en nombre, email y apellidos a la vez.
    const patron = `%${busqueda}%`;
    consulta = consulta.or(
      `nombre.ilike.${patron},email.ilike.${patron},apellidos.ilike.${patron}`,
    );
  }

  const [contactosRes, empresasRes] = await Promise.all([
    consulta,
    supabase.from('empresas').select('id, nombre').order('nombre'),
  ]);

  const contactos = comprobar(contactosRes, 'los contactos') as ContactoConEmpresa[];
  const total = contactosRes.count ?? contactos.length;
  const empresas = (empresasRes.data ?? []) as Empresa[];

  return (
    <>
      <CabeceraPagina sobretitulo="Base de datos de personas" titulo="Contactos">
        <FormularioModal
          titulo="Nuevo contacto"
          etiquetaAbrir="Nuevo contacto"
          etiquetaGuardar="Crear contacto"
          accion={guardarContacto}
        >
          <CamposContacto empresas={empresas} />
        </FormularioModal>
      </CabeceraPagina>

      <form className="mb-space-lg flex gap-space-sm" action="/contactos">
        <input
          name="q"
          type="search"
          maxLength={60}
          aria-label="Buscar contactos"
          defaultValue={busqueda}
          placeholder="Buscar por nombre, apellidos o email…"
          className={`${claseInput} max-w-md`}
        />
        <button type="submit" className="rounded-lg bg-surface-container-highest px-4 py-2 font-label-md text-[14px] font-bold text-primary">
          Buscar
        </button>
        {busqueda && (
          <Link href="/contactos" className="self-center font-label-md text-[13px] text-secondary hover:underline">
            Limpiar
          </Link>
        )}
      </form>

      <p className="mb-space-md font-body-sm text-[13px] text-on-surface-variant">
        {total} {total === 1 ? 'contacto' : 'contactos'}
        {busqueda ? ` que coinciden con "${busqueda}"` : ''}
      </p>

      <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-3">
        {contactos.map((contacto) => (
          <Link key={contacto.id} href={`/contactos/${contacto.id}`}>
            <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
              <div className="flex items-start gap-space-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-xs font-bold text-surface">
                  {iniciales(`${contacto.nombre} ${contacto.apellidos ?? ''}`)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-title-md text-title-md font-bold text-on-surface">
                    {contacto.nombre} {contacto.apellidos ?? ''}
                  </p>
                  <p className="truncate font-body-sm text-[12px] text-on-surface-variant">
                    {contacto.cargo ? `${contacto.cargo} · ` : ''}
                    {contacto.empresas?.nombre ?? 'Sin empresa'}
                  </p>
                </div>
                {contacto.es_principal && <Chip tono="bg-brand-emerald-tint text-brand-emerald">Principal</Chip>}
              </div>

              <div className="mt-space-md space-y-0.5 border-t border-surface-container-high/60 pt-space-sm">
                <p className="truncate font-body-sm text-[12px] text-secondary">{contacto.email}</p>
                {contacto.telefono && (
                  <p className="font-body-sm text-[12px] text-on-surface-variant">{contacto.telefono}</p>
                )}
                <p className="font-body-sm text-[11px] text-on-surface-variant/70">
                  Alta: {fechaCorta(contacto.fecha_creacion)} · {contacto.origen}
                </p>
              </div>
            </Tarjeta>
          </Link>
        ))}
      </div>

      {contactos.length === 0 && (
        <Vacio>
          {busqueda ? `Ningún contacto coincide con "${busqueda}".` : 'Todavía no hay contactos.'}
        </Vacio>
      )}

      <Paginacion ruta="/contactos" pagina={pagina} total={total} extra={{ q: busqueda || undefined }} />
    </>
  );
}
