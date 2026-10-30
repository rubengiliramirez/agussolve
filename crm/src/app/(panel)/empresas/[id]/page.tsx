import { Copiloto } from '@/components/asistente/Copiloto';
import { configuracionAgente } from '@/lib/agente/bucle';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { guardarEmpresa } from '@/app/actions/crm';
import { CamposEmpresa } from '@/components/CamposEmpresa';
import { FormularioModal } from '@/components/FormularioModal';
import { CabeceraPagina, Chip, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { euros, fechaHora, iniciales } from '@/lib/formato';
import { clienteSupabase } from '@/lib/sesion';
import {
  ETIQUETAS_ESTADO, ETIQUETAS_INTERACCION, FASES_ABIERTAS,
  type Contacto, type Empresa, type InteraccionConAutor, type Oportunidad,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FichaEmpresaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await clienteSupabase();

  // Todo depende solo del id: la empresa y lo relacionado se piden a la vez
  const [{ data }, contactosRes, oportunidadesRes, interaccionesRes] = await Promise.all([
    supabase.from('empresas').select('*').eq('id', id).single(),
    supabase.from('contactos').select('*').eq('empresa_id', id).order('es_principal', { ascending: false }),
    supabase.from('oportunidades').select('*').eq('empresa_id', id).order('fecha_creacion', { ascending: false }),
    supabase
      .from('interacciones')
      .select('*, perfiles:creado_por(id,nombre_completo)')
      .eq('empresa_id', id)
      .order('fecha', { ascending: false })
      .limit(10),
  ]);
  if (!data) notFound();
  const empresa = data as Empresa;

  const contactos = (contactosRes.data ?? []) as Contacto[];
  const oportunidades = (oportunidadesRes.data ?? []) as Oportunidad[];
  const interacciones = (interaccionesRes.data ?? []) as unknown as InteraccionConAutor[];

  const abiertas = oportunidades.filter((o) => FASES_ABIERTAS.includes(o.estado));
  const ganado = oportunidades
    .filter((o) => o.estado === 'cerrado_ganado')
    .reduce((s, o) => s + Number(o.valor_estimado ?? 0), 0);
  const enJuego = abiertas.reduce((s, o) => s + Number(o.valor_estimado ?? 0), 0);

  return (
    <>
      <CabeceraPagina sobretitulo="Ficha de empresa" titulo={empresa.nombre}>
        <FormularioModal titulo="Editar empresa" etiquetaAbrir="Editar" accion={guardarEmpresa}>
          <CamposEmpresa empresa={empresa} />
        </FormularioModal>
      </CabeceraPagina>

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={String(contactos.length)} etiqueta="Contactos" />
        <Metrica valor={euros(enJuego)} etiqueta="En el embudo" acento="text-brand-teal" nota={`${abiertas.length} abiertas`} />
        <Metrica valor={euros(ganado)} etiqueta="Facturado" acento="text-brand-emerald" />
      </section>

      <div className="grid grid-cols-1 gap-space-lg lg:grid-cols-3">
        <Tarjeta>
          <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
            Datos de la cuenta
          </p>
          <dl className="mt-space-md space-y-space-sm">
            <Dato etiqueta="Sector">{empresa.sector ?? '—'}</Dato>
            <Dato etiqueta="CIF">{empresa.cif ?? '—'}</Dato>
            <Dato etiqueta="Teléfono">{empresa.telefono ?? '—'}</Dato>
            <Dato etiqueta="Web">
              {empresa.sitio_web ? (
                <a href={empresa.sitio_web} target="_blank" rel="noopener noreferrer" className="text-secondary hover:underline">
                  {empresa.sitio_web.replace(/^https?:\/\//, '')}
                </a>
              ) : '—'}
            </Dato>
            <Dato etiqueta="Ubicación">
              {[empresa.ciudad, empresa.pais].filter(Boolean).join(', ') || '—'}
            </Dato>
            <Dato etiqueta="Empleados">{empresa.num_empleados ?? '—'}</Dato>
          </dl>

          {empresa.notas && (
            <p className="mt-space-md whitespace-pre-wrap border-t border-surface-container-high/60 pt-space-md font-body-sm text-[13px] text-on-surface-variant">
              {empresa.notas}
            </p>
          )}
        </Tarjeta>

        <div className="lg:col-span-2">
          <TituloSeccion>Contactos</TituloSeccion>
          <div className="mb-space-xl grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            {contactos.map((c) => (
              <Link key={c.id} href={`/contactos/${c.id}`}>
                <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
                  <div className="flex items-center gap-space-sm">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-[11px] font-bold text-surface">
                      {iniciales(`${c.nombre} ${c.apellidos ?? ''}`)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-title-md text-[14px] font-bold text-on-surface">
                        {c.nombre} {c.apellidos ?? ''}
                      </p>
                      <p className="truncate font-body-sm text-[11px] text-on-surface-variant">
                        {c.cargo ?? c.email}
                      </p>
                    </div>
                    {c.es_principal && <Chip tono="bg-brand-emerald-tint text-brand-emerald">Principal</Chip>}
                  </div>
                </Tarjeta>
              </Link>
            ))}
            {contactos.length === 0 && <Vacio>Sin contactos asociados.</Vacio>}
          </div>

          <TituloSeccion>Oportunidades</TituloSeccion>
          <div className="mb-space-xl grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            {oportunidades.map((o) => (
              <Link key={o.id} href={`/oportunidades/${o.id}`}>
                <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
                  <div className="flex items-start justify-between gap-space-sm">
                    <p className="font-title-md text-[14px] font-bold text-on-surface">
                      {o.titulo ?? 'Sin título'}
                    </p>
                    <Chip>{ETIQUETAS_ESTADO[o.estado]}</Chip>
                  </div>
                  <p className="mt-space-sm font-title-md text-title-md font-bold text-primary">
                    {euros(o.valor_estimado)}
                  </p>
                </Tarjeta>
              </Link>
            ))}
            {oportunidades.length === 0 && <Vacio>Sin oportunidades.</Vacio>}
          </div>

          <TituloSeccion>Actividad reciente</TituloSeccion>
          <ol className="space-y-space-sm">
            {interacciones.map((i) => (
              <li key={i.id}>
                <Tarjeta>
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="min-w-0">
                      <p className="font-title-md text-[14px] font-bold text-on-surface">{i.asunto}</p>
                      <p className="mt-1 font-body-sm text-[11px] text-on-surface-variant/70">
                        {fechaHora(i.fecha)}
                        {i.perfiles ? ` · ${i.perfiles.nombre_completo}` : ''}
                      </p>
                    </div>
                    <Chip tono="bg-secondary/10 text-secondary">{ETIQUETAS_INTERACCION[i.tipo]}</Chip>
                  </div>
                </Tarjeta>
              </li>
            ))}
            {interacciones.length === 0 && <Vacio>Sin actividad registrada.</Vacio>}
          </ol>
        </div>
      </div>
      {configuracionAgente().configurado && (
        <Copiloto tipo="empresa" id={empresa.id} titulo={empresa.nombre}
          sugerencias={['¿Qué nos debe este cliente?', 'Resume sus oportunidades abiertas y presupuestos', '¿Quién es el contacto principal?']} />
      )}
    </>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-space-sm">
      <dt className="font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">
        {etiqueta}
      </dt>
      <dd className="min-w-0 truncate text-right font-body-sm text-[13px] text-on-surface">{children}</dd>
    </div>
  );
}
