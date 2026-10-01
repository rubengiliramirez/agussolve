import { SelectorPuntuacion } from '@/components/rrhh-cliente';
import { SubidaArchivo } from '@/components/SubidaArchivo';
import { Campo, claseInput } from '@/components/ui';
import { hoyMadrid, iniciales } from '@/lib/formato';
import { trimestreActual, trimestresRecientes } from '@/lib/rrhh';
import type { Perfil } from '@/types/database';
import { MESES, nombreCompleto, type Candidato, type Empleado } from '@/types/rrhh';

// ------------------------------------------------------------------ piezas
export function Avatar({
  nombre, url, tamano = 'md',
}: { nombre: string; url?: string | null; tamano?: 'sm' | 'md' | 'lg' }) {
  const clases = { sm: 'h-9 w-9 text-[11px]', md: 'h-12 w-12 text-sm', lg: 'h-24 w-24 text-2xl' }[tamano];
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`${clases} shrink-0 rounded-full object-cover ring-2 ring-surface-container-lowest`} />;
  }
  return (
    <span className={`${clases} flex shrink-0 items-center justify-center rounded-full bg-primary-container font-bold text-on-primary`}>
      {iniciales(nombre)}
    </span>
  );
}

/** Estrellas de solo lectura, con el número al lado para no depender del color. */
export function Estrellas({ valor, tamano = 16 }: { valor: number; tamano?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${valor} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" width={tamano} height={tamano} aria-hidden
          className={n <= Math.round(valor) ? 'fill-[#eda100] text-[#eda100]' : 'fill-transparent text-outline-variant'}
          stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round">
          <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" />
        </svg>
      ))}
    </span>
  );
}

