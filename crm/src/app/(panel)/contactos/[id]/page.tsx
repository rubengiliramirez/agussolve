import Link from 'next/link';
import { notFound } from 'next/navigation';

import { guardarContacto, registrarInteraccion } from '@/app/actions/crm';
import { CamposContacto } from '@/components/CamposContacto';
import { CamposInteraccion } from '@/components/CamposInteraccion';
import { FormularioModal } from '@/components/FormularioModal';
import { CabeceraPagina, Chip, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { enlaceWhatsApp, euros, fechaHora, iniciales } from '@/lib/formato';
import { clienteSupabase } from '@/lib/sesion';
import {
  ETIQUETAS_ESTADO, ETIQUETAS_INTERACCION,
  type Contacto, type Empresa, type InteraccionConAutor, type Oportunidad,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function FichaContactoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await clienteSupabase();

  // El contacto y lo que depende solo de su id, a la vez
  const [{ data: contacto }, empresasRes, interaccionesRes, oportunidadesRes] = await Promise.all([
    supabase
      .from('contactos')
      .select('*')
      .eq('id', id)
      .single(),
    supabase.from('empresas').select('*').order('nombre'),
    supabase
      .from('interacciones')
      .select('*, perfiles:creado_por(id,nombre_completo)')
      .eq('contacto_id', id)
      .order('fecha', { ascending: false }),
    supabase.from('oportunidades').select('*').eq('contacto_id', id),
  ]);

  if (!contacto) notFound();
  const c = contacto as Contacto;

  const empresas = (empresasRes.data ?? []) as Empresa[];
  // Su empresa ya viene en la lista completa; solo si no estuviera (más de 1.000) se pide aparte
  const empresa = !c.empresa_id ? null
    : empresas.find((e) => e.id === c.empresa_id)
      ?? ((await supabase.from('empresas').select('*').eq('id', c.empresa_id).single()).data as Empresa | null);
  const interacciones = (interaccionesRes.data ?? []) as unknown as InteraccionConAutor[];
  const oportunidades = (oportunidadesRes.data ?? []) as Oportunidad[];

  const nombreCompleto = `${c.nombre} ${c.apellidos ?? ''}`.trim();
  const whatsapp = enlaceWhatsApp(
    c.movil ?? c.telefono,
    `Hola ${c.nombre}, te escribo desde AgusSolve.`,
  );

  return (
    <>
      <CabeceraPagina sobretitulo="Ficha de contacto" titulo={nombreCompleto}>
        <div className="flex gap-space-sm">
          <FormularioModal
            titulo="Registrar interacción"
            etiquetaAbrir="Registrar interacción"
            accion={registrarInteraccion}
            variante="secundario"
          >
            <input type="hidden" name="contacto_id" value={c.id} />
            <input type="hidden" name="empresa_id" value={c.empresa_id ?? ''} />
            <CamposInteraccion />
          </FormularioModal>

          <FormularioModal
            titulo="Editar contacto"
            etiquetaAbrir="Editar"
            accion={guardarContacto}
          >
            <CamposContacto empresas={empresas} contacto={c} />
          </FormularioModal>
        </div>
      </CabeceraPagina>

      <div className="grid grid-cols-1 gap-space-lg lg:grid-cols-3">
        {/* -------------------------------------------------- Datos */}
        <div className="space-y-space-md">
          <Tarjeta>
            <div className="flex items-center gap-space-sm">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-sm font-bold text-surface">
                {iniciales(nombreCompleto)}
              </span>
              <div className="min-w-0">
                <p className="font-title-md text-title-md font-bold text-on-surface">{nombreCompleto}</p>
                <p className="truncate font-body-sm text-[12px] text-on-surface-variant">
                  {c.cargo ?? 'Sin cargo'}
                </p>
              </div>
            </div>

            <dl className="mt-space-md space-y-space-sm border-t border-surface-container-high/60 pt-space-md">
              <Dato etiqueta="Email">
                <a href={`mailto:${c.email}`} className="text-secondary hover:underline">{c.email}</a>
              </Dato>
              {c.telefono && (
                <Dato etiqueta="Teléfono">
                  <a href={`tel:${c.telefono}`} className="hover:underline">{c.telefono}</a>
                </Dato>
              )}
              {c.movil && (
                <Dato etiqueta="Móvil">
                  <a href={`tel:${c.movil}`} className="hover:underline">{c.movil}</a>
                </Dato>
              )}
              <Dato etiqueta="Empresa">
                {empresa ? (
                  <Link href={`/empresas/${empresa.id}`} className="text-secondary hover:underline">
                    {empresa.nombre}
                  </Link>
                ) : 'Sin asignar'}
              </Dato>
              <Dato etiqueta="Origen">{c.origen ?? '—'}</Dato>
            </dl>

            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-space-md inline-flex w-full items-center justify-center rounded-lg bg-brand-emerald px-4 py-2.5 font-label-md text-[14px] font-bold text-white transition-opacity hover:opacity-90"
              >
                Escribir por WhatsApp
              </a>
            )}
          </Tarjeta>

          {c.notas && (
            <Tarjeta>
              <p className="font-label-sm text-label-sm uppercase tracking-[0.08em] text-on-surface-variant">
                Notas
              </p>
              <p className="mt-space-sm whitespace-pre-wrap font-body-md text-[14px] text-on-surface">
                {c.notas}
              </p>
            </Tarjeta>
          )}
        </div>

        {/* ------------------------------------- Oportunidades e historial */}
        <div className="lg:col-span-2">
          <TituloSeccion>Oportunidades</TituloSeccion>
          <div className="mb-space-xl grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            {oportunidades.map((o) => (
              <Link key={o.id} href={`/oportunidades/${o.id}`}>
                <Tarjeta className="h-full transition-shadow hover:shadow-tier-2">
                  <div className="flex items-start justify-between gap-space-sm">
                    <p className="font-title-md text-[14px] font-bold text-on-surface">
                      {o.titulo ?? o.empresa}
                    </p>
                    <Chip>{ETIQUETAS_ESTADO[o.estado]}</Chip>
                  </div>
                  <p className="mt-space-sm font-title-md text-title-md font-bold text-primary">
                    {euros(o.valor_estimado)}
                  </p>
                </Tarjeta>
              </Link>
            ))}
            {oportunidades.length === 0 && <Vacio>Sin oportunidades asociadas.</Vacio>}
          </div>

          <TituloSeccion>Historial de interacciones</TituloSeccion>
          <ol className="space-y-space-sm">
            {interacciones.map((i) => (
              <li key={i.id}>
                <Tarjeta>
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="min-w-0">
                      <p className="font-title-md text-[14px] font-bold text-on-surface">{i.asunto}</p>
                      {i.descripcion && (
                        <p className="mt-1 whitespace-pre-wrap font-body-sm text-[13px] text-on-surface-variant">
                          {i.descripcion}
                        </p>
                      )}
                      <p className="mt-space-sm font-body-sm text-[11px] text-on-surface-variant/70">
                        {fechaHora(i.fecha)}
                        {i.duracion_minutos ? ` · ${i.duracion_minutos} min` : ''}
                        {i.perfiles ? ` · ${i.perfiles.nombre_completo}` : ''}
                      </p>
                    </div>
                    <Chip tono="bg-secondary/10 text-secondary">{ETIQUETAS_INTERACCION[i.tipo]}</Chip>
                  </div>
                </Tarjeta>
              </li>
            ))}
            {interacciones.length === 0 && <Vacio>Aún no se ha registrado ninguna interacción.</Vacio>}
          </ol>
        </div>
      </div>
    </>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-space-sm">
      <dt className="font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">
        {etiqueta}
      </dt>
      <dd className="min-w-0 truncate text-right font-body-sm text-[13px] text-on-surface">
        {children}
      </dd>
    </div>
  );
}
