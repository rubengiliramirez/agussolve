import Link from 'next/link';

import { RevisarVacaciones } from '@/components/rrhh-cliente';
import { Avatar } from '@/components/rrhh-ui';
import { CabeceraPagina, Chip, Metrica, Tarjeta, TituloSeccion, Vacio } from '@/components/ui';
import { fechaCorta, hora, hoyMadrid } from '@/lib/formato';
import {
  enlacesFirmados, estadoJornada, estaDeVacaciones, exigirAdminRrhh, filtroJornadas, horasYMinutos,
  inicioHoyISO, inicioSemanaISO, minutosTrabajados,
} from '@/lib/rrhh';
import { clienteSupabase } from '@/lib/sesion';
import { nombreCompleto, type Empleado, type Fichaje, type Vacaciones } from '@/types/rrhh';

export const dynamic = 'force-dynamic';

export default async function HorariosPage() {
  const supabase = await clienteSupabase();
  // El permiso se comprueba a la vez que salen las consultas (RLS ya las limita a RRHH)
  const sesionP = exigirAdminRrhh();
  sesionP.catch(() => {}); // si hay que redirigir, se relanza al esperarla más abajo
  const hoy = hoyMadrid();
  const inicioSemana = inicioSemanaISO();

  const [empleadosRes, fichajesRes, vacacionesRes] = await Promise.all([
    supabase.from('empleados').select('*').eq('estado', 'activo').order('nombre'),
    supabase.from('fichajes').select('*').or(filtroJornadas(inicioSemana)).order('entrada').limit(5000),
    supabase.from('vacaciones').select('*').or(`estado.eq.pendiente,fecha_fin.gte.${hoy}`).order('fecha_inicio').limit(500),
  ]);
  const { miEmpleado } = await sesionP;

  const empleados = (empleadosRes.data ?? []) as Empleado[];
  const fichajes = (fichajesRes.data ?? []) as Fichaje[];
  const vacaciones = (vacacionesRes.data ?? []) as Vacaciones[];
  const porId = new Map(empleados.map((e) => [e.id, e]));
  const fotos = await enlacesFirmados(supabase, empleados.map((e) => e.foto_path));
  const inicioHoy = inicioHoyISO();

  const filas = empleados.map((e) => {
    const suyos = fichajes.filter((f) => f.empleado_id === e.id);
    const jornada = estadoJornada(suyos);
    const primeraEntrada = suyos.find((f) => f.entrada >= inicioHoy); // vienen ordenadas por entrada
    const vacacionesHoy = estaDeVacaciones(vacaciones.filter((v) => v.empleado_id === e.id));
    return {
      e, jornada, vacacionesHoy,
      entrada: primeraEntrada?.entrada ?? null,
      hoyMin: minutosTrabajados(suyos, inicioHoy),
      semanaMin: minutosTrabajados(suyos, inicioSemana),
    };
  });

  const pendientes = vacaciones.filter((v) => v.estado === 'pendiente');
  const proximas = vacaciones.filter((v) => v.estado === 'aprobada' && v.fecha_fin >= hoy);

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Horarios y vacaciones" />

      <section className="mb-space-lg grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <Metrica valor={String(filas.filter((f) => f.jornada.dentro).length)} etiqueta="Trabajando ahora" acento="text-brand-teal" />
        <Metrica valor={String(filas.filter((f) => f.vacacionesHoy).length)} etiqueta="De vacaciones hoy" />
        <Metrica valor={String(pendientes.length)} etiqueta="Solicitudes por revisar" acento={pendientes.length ? 'text-[#c25a00]' : 'text-primary'} />
      </section>

      <section className="mb-space-xl">
        <TituloSeccion>Hoy</TituloSeccion>
        <Tarjeta className="!p-0 overflow-x-auto">
          {filas.length > 0 ? (
            <table className="w-full min-w-[40rem] text-left">
              <thead className="border-b border-surface-container-high bg-surface-container-low/60">
                <tr>
                  {['Empleado', 'Estado', 'Primera entrada', 'Horas hoy', 'Horas semana'].map((t) => (
                    <th key={t} scope="col" className="px-space-md py-2 font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-high/60">
                {filas.map(({ e, jornada, vacacionesHoy, entrada, hoyMin, semanaMin }) => (
                  <tr key={e.id} className="hover:bg-surface-container-low/50">
                    <td className="px-space-md py-2.5">
                      <Link href={`/rrhh/empleados/${e.id}`} className="flex items-center gap-2 font-body-md text-[14px] font-semibold text-on-surface hover:underline">
                        <Avatar nombre={nombreCompleto(e)} url={e.foto_path ? fotos.get(e.foto_path) : null} tamano="sm" />
                        {nombreCompleto(e)}
                      </Link>
                    </td>
                    <td className="px-space-md py-2.5">
                      {jornada.olvido ? (
                        <Chip tono="bg-error-container text-on-error-container">! Entrada sin salida</Chip>
                      ) : vacacionesHoy ? (
                        <Chip tono="bg-primary-fixed text-on-primary-fixed">De vacaciones</Chip>
                      ) : jornada.dentro ? (
                        <Chip tono="bg-brand-emerald-tint text-on-secondary-fixed-variant">Trabajando</Chip>
                      ) : (
                        <Chip tono="bg-surface-container text-on-surface-variant">Fuera</Chip>
                      )}
                    </td>
                    <td className="px-space-md py-2.5 font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                      {entrada ? hora(entrada) : '—'}
                    </td>
                    <td className="px-space-md py-2.5 font-body-sm text-[13px] tabular-nums text-on-surface">{hoyMin ? horasYMinutos(hoyMin) : '—'}</td>
                    <td className="px-space-md py-2.5 font-body-sm text-[13px] tabular-nums text-on-surface">{semanaMin ? horasYMinutos(semanaMin) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-space-md"><Vacio>No hay empleados activos.</Vacio></div>
          )}
        </Tarjeta>
        <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant/70">
          Cada trabajador ficha desde su espacio en RRHH. La hora la pone el servidor, no su ordenador.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-2">
        <section>
          <TituloSeccion>Solicitudes de vacaciones</TituloSeccion>
          {pendientes.length > 0 ? (
            <Tarjeta className="!p-0">
              <ul className="divide-y divide-surface-container-high/60">
                {pendientes.map((v) => {
                  const e = porId.get(v.empleado_id);
                  return (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-space-sm px-space-md py-3">
                      <div>
                        <p className="font-title-md text-[14px] font-bold text-on-surface">{e ? nombreCompleto(e) : 'Empleado'}</p>
                        <p className="font-body-sm text-[12px] text-on-surface-variant">
                          {fechaCorta(v.fecha_inicio)} – {fechaCorta(v.fecha_fin)} · {v.dias} {v.dias === 1 ? 'día' : 'días'}
                          {v.motivo ? ` · ${v.motivo}` : ''}
                        </p>
                      </div>
                      {v.empleado_id === miEmpleado?.id ? (
                        <span className="font-body-sm text-[12px] text-on-surface-variant">La tuya la revisa otro admin</span>
                      ) : (
                        <RevisarVacaciones id={v.id} descripcion={`${e ? nombreCompleto(e) : 'Empleado'} · ${fechaCorta(v.fecha_inicio)} – ${fechaCorta(v.fecha_fin)} · ${v.dias} días`} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          ) : (
            <Vacio>No hay solicitudes pendientes.</Vacio>
          )}
        </section>

        <section>
          <TituloSeccion>Próximas vacaciones aprobadas</TituloSeccion>
          {proximas.length > 0 ? (
            <Tarjeta className="!p-0">
              <ul className="divide-y divide-surface-container-high/60">
                {proximas.map((v) => {
                  const e = porId.get(v.empleado_id);
                  return (
                    <li key={v.id} className="flex items-center justify-between gap-space-sm px-space-md py-3">
                      <p className="font-title-md text-[14px] font-bold text-on-surface">{e ? nombreCompleto(e) : 'Empleado'}</p>
                      <p className="font-body-sm text-[13px] tabular-nums text-on-surface-variant">
                        {fechaCorta(v.fecha_inicio)} – {fechaCorta(v.fecha_fin)} · {v.dias} d
                      </p>
                    </li>
                  );
                })}
              </ul>
            </Tarjeta>
          ) : (
            <Vacio>No hay vacaciones aprobadas a la vista.</Vacio>
          )}
        </section>
      </div>
    </>
  );
}