/** Barra de progreso fina (check de inicio). */
export function Progreso({ hechas, total }: { hechas: number; total: number }) {
  const pct = total ? Math.round((hechas / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high" role="progressbar"
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechas} aria-label="Check de inicio">
        <div className={`h-full rounded-full ${pct === 100 ? 'bg-brand-emerald' : 'bg-[#256abf]'}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="shrink-0 font-body-sm text-[12px] tabular-nums text-on-surface-variant">{hechas}/{total}</span>
    </div>
  );
}

/** Correo que se generará al contratar (misma regla que la función de Postgres). */
export function correoPrevisto(c: Pick<Candidato, 'nombre' | 'apellidos'>, dominio = 'agussolve.com') {
  const slug = (t: string) =>
    t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
  const primerApellido = slug((c.apellidos ?? '').trim().split(/\s+/)[0] ?? '');
  const base = slug(c.nombre.trim()) + (primerApellido ? `.${primerApellido}` : '');
  return `${base || 'empleado'}@${dominio}`;
}

// ------------------------------------------------------------- formularios
export function CamposEmpleado({
  id, empleado, perfiles,
}: { id: string; empleado?: Empleado; perfiles: Perfil[] }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Nombre *" nombre="nombre">
          <input id="nombre" name="nombre" required maxLength={80} defaultValue={empleado?.nombre} className={claseInput} />
        </Campo>
        <Campo etiqueta="Apellidos" nombre="apellidos">
          <input id="apellidos" name="apellidos" maxLength={120} defaultValue={empleado?.apellidos ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Puesto *" nombre="puesto">
          <input id="puesto" name="puesto" required maxLength={120} defaultValue={empleado?.puesto} placeholder="Ingeniera DevOps" className={claseInput} />
        </Campo>
        <Campo etiqueta="Departamento" nombre="departamento">
          <input id="departamento" name="departamento" defaultValue={empleado?.departamento ?? ''} placeholder="Ingeniería" className={claseInput} />
        </Campo>
        <Campo etiqueta="Correo corporativo" nombre="email_corporativo">
          <input id="email_corporativo" name="email_corporativo" type="email" defaultValue={empleado?.email_corporativo ?? ''} placeholder="nombre.apellido@agussolve.com" className={claseInput} />
        </Campo>
        <Campo etiqueta="Correo personal" nombre="email_personal">
          <input id="email_personal" name="email_personal" type="email" defaultValue={empleado?.email_personal ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Teléfono" nombre="telefono">
          <input id="telefono" name="telefono" type="tel" defaultValue={empleado?.telefono ?? ''} className={claseInput} />
        </Campo>
        <Campo etiqueta="Fecha de alta" nombre="fecha_alta">
          <input id="fecha_alta" name="fecha_alta" type="date" defaultValue={empleado?.fecha_alta ?? hoyMadrid()} className={claseInput} />
        </Campo>
        <Campo etiqueta="Días de vacaciones al año" nombre="dias_vacaciones">
          <input id="dias_vacaciones" name="dias_vacaciones" type="number" min={0} max={60} defaultValue={empleado?.dias_vacaciones ?? 22} className={claseInput} />
        </Campo>
        <Campo etiqueta="Cuenta del CRM" nombre="perfil_id">
          <select id="perfil_id" name="perfil_id" defaultValue={empleado?.perfil_id ?? ''} className={claseInput}>
            <option value="">Sin cuenta (no ficha ni firma desde el CRM)</option>
            {perfiles.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre_completo} · {p.email}</option>
            ))}
          </select>
        </Campo>
        {empleado && (
          <Campo etiqueta="Estado" nombre="estado">
            <select id="estado" name="estado" defaultValue={empleado.estado} className={claseInput}>
              <option value="activo">Activo</option>
              <option value="baja">De baja</option>
            </select>
          </Campo>
        )}
      </div>

      <SubidaArchivo
        nombre="foto_path"
        etiqueta="Foto"
        carpeta="fotos/{id}"
        accept="image/png,image/jpeg,image/webp"
        valorInicial={empleado?.foto_path}
        ayuda="PNG, JPG o WebP. Mejor cuadrada."
      />

      <Campo etiqueta="Notas internas" nombre="notas">
        <textarea id="notas" name="notas" rows={2} defaultValue={empleado?.notas ?? ''} className={`${claseInput} resize-none`} />
      </Campo>
    </>
  );
}

export function CamposVacaciones({ empleadoId }: { empleadoId?: string }) {
  const hoy = hoyMadrid();
  return (
    <>
      {empleadoId && <input type="hidden" name="empleado_id" value={empleadoId} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Desde *" nombre="fecha_inicio">
          <input id="fecha_inicio" name="fecha_inicio" type="date" required min={hoy} defaultValue={hoy} className={claseInput} />
        </Campo>
        <Campo etiqueta="Hasta (incluido) *" nombre="fecha_fin">
          <input id="fecha_fin" name="fecha_fin" type="date" required min={hoy} defaultValue={hoy} className={claseInput} />
        </Campo>
      </div>
      <Campo etiqueta="Motivo (opcional)" nombre="motivo">
        <input id="motivo" name="motivo" maxLength={200} placeholder="Vacaciones de verano" className={claseInput} />
      </Campo>
      <p className="font-body-sm text-[12px] text-on-surface-variant">
        Se cuentan solo los días de lunes a viernes. La solicitud queda pendiente hasta que la apruebe un administrador.
      </p>
    </>
  );
}

function OpcionesEmpleado({ empleados, nombre = 'empleado_id' }: { empleados: Empleado[]; nombre?: string }) {
  return (
    <Campo etiqueta="Empleado *" nombre={nombre}>
      <select id={nombre} name={nombre} required defaultValue="" className={claseInput}>
        <option value="" disabled>Elige…</option>
        {empleados.map((e) => <option key={e.id} value={e.id}>{nombreCompleto(e)} · {e.puesto}</option>)}
      </select>
    </Campo>
  );
}

export function CamposEvaluacion({
  empleadoId, empleados = [], inicial,
}: { empleadoId?: string; empleados?: Empleado[]; inicial?: { periodo?: string; puntuacion?: number; comentario?: string | null } }) {
  const actual = trimestreActual();
  return (
    <>
      {empleadoId ? <input type="hidden" name="empleado_id" value={empleadoId} /> : <OpcionesEmpleado empleados={empleados} />}
      <Campo etiqueta="Trimestre *" nombre="periodo">
        <select id="periodo" name="periodo" required defaultValue={inicial?.periodo ?? `${actual.anio}-${actual.trimestre}`} className={claseInput}>
          {trimestresRecientes(4).reverse().map((t) => (
            <option key={t.etiqueta} value={`${t.anio}-${t.trimestre}`}>{t.etiqueta}</option>
          ))}
        </select>
      </Campo>
      <SelectorPuntuacion inicial={inicial?.puntuacion} />
      <Campo etiqueta="Comentario" nombre="comentario">
        <textarea id="comentario" name="comentario" rows={4} maxLength={2000} defaultValue={inicial?.comentario ?? ''}
          placeholder="Qué ha ido bien, qué mejorar y objetivos para el siguiente trimestre."
          className={`${claseInput} resize-none`} />
      </Campo>
      <p className="font-body-sm text-[12px] text-on-surface-variant">
        Si ya existe una evaluación de ese trimestre, se sustituye.
      </p>
    </>
  );
}

export function CamposNomina({ empleadoId, empleados = [] }: { empleadoId?: string; empleados?: Empleado[] }) {
  const hoy = hoyMadrid();
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  const meses = Array.from({ length: 13 }, (_, i) => {
    const indice = anio * 12 + (mes - 1) - i + 1; // del mes que viene hacia atrás
    return { anio: Math.floor(indice / 12), mes: (indice % 12) + 1 };
  });
  return (
    <>
      {empleadoId ? <input type="hidden" name="empleado_id" value={empleadoId} /> : <OpcionesEmpleado empleados={empleados} />}
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Mes *" nombre="periodo">
          <select id="periodo" name="periodo" required defaultValue={`${anio}-${mes}`} className={claseInput}>
            {meses.map((m) => (
              <option key={`${m.anio}-${m.mes}`} value={`${m.anio}-${m.mes}`}>{MESES[m.mes - 1]} {m.anio}</option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Importe neto (€)" nombre="importe_neto">
          <input id="importe_neto" name="importe_neto" inputMode="decimal" placeholder="1.850,00" className={claseInput} />
        </Campo>
      </div>
      <SubidaArchivo nombre="pdf_path" etiqueta="PDF de la nómina *" carpeta="nominas/{empleado_id}" accept="application/pdf" ayuda="Solo PDF, hasta 10 MB." />
    </>
  );
}

export function CamposCandidato({ id }: { id: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Nombre *" nombre="nombre">
          <input id="nombre" name="nombre" required maxLength={80} className={claseInput} />
        </Campo>
        <Campo etiqueta="Apellidos" nombre="apellidos">
          <input id="apellidos" name="apellidos" maxLength={120} className={claseInput} />
        </Campo>
        <Campo etiqueta="Email *" nombre="email">
          <input id="email" name="email" type="email" required className={claseInput} />
        </Campo>
        <Campo etiqueta="Teléfono" nombre="telefono">
          <input id="telefono" name="telefono" type="tel" className={claseInput} />
        </Campo>
      </div>
      <Campo etiqueta="Puesto al que opta *" nombre="puesto">
        <input id="puesto" name="puesto" required placeholder="Ingeniero/a Cloud" className={claseInput} />
      </Campo>
      <SubidaArchivo nombre="cv_path" etiqueta="CV" carpeta="cvs/{id}" accept="application/pdf" ayuda="PDF, hasta 10 MB." />
      <Campo etiqueta="Notas" nombre="notas">
        <textarea id="notas" name="notas" rows={3} className={`${claseInput} resize-none`} placeholder="Cómo llegó, primeras impresiones…" />
      </Campo>
    </>
  );
}

export function CamposContratar({ candidato }: { candidato: Candidato }) {
  return (
    <>
      <input type="hidden" name="candidato_id" value={candidato.id} />
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
        <Campo etiqueta="Puesto" nombre="puesto">
          <input id="puesto" name="puesto" defaultValue={candidato.puesto} className={claseInput} />
        </Campo>
        <Campo etiqueta="Fecha de alta" nombre="fecha_alta">
          <input id="fecha_alta" name="fecha_alta" type="date" defaultValue={hoyMadrid()} className={claseInput} />
        </Campo>
      </div>
      <div className="rounded-lg bg-brand-emerald-tint p-space-md font-body-sm text-[13px] text-on-surface">
        <p className="font-bold text-primary">Al contratar se crea automáticamente:</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>Su ficha de empleado con el correo <strong>{correoPrevisto(candidato)}</strong> (con un número si ya existe).</li>
          <li>El check de inicio con las tareas del primer día.</li>
        </ul>
      </div>
    </>
  );
}
