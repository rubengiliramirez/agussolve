'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';

import { guardarEmpresa } from '@/app/actions/crm';
import { comprobarDireccion, crearSitio } from '@/app/actions/web';
import { CamposEmpresa } from '@/components/CamposEmpresa';
import { FormularioModal } from '@/components/FormularioModal';
import { claseBoton, claseBotonSec, claseInput } from '@/components/ui';
import { VistaPrevia } from '@/components/web/VistaPrevia';
import { generarPagina } from '@/lib/web/generar';
import { paginasDeAlta, plantillaDe } from '@/lib/web/plantillas';
import { validarContenido } from '@/lib/web/secciones';
import type { EmpresaWeb, Instantanea } from '@/lib/web/tipos';
import { aSlug, coincide, contraste, esColor, problemaDireccion, textoSobre } from '@/lib/web/utilidades';

export interface EmpresaOpcion {
  id: string;
  nombre: string;
  cif: string | null;
  ciudad: string | null;
  direccion: string | null;
  codigo_postal: string | null;
  provincia: string | null;
  telefono: string | null;
  email_facturacion: string | null;
}

export interface PlantillaOpcion {
  clave: string;
  nombre: string;
  descripcion: string;
  sector: string;
}

const PASOS = ['Empresa cliente', 'Plantilla', 'Datos de la web'] as const;

function empresaWeb(e: EmpresaOpcion): EmpresaWeb {
  return {
    nombre: e.nombre, cif: e.cif, direccion: e.direccion, codigo_postal: e.codigo_postal, ciudad: e.ciudad,
    provincia: e.provincia, telefono: e.telefono, email: e.email_facturacion,
  };
}

/** Cómo quedará la portada: las mismas páginas que creará el servidor. */
function portadaDeEjemplo(plantilla: string, empresa: EmpresaWeb, nombre: string, direccion: string,
  principal: string, acento: string): string {
  const paginas = paginasDeAlta(plantilla, empresa);
  const inst: Instantanea = {
    sitio: { id: 'ejemplo', nombre, direccion, plantilla, diseno: { color_principal: principal, color_acento: acento }, seo: {} },
    empresa,
    paginas: paginas.map((p, i) => ({
      id: `p${i}`, titulo: p.titulo, ruta: p.ruta, es_inicio: p.es_inicio, en_menu: p.en_menu, tipo: p.tipo,
      seo_titulo: null, seo_descripcion: null,
      secciones: p.secciones.map((s, j) => {
        const v = validarContenido(s.tipo, s.contenido);
        return { id: `s${i}-${j}`, tipo: s.tipo, contenido: v.ok ? v.contenido : s.contenido };
      }),
    })),
  };
  return generarPagina(inst, '', { imagenes: {}, modo: 'vista-previa' }) ?? '';
}

function AvisoContraste({ color, nombre }: { color: string; nombre: string }) {
  if (!esColor(color)) return null;
  const ratio = contraste(color, textoSobre(color));
  const ok = ratio >= 4.5;
  return (
    <p className={`font-body-sm text-[12px] ${ok ? 'text-on-surface-variant' : 'font-semibold text-error'}`}>
      {ok ? '✓' : '!'} Contraste del texto sobre el {nombre}: {(Math.floor(ratio * 10) / 10).toFixed(1).replace('.', ',')} a 1
      {ok ? '' : '. Es poco legible (mínimo 4,5): elige un tono más oscuro o más claro.'}
    </p>
  );
}

/**
 * Asistente «Nueva web» en 3 pasos (ficha 13): empresa, plantilla y datos.
 * Cada paso tiene pocos campos y el progreso está siempre a la vista. La
 * vista previa del paso 3 usa el mismo generador que la web publicada.
 */
