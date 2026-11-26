import Link from 'next/link';

import { borrarMensaje, marcarNoLeido } from '@/app/actions/web';
import { BotonAccion } from '@/components/ventas/acciones-cliente';
import { claseBotonSec, Tarjeta, Vacio } from '@/components/ui';
import { MarcarLeido } from '@/components/web/MarcarLeido';
import { fechaHora } from '@/lib/formato';

export interface FilaMensaje {
  id: string;
  sitio_id: string;
  nombre: string;
  email: string;
  telefono: string | null;
  mensaje: string;
  leido: boolean;
  fecha: string;
  sitio: { nombre: string; direccion: string } | null;
}

/**
 * Bandeja de mensajes del formulario de contacto (pantalla 5, DW7).
 * La usan /web/mensajes (todas las webs) y la pestaña Mensajes de la ficha.
 * Abrir un mensaje sin leer lo marca como leído.
 */
export function ListaMensajes({
  mensajes, abierto, enlace, esAdmin, conWeb, vacio,
}: {
  mensajes: FilaMensaje[];
  abierto: FilaMensaje | null;
  /** Enlace para abrir un mensaje (o cerrarlo con null) conservando los filtros. */
  enlace: (id: string | null) => string;
  esAdmin: boolean;
  /** Enseñar de qué web es cada mensaje (en la bandeja general). */
  conWeb: boolean;
  vacio: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div>
        {mensajes.length === 0 ? <Vacio>{vacio}</Vacio> : (
          <ul className="space-y-space-sm">
            {mensajes.map((m) => {
              const activo = m.id === abierto?.id;
              return (
                <li key={m.id}>
                  <Link href={enlace(m.id)} aria-current={activo ? 'true' : undefined}
                    className={[
                      'block rounded-xl p-space-md ring-1 transition-colors',
                      activo ? 'bg-surface-container-highest ring-secondary' : 'bg-surface-container-lowest ring-surface-container-high hover:bg-surface-container-low',
                    ].join(' ')}>
                    <span className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className={`font-title-md text-[14px] text-primary ${m.leido ? 'font-semibold' : 'font-bold'}`}>
                        {!m.leido && <span aria-hidden className="mr-1 text-error">●</span>}
                        {m.nombre}
                        {!m.leido && <span className="sr-only"> (sin leer)</span>}
                      </span>
                      <span className="font-body-sm text-[12px] tabular-nums text-on-surface-variant">{fechaHora(m.fecha)}</span>
                    </span>
                    {conWeb && m.sitio && <span className="block font-body-sm text-[12px] text-on-surface-variant">{m.sitio.nombre}</span>}
                    <span className="mt-1 block truncate font-body-sm text-[13px] text-on-surface">{m.mensaje}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {abierto && (
        <Tarjeta className="space-y-space-md p-space-lg xl:sticky xl:top-space-md xl:self-start">
          {!abierto.leido && <MarcarLeido id={abierto.id} />}
          <div className="flex flex-wrap items-start justify-between gap-space-sm">
            <div>
              <h2 className="font-headline-sm text-[20px] font-bold text-primary">{abierto.nombre}</h2>
              <p className="font-body-sm text-[13px] text-on-surface-variant">
                {fechaHora(abierto.fecha)}
                {abierto.sitio && <> · desde <a href={`/w/${abierto.sitio.direccion}`} target="_blank" rel="noopener" className="font-semibold text-secondary underline">{abierto.sitio.nombre} ↗</a></>}
              </p>
            </div>
            <Link href={enlace(null)} className={claseBotonSec}>Cerrar</Link>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-space-md gap-y-1 font-body-md text-[14px]">
            <dt className="font-bold text-on-surface-variant">Correo</dt>
            <dd><a href={`mailto:${abierto.email}`} className="text-secondary underline">{abierto.email}</a></dd>
            {abierto.telefono && (<>
              <dt className="font-bold text-on-surface-variant">Teléfono</dt>
              <dd><a href={`tel:${abierto.telefono.replace(/[^0-9+]/g, '')}`} className="text-secondary underline">{abierto.telefono}</a></dd>
            </>)}
          </dl>
          <p className="whitespace-pre-wrap rounded-lg bg-surface-container-low p-space-md font-body-md text-[15px] text-on-surface">{abierto.mensaje}</p>
          <p className="font-body-sm text-[12px] text-on-surface-variant">
            Es un cliente de {abierto.sitio?.nombre ?? 'la web'}, no de AgusSolve: no entra en Oportunidades. Reenvíaselo a la empresa o respóndele en su nombre.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={`mailto:${abierto.email}?subject=${encodeURIComponent(`Tu mensaje en ${abierto.sitio?.nombre ?? 'nuestra web'}`)}`} className={claseBotonSec}>
              Responder por correo
            </a>
            {abierto.leido && (
              <BotonAccion accion={marcarNoLeido.bind(null, abierto.id, enlace(null))} texto="Marcar como no leído" textoPendiente="Guardando…" irAlTerminar />
            )}
            {esAdmin && (
              <BotonAccion accion={borrarMensaje.bind(null, abierto.id, enlace(null))} texto="Borrar mensaje" textoPendiente="Borrando…" peligroso irAlTerminar
                confirmar={`¿Borrar el mensaje de ${abierto.nombre}? No se puede deshacer.`} textoConfirmar="Borrar mensaje" />
            )}
          </div>
        </Tarjeta>
      )}
    </div>
  );
}
