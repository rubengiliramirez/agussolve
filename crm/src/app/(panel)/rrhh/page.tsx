import Link from 'next/link';

import { FichaEmpleado } from '@/components/FichaEmpleado';
import { TarjetaGrafico } from '@/components/graficos';
import { EmbudoVentas, RankingHorizontal } from '@/components/graficos-crm';
import { BotonFichar, RevisarVacaciones } from '@/components/rrhh-cliente';
import { Avatar } from '@/components/rrhh-ui';
import { CabeceraPagina, Chip, Metrica, Tarjeta, Vacio } from '@/components/ui';
import { COLORES_GRAFICO } from '@/lib/colores-grafico';
import { fechaCorta, hoyMadrid } from '@/lib/formato';
import {
  enlacesFirmados, estadoJornada, estaDeVacaciones, filtroJornadas, inicioSemanaISO,
  minutosTrabajados, sesionRrhh, trimestreActual,
} from '@/lib/rrhh';
import {
  ETIQUETAS_CANDIDATO, FASES_SELECCION, MESES, nombreCompleto,
  type Candidato, type Empleado, type Evaluacion, type Fichaje, type Nomina,
  type TareaOnboarding, type Vacaciones,
} from '@/types/rrhh';

export const dynamic = 'force-dynamic';

export default async function RrhhPage() {
  const sesion = await sesionRrhh();

  // ------------------------------------------------ trabajador: su espacio
  if (!sesion.admin) {
    if (!sesion.miEmpleado) {
      return (
        <>
          <CabeceraPagina sobretitulo="Recursos humanos" titulo="Mi espacio" />
          <Tarjeta className="max-w-xl">
            <p className="font-title-md text-title-md font-bold text-primary">Tu cuenta aún no tiene ficha de empleado</p>
            <p className="mt-1 font-body-md text-[14px] text-on-surface-variant">
              Para fichar, pedir vacaciones o firmar tus nóminas, un administrador tiene que
              vincular tu cuenta del CRM a tu ficha (Empleados → tu ficha → Editar ficha → Cuenta del CRM).
            </p>
          </Tarjeta>
        </>
      );
    }
    return <FichaEmpleado empleado={sesion.miEmpleado} />;
  }

  // ------------------------------------------------ admin: resumen del equipo
  const { supabase, miEmpleado } = sesion;
  const { anio, trimestre } = trimestreActual();
  const hoy = hoyMadrid();
  const inicioSemana = inicioSemanaISO();

  const [empleadosRes, fichajesRes, vacacionesRes, tareasRes, nominasRes, evaluacionesRes, candidatosRes] = await Promise.all([
    supabase.from('empleados').select('*').order('nombre'),
    supabase.from('fichajes').select('*').or(filtroJornadas(inicioSemana)).limit(5000),
    supabase.from('vacaciones').select('*').or(`estado.eq.pendiente,fecha_fin.gte.${hoy}`).order('fecha_inicio').limit(500),
    supabase.from('tareas_onboarding').select('*').eq('completada', false).limit(2000),
    supabase.from('nominas').select('*').is('firmada_en', null).order('anio', { ascending: false }).order('mes', { ascending: false }).limit(500),
    supabase.from('evaluaciones').select('*').eq('anio', anio).eq('trimestre', trimestre),
    supabase.from('candidatos').select('id, estado').limit(2000),
  ]);

  const empleados = (empleadosRes.data ?? []) as Empleado[];
  const activos = empleados.filter((e) => e.estado === 'activo');
  const porId = new Map(empleados.map((e) => [e.id, e]));
  const fichajes = (fichajesRes.data ?? []) as Fichaje[];
  const vacaciones = (vacacionesRes.data ?? []) as Vacaciones[];
  const pendientesInicio = (tareasRes.data ?? []) as TareaOnboarding[];
  const sinFirmar = (nominasRes.data ?? []) as Nomina[];
  const evaluados = new Set(((evaluacionesRes.data ?? []) as Evaluacion[]).map((e) => e.empleado_id));
  const candidatos = (candidatosRes.data ?? []) as Pick<Candidato, 'id' | 'estado'>[];

  const fotos = await enlacesFirmados(supabase, empleados.map((e) => e.foto_path));
  const foto = (e: Empleado) => (e.foto_path ? fotos.get(e.foto_path) : null);

  const porEmpleado = (id: string) => fichajes.filter((f) => f.empleado_id === id);
  const dentroAhora = activos.filter((e) => estadoJornada(porEmpleado(e.id)).dentro);
  const deVacaciones = activos.filter((e) => estaDeVacaciones(vacaciones.filter((v) => v.empleado_id === e.id)));
  const vacacionesPendientes = vacaciones.filter((v) => v.estado === 'pendiente');

  // ------------------------------------------- "Necesita atención"
  type Aviso = { clave: string; empleado: Empleado; texto: string; tipo: string; tono: string; accion?: React.ReactNode; href?: string };
  const avisos: Aviso[] = [];

  for (const v of vacacionesPendientes) {
    const e = porId.get(v.empleado_id);
    if (!e) continue;
    avisos.push({
      clave: `v-${v.id}`, empleado: e, tipo: 'Vacaciones', tono: 'bg-primary-fixed text-on-primary-fixed',
      texto: `Pide ${v.dias} ${v.dias === 1 ? 'día' : 'días'}: ${fechaCorta(v.fecha_inicio)} – ${fechaCorta(v.fecha_fin)}`,
      // Nadie se aprueba sus propias vacaciones: las suyas las revisa otro admin.
      accion: v.empleado_id === miEmpleado?.id ? <span className="font-body-sm text-[12px] text-on-surface-variant">Tuya</span> : <RevisarVacaciones id={v.id} descripcion={`${nombreCompleto(e)} · ${fechaCorta(v.fecha_inicio)} – ${fechaCorta(v.fecha_fin)} · ${v.dias} días`} />,
    });
  }

  // Entradas sin salida de más de 16 h: hay que corregirlas.
  for (const e of activos) {
    const { olvido } = estadoJornada(porEmpleado(e.id));
    if (!olvido) continue;
    avisos.push({
      clave: `f-${e.id}`, empleado: e, tipo: 'Fichaje', tono: 'bg-error-container text-on-error-container',
      texto: `! Entrada sin salida desde el ${fechaCorta(olvido)}`,
      href: `/rrhh/empleados/${e.id}`,
    });
  }

  const inicioPorEmpleado = new Map<string, number>();
  for (const t of pendientesInicio) inicioPorEmpleado.set(t.empleado_id, (inicioPorEmpleado.get(t.empleado_id) ?? 0) + 1);
  for (const [id, faltan] of inicioPorEmpleado) {
    const e = porId.get(id);
    if (!e || e.estado !== 'activo') continue;
    avisos.push({
      clave: `o-${id}`, empleado: e, tipo: 'Check de inicio', tono: 'bg-secondary/10 text-secondary',
      texto: `Le ${faltan === 1 ? 'falta 1 tarea' : `faltan ${faltan} tareas`} del primer día`,
      href: `/rrhh/empleados/${id}`,
    });
  }

  for (const n of sinFirmar) {
    const e = porId.get(n.empleado_id);
    if (!e) continue;
    avisos.push({
      clave: `n-${n.id}`, empleado: e, tipo: 'Nómina', tono: 'bg-surface-container-highest text-on-surface-variant',
      texto: `Nómina de ${MESES[n.mes - 1].toLowerCase()} ${n.anio} sin firmar`,
      href: `/rrhh/empleados/${e.id}`,
    });
  }

  for (const e of activos.filter((x) => !evaluados.has(x.id))) {
    avisos.push({
      clave: `e-${e.id}`, empleado: e, tipo: 'Evaluación', tono: 'bg-[#fdf3dc] text-[#7a5200]',
      texto: `Sin evaluar en el T${trimestre} ${anio}`,
      href: '/rrhh/evaluaciones',
    });
  }

  const horas = activos
    .map((e) => ({ e, min: minutosTrabajados(porEmpleado(e.id), inicioSemana) }))
    .sort((a, b) => b.min - a.min);

  const enProceso = candidatos.filter((c) => !['contratado', 'descartado'].includes(c.estado));
  const jornadaPropia = miEmpleado ? estadoJornada(porEmpleado(miEmpleado.id)) : null;

  return (
    <>
      <CabeceraPagina sobretitulo="Recursos humanos" titulo="Resumen del equipo">
        {miEmpleado && (
          <Link href={`/rrhh/empleados/${miEmpleado.id}`} className="rounded-lg bg-surface-container-highest px-4 py-2.5 font-label-md text-[14px] font-bold text-primary hover:bg-surface-container-high">
            Mi ficha
          </Link>
        )}
      </CabeceraPagina>

      <section className="mb-space-xl grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <Metrica valor={String(activos.length)} etiqueta="Empleados activos" nota={`${empleados.length - activos.length} de baja`} />
        <Metrica valor={String(dentroAhora.length)} etiqueta="Trabajando ahora" acento="text-brand-teal" nota={`${deVacaciones.length} de vacaciones hoy`} />
        <Metrica valor={String(vacacionesPendientes.length)} etiqueta="Vacaciones por aprobar" acento={vacacionesPendientes.length ? 'text-[#c25a00]' : 'text-primary'} />
        <Metrica valor={String(sinFirmar.length)} etiqueta="Nóminas sin firmar" nota={`${enProceso.length} candidatos en proceso`} />
      </section>

      <div className="grid grid-cols-1 gap-space-md xl:grid-cols-3">
        {/* ------------------------------------------- necesita atención */}
        <section className="rounded-xl bg-surface-container-lowest shadow-tier-1 xl:col-span-2">
          <header className="flex items-center justify-between gap-space-sm p-space-md lg:px-space-lg">
            <div>
              <h2 className="font-title-md text-[16px] font-bold text-primary">Necesita atención</h2>
              <p className="font-body-sm text-[12px] text-on-surface-variant">{avisos.length} {avisos.length === 1 ? 'asunto pendiente' : 'asuntos pendientes'}</p>
            </div>
          </header>
          {avisos.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left">
                <thead className="border-y border-surface-container-high bg-surface-container-low/60">
                  <tr>
                    <th scope="col" className="px-space-md py-2 font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant lg:px-space-lg">Empleado</th>
                    <th scope="col" className="px-2 py-2 font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Asunto</th>
                    <th scope="col" className="px-2 py-2 font-label-sm text-[11px] uppercase tracking-[0.08em] text-on-surface-variant">Tipo</th>
                    <th scope="col" className="px-space-md py-2 lg:px-space-lg"><span className="sr-only">Acción</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-high/60">
                  {avisos.slice(0, 12).map((a) => (
                    <tr key={a.clave} className="hover:bg-surface-container-low/50">
                      <td className="px-space-md py-2.5 lg:px-space-lg">
                        <Link href={`/rrhh/empleados/${a.empleado.id}`} className="flex items-center gap-2 font-body-md text-[14px] font-semibold text-on-surface hover:underline">
                          <Avatar nombre={nombreCompleto(a.empleado)} url={foto(a.empleado)} tamano="sm" />
                          {nombreCompleto(a.empleado)}
                        </Link>
                      </td>
                      <td className="px-2 py-2.5 font-body-sm text-[13px] text-on-surface-variant">{a.texto}</td>
                      <td className="px-2 py-2.5"><Chip tono={a.tono}>{a.tipo}</Chip></td>
                      <td className="px-space-md py-2.5 text-right lg:px-space-lg">
                        {a.accion ?? (a.href && <Link href={a.href} className="font-label-md text-[13px] font-bold text-secondary hover:underline">Ver</Link>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {avisos.length > 12 && (
                <p className="px-space-md py-2 font-body-sm text-[12px] text-on-surface-variant lg:px-space-lg">y {avisos.length - 12} más…</p>
              )}
            </div>
          ) : (
            <div className="p-space-md lg:px-space-lg"><Vacio>Todo al día. No hay nada pendiente.</Vacio></div>
          )}
        </section>

        {/* ------------------------------------------- columna derecha */}
        <div className="flex flex-col gap-space-md">
          {miEmpleado && jornadaPropia && (
            <TarjetaGrafico titulo="Mi jornada" subtitulo="Tu fichaje de hoy">
              <BotonFichar dentro={jornadaPropia.dentro} desde={jornadaPropia.desde} olvido={jornadaPropia.olvido} />
            </TarjetaGrafico>
          )}

          <TarjetaGrafico titulo="Horas esta semana" subtitulo="Fichadas desde el lunes">
            {horas.length > 0 ? (
              <RankingHorizontal
                etiquetaSerie="Horas fichadas"
                unidad="horas"
                filas={horas.slice(0, 8).map(({ e, min }) => ({
                  nombre: nombreCompleto(e),
                  valor: Math.round(min / 6) / 10,
                  href: `/rrhh/empleados/${e.id}`,
                }))}
              />
            ) : (
              <Vacio>Todavía no hay empleados.</Vacio>
            )}
          </TarjetaGrafico>

          <TarjetaGrafico titulo="Selección" subtitulo="Candidatos por fase" extra={<Link href="/rrhh/seleccion" className="font-label-md text-[13px] text-secondary hover:underline">Abrir</Link>}>
            <EmbudoVentas
              href="/rrhh/seleccion"
              etiquetaSerie="Candidatos"
              mostrarImporte={false}
              fases={FASES_SELECCION.filter((f) => f !== 'descartado').map((f, i) => ({
                nombre: ETIQUETAS_CANDIDATO[f],
                valor: candidatos.filter((c) => c.estado === f).length,
                color: COLORES_GRAFICO.rampa[i],
              }))}
            />
            <p className="mt-space-sm font-body-sm text-[12px] text-on-surface-variant">
              {(() => {
                const n = candidatos.filter((c) => c.estado === 'descartado').length;
                return `${n} ${n === 1 ? 'descartado' : 'descartados'} en total`;
              })()}
            </p>
          </TarjetaGrafico>
        </div>
      </div>
    </>
  );
}