export function AsistenteNuevaWeb({
  empresas, plantillas, empresaInicial,
}: { empresas: EmpresaOpcion[]; plantillas: PlantillaOpcion[]; empresaInicial?: string }) {
  const router = useRouter();
  const [paso, setPaso] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [empresaId, setEmpresaId] = useState(empresas.some((e) => e.id === empresaInicial) ? empresaInicial! : '');
  const [nombreEmpresaNueva, setNombreEmpresaNueva] = useState<string | null>(null);
  const [plantilla, setPlantilla] = useState('');
  const [nombre, setNombre] = useState('');
  const [direccion, setDireccion] = useState('');
  const [direccionTocada, setDireccionTocada] = useState(false);
  const [colores, setColores] = useState({ principal: '', acento: '' });
  const [estadoDireccion, setEstadoDireccion] = useState<{ disponible: boolean; mensaje: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  const empresa = empresas.find((e) => e.id === empresaId) ?? null;
  const visibles = useMemo(
    () => empresas.filter((e) => coincide(busqueda, e.nombre, e.cif, e.ciudad)).slice(0, 40),
    [empresas, busqueda],
  );

  // Al crear una empresa sin salir, se elige sola cuando llega a la lista
  useEffect(() => {
    if (!nombreEmpresaNueva) return;
    const nueva = empresas.find((e) => e.nombre.trim().toLowerCase() === nombreEmpresaNueva.trim().toLowerCase());
    if (nueva) {
      setEmpresaId(nueva.id);
      setBusqueda(nueva.nombre);
      setNombreEmpresaNueva(null);
    }
  }, [empresas, nombreEmpresaNueva]);

  // Valores por defecto a partir de la empresa y la plantilla (ficha 12)
  // Solo al cambiar de empresa: tocar la dirección no puede borrar el nombre ya escrito
  useEffect(() => {
    if (!empresa) return;
    setNombre(`Web de ${empresa.nombre}`.slice(0, 120));
  }, [empresa]);
  useEffect(() => {
    if (empresa && !direccionTocada) setDireccion(aSlug(empresa.nombre));
  }, [empresa, direccionTocada]);

  useEffect(() => {
    if (!plantilla) return;
    setColores({ ...plantillaDe(plantilla).colores });
  }, [plantilla]);

  // Comprobación de la dirección mientras se escribe (sin esperar al final)
  useEffect(() => {
    if (paso !== 2 || !direccion) { setEstadoDireccion(null); return; }
    const local = problemaDireccion(direccion);
    if (local) { setEstadoDireccion({ disponible: false, mensaje: local }); return; }
    setEstadoDireccion({ disponible: false, mensaje: 'Comprobando…' });
    const temporizador = setTimeout(async () => setEstadoDireccion(await comprobarDireccion(direccion)), 400);
    return () => clearTimeout(temporizador);
  }, [direccion, paso]);

  const miniaturas = useMemo(() => {
    if (!empresa) return {} as Record<string, string>;
    const e = empresaWeb(empresa);
    return Object.fromEntries(plantillas.map((p) => {
      const c = plantillaDe(p.clave).colores;
      return [p.clave, portadaDeEjemplo(p.clave, e, `Web de ${e.nombre}`, 'ejemplo', c.principal, c.acento)];
    }));
  }, [empresa, plantillas]);

  const vistaPrevia = useMemo(() => {
    if (!empresa || !plantilla || !esColor(colores.principal) || !esColor(colores.acento)) return '';
    return portadaDeEjemplo(plantilla, empresaWeb(empresa), nombre || empresa.nombre, direccion || 'ejemplo', colores.principal, colores.acento);
  }, [empresa, plantilla, nombre, direccion, colores]);

  function siguiente() {
    setError(null);
    if (paso === 0 && !empresa) return setError('Elige la empresa cliente para continuar.');
    if (paso === 1 && !plantilla) return setError('Elige una plantilla para continuar.');
    setPaso((p) => Math.min(2, p + 1));
  }

  function crear() {
    setError(null);
    const datos = new FormData();
    datos.set('empresa_id', empresaId);
    datos.set('plantilla', plantilla);
    datos.set('nombre', nombre.trim());
    datos.set('direccion', direccion.trim());
    datos.set('color_principal', colores.principal);
    datos.set('color_acento', colores.acento);
    startTransition(async () => {
      const r = await crearSitio(datos);
      if (r.ok && r.href) router.push(r.href);
      else setError(r.error ?? 'No se pudo crear la web.');
    });
  }

  const idAviso = 'asistente-aviso';

  return (
    <div className="space-y-space-lg">
      {/* Progreso (ficha 13) */}
      <ol className="flex flex-wrap gap-space-sm" aria-label="Pasos">
        {PASOS.map((t, i) => (
          <li key={t} aria-current={i === paso ? 'step' : undefined}
            className={[
              'flex min-h-11 items-center gap-2 rounded-full px-4 font-label-md text-[13px] font-bold',
              i === paso ? 'bg-primary-container text-on-primary'
                : i < paso ? 'bg-brand-emerald-tint text-on-secondary-fixed-variant' : 'bg-surface-container text-on-surface-variant',
            ].join(' ')}>
            <span aria-hidden>{i < paso ? '✓' : i + 1}</span> {t}
          </li>
        ))}
      </ol>
      <h2 className="font-headline-sm text-headline-sm font-bold text-primary">
        Paso {paso + 1} de 3 · {PASOS[paso]}
      </h2>

      {error && (
        <p id={idAviso} role="alert" className="rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
          ! {error}
        </p>
      )}

      {paso === 0 && (
        <fieldset className="space-y-space-md">
          <legend className="sr-only">Empresa cliente</legend>
          <div className="space-y-1">
            <label htmlFor="buscar-empresa" className="font-label-md text-[13px] font-bold text-primary">Empresa cliente *</label>
            <input id="buscar-empresa" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Escribe el nombre, el CIF o la ciudad…" className={`${claseInput} max-w-md`} autoComplete="off" />
            <p className="font-body-sm text-[12px] text-on-surface-variant">La web se crea con los datos de su ficha: nombre, teléfono, correo y dirección.</p>
          </div>
          {visibles.length === 0 ? (
            <p className="font-body-sm text-[13px] text-on-surface-variant">Ninguna empresa coincide con «{busqueda}».</p>
          ) : (
            <ul className="grid max-h-[26rem] grid-cols-1 gap-space-sm overflow-y-auto sm:grid-cols-2">
              {visibles.map((e) => (
                <li key={e.id}>
                  <label className={[
                    'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-space-sm ring-1',
                    e.id === empresaId ? 'bg-primary-fixed ring-primary' : 'bg-surface-container-lowest ring-surface-container-high hover:bg-surface-container-low',
                  ].join(' ')}>
                    <input type="radio" name="empresa" value={e.id} checked={e.id === empresaId}
                      onChange={() => setEmpresaId(e.id)} className="mt-1 h-4 w-4" />
                    <span>
                      <span className="block font-body-md text-[14px] font-semibold text-on-surface">{e.nombre}</span>
                      <span className="block font-body-sm text-[12px] text-on-surface-variant">
                        {[e.cif ? `CIF ${e.cif}` : 'Sin CIF', e.ciudad].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-space-sm font-body-sm text-[13px] text-on-surface-variant">
            ¿No está en la lista?
            <FormularioModal
              titulo="Nueva empresa" etiquetaAbrir="Crear empresa" etiquetaGuardar="Crear empresa" variante="secundario"
              accion={async (fd) => {
                const r = await guardarEmpresa(fd);
                if (r.ok) { setNombreEmpresaNueva(String(fd.get('nombre') ?? '')); router.refresh(); }
                return r;
              }}
            >
              <CamposEmpresa />
            </FormularioModal>
          </div>
        </fieldset>
      )}

      {paso === 1 && (
        <fieldset>
          <legend className="mb-space-sm font-label-md text-[13px] font-bold text-primary">Plantilla *</legend>
          <p className="mb-space-md font-body-sm text-[12px] text-on-surface-variant">
            Así quedaría la portada de {empresa?.nombre}. Los colores se pueden cambiar en el paso siguiente y el contenido, después.
          </p>
          <ul className="grid grid-cols-1 gap-space-md md:grid-cols-3">
            {plantillas.map((p) => (
              <li key={p.clave}>
                <label className={[
                  'block cursor-pointer overflow-hidden rounded-xl ring-2',
                  p.clave === plantilla ? 'ring-primary' : 'ring-surface-container-high hover:ring-outline-variant',
                ].join(' ')}>
                  <div className="pointer-events-none relative h-[200px] overflow-hidden bg-surface-container" aria-hidden>
                    {miniaturas[p.clave] && (
                      <iframe title="" tabIndex={-1} sandbox="" srcDoc={miniaturas[p.clave]} loading="lazy"
                        style={{ width: 1280, height: 800, transform: 'scale(0.25)', transformOrigin: 'top left', border: 0 }} />
                    )}
                  </div>
                  <span className="flex items-start gap-3 bg-surface-container-lowest p-space-md">
                    <input type="radio" name="plantilla" value={p.clave} checked={p.clave === plantilla}
                      onChange={() => setPlantilla(p.clave)} className="mt-1 h-4 w-4" />
                    <span>
                      <span className="block font-title-md text-[15px] font-bold text-primary">{p.nombre}</span>
                      <span className="block font-body-sm text-[12px] font-semibold text-on-surface-variant">{p.sector}</span>
                      <span className="mt-1 block font-body-sm text-[13px] text-on-surface">{p.descripcion}</span>
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      {paso === 2 && (
        <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="space-y-space-md">
            <div className="space-y-1">
              <label htmlFor="nombre-web" className="font-label-md text-[13px] font-bold text-primary">Nombre de la web *</label>
              <input id="nombre-web" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} required className={claseInput} />
              <p className="font-body-sm text-[12px] text-on-surface-variant">Para el CRM y la pestaña del navegador.</p>
            </div>
            <div className="space-y-1">
              <label htmlFor="direccion-web" className="font-label-md text-[13px] font-bold text-primary">Dirección *</label>
              <div className="flex items-center gap-1">
                <span className="shrink-0 font-mono text-[12px] text-on-surface-variant">/w/</span>
                <input id="direccion-web" value={direccion} maxLength={40} required aria-describedby="direccion-estado"
                  onChange={(e) => { setDireccionTocada(true); setDireccion(e.target.value.toLowerCase()); }}
                  aria-invalid={estadoDireccion ? !estadoDireccion.disponible && estadoDireccion.mensaje !== 'Comprobando…' : undefined}
                  className={claseInput} />
              </div>
              <p id="direccion-estado" aria-live="polite"
                className={`font-body-sm text-[12px] ${estadoDireccion && !estadoDireccion.disponible && estadoDireccion.mensaje !== 'Comprobando…' ? 'font-semibold text-error' : 'text-on-surface-variant'}`}>
                {estadoDireccion?.mensaje ?? 'Minúsculas sin tilde, números y guiones.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-space-md">
              {(['principal', 'acento'] as const).map((clave) => (
                <div key={clave} className="space-y-1">
                  <label htmlFor={`color-${clave}`} className="font-label-md text-[13px] font-bold text-primary">
                    Color {clave === 'principal' ? 'principal' : 'de acento'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input id={`color-${clave}`} type="color" value={esColor(colores[clave]) ? colores[clave] : '#000000'}
                      onChange={(e) => setColores((c) => ({ ...c, [clave]: e.target.value }))}
                      className="h-11 w-14 cursor-pointer rounded-lg border-0 bg-transparent" />
                    <input aria-label={`Código del color ${clave}`} value={colores[clave]} maxLength={7}
                      onChange={(e) => setColores((c) => ({ ...c, [clave]: e.target.value }))}
                      className={`${claseInput} font-mono`} />
                  </div>
                </div>
              ))}
            </div>
            <AvisoContraste color={colores.principal} nombre="color principal" />
            <AvisoContraste color={colores.acento} nombre="color de acento" />
            <p className="rounded-lg bg-surface-container-low p-space-sm font-body-sm text-[12px] text-on-surface-variant">
              Se crearán las páginas de la plantilla con los datos de {empresa?.nombre}, más «Aviso legal» y «Privacidad».
              El logo y las redes sociales se añaden después, en la pestaña Diseño.
            </p>
          </div>
          {vistaPrevia && <VistaPrevia html={vistaPrevia} titulo="portada de la nueva web" alto={520} />}
        </div>
      )}

      <div className="flex flex-wrap gap-space-sm border-t border-surface-container-high pt-space-md">
        {paso > 0 && (
          <button type="button" onClick={() => { setError(null); setPaso((p) => p - 1); }} className={claseBotonSec} disabled={pendiente}>
            ← Atrás
          </button>
        )}
        {paso < 2 ? (
          <button type="button" onClick={siguiente} className={claseBoton}>Siguiente →</button>
        ) : (
          <button type="button" onClick={crear} disabled={pendiente} className={claseBoton} aria-describedby={error ? idAviso : undefined}>
            {pendiente ? 'Creando la web…' : 'Crear web'}
          </button>
        )}
      </div>
    </div>
  );
}
