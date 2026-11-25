'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';

import { guardarDiseno, registrarImagen } from '@/app/actions/web';
import { claseBoton, claseBotonSec, claseInput } from '@/components/ui';
import { VistaPrevia } from '@/components/web/VistaPrevia';
import type { Resultado } from '@/lib/sesion';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { generarPagina } from '@/lib/web/generar';
import type { ImagenWeb, Instantanea } from '@/lib/web/tipos';
import { BUCKET_WEB, contraste, esColor, textoSobre, urlRecurso } from '@/lib/web/utilidades';
import type { DisenoSitio } from '@/types/web';

const REDES = [
  ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn'],
  ['x', 'X'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'],
] as const;

const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const MAXIMO_ORIGINAL = 15 * 1024 * 1024; // antes de reducirla
const MAXIMO_FINAL = 2 * 1024 * 1024;     // el límite del bucket
const ANCHO_MAXIMO = 1920;

/**
 * Reduce la imagen en el navegador antes de subirla (DW12): como mucho 1920 px
 * de ancho y en WebP, que conserva la transparencia de los logos.
 */
async function prepararImagen(archivo: File): Promise<{ blob: Blob; ancho: number; alto: number }> {
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, ANCHO_MAXIMO / bitmap.width);
  const ancho = Math.round(bitmap.width * escala);
  const alto = Math.round(bitmap.height * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  lienzo.getContext('2d')!.drawImage(bitmap, 0, 0, ancho, alto);
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/webp', 0.88));
  if (!blob) throw new Error('No se pudo preparar la imagen.');
  return { blob, ancho, alto };
}

function Contraste({ color, nombre }: { color: string; nombre: string }) {
  if (!esColor(color)) return <p className="font-body-sm text-[12px] font-semibold text-error">! Escribe el color como #1f3a5f.</p>;
  const ratio = contraste(color, textoSobre(color));
  const ok = ratio >= 4.5;
  return (
    <p className={`font-body-sm text-[12px] ${ok ? 'text-on-surface-variant' : 'font-semibold text-error'}`}>
      {ok ? '✓' : '!'} Texto sobre el {nombre}: {(Math.floor(ratio * 10) / 10).toFixed(1).replace('.', ',')} a 1{ok ? '' : ' (mínimo 4,5: poco legible)'}
    </p>
  );
}

/**
 * Pestaña Diseño: colores, logo y redes sociales, con la vista previa al lado
 * que cambia mientras se elige (sin guardar).
 */
export function FormularioDiseno({
  sitioId, nombreWeb, diseno, instantanea, imagenes, puedeEditar,
}: {
  sitioId: string;
  nombreWeb: string;
  diseno: DisenoSitio;
  instantanea: Instantanea;
  imagenes: Record<string, ImagenWeb>;
  puedeEditar: boolean;
}) {
  const [principal, setPrincipal] = useState(diseno.color_principal ?? '#1f3a5f');
  const [acento, setAcento] = useState(diseno.color_acento ?? '#2a7d72');
  const [logo, setLogo] = useState<string | null>(diseno.logo_recurso_id ?? null);
  const [imagenesLocales, setImagenesLocales] = useState(imagenes);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const html = useMemo(() => {
    const inst: Instantanea = {
      ...instantanea,
      sitio: {
        ...instantanea.sitio,
        diseno: {
          ...instantanea.sitio.diseno,
          color_principal: esColor(principal) ? principal : instantanea.sitio.diseno.color_principal,
          color_acento: esColor(acento) ? acento : instantanea.sitio.diseno.color_acento,
          logo_recurso_id: logo,
        },
      },
    };
    return generarPagina(inst, '', { imagenes: imagenesLocales, modo: 'vista-previa' }) ?? '';
  }, [instantanea, principal, acento, logo, imagenesLocales]);

  async function alElegirLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setResultado(null);
    if (!TIPOS.includes(archivo.type)) return setSubiendo('! Solo se admiten imágenes JPG, PNG o WebP.');
    if (archivo.size > MAXIMO_ORIGINAL) return setSubiendo('! La imagen pesa más de 15 MB.');

    try {
      setSubiendo('Subiendo el logo…');
      const { blob, ancho, alto } = await prepararImagen(archivo);
      if (blob.size > MAXIMO_FINAL) return setSubiendo('! Incluso reducida, la imagen pesa más de 2 MB. Prueba con otra.');
      const ruta = `${sitioId}/${crypto.randomUUID()}.webp`;
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.storage.from(BUCKET_WEB).upload(ruta, blob, { contentType: 'image/webp', upsert: false });
      if (error) return setSubiendo('! No se pudo subir el logo. Comprueba la conexión e inténtalo otra vez.');
      const alt = `Logo de ${nombreWeb}`.slice(0, 200);
      const r = await registrarImagen({
        sitio_id: sitioId, ruta, nombre_original: archivo.name, tipo_mime: 'image/webp',
        bytes: blob.size, ancho, alto, texto_alternativo: alt,
      });
      if (!r.ok || !r.id) return setSubiendo(`! ${r.error ?? 'No se pudo guardar el logo.'}`);
      setImagenesLocales((m) => ({ ...m, [r.id!]: { url: urlRecurso(ruta), alt, ancho, alto } }));
      setLogo(r.id);
      setSubiendo('✓ Logo subido. Pulsa «Guardar diseño» para usarlo.');
    } catch {
      setSubiendo('! No se pudo leer la imagen. Prueba con otro archivo.');
    }
  }

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    datos.set('logo_recurso_id', logo ?? '');
    startTransition(async () => {
      const r = await guardarDiseno(datos);
      setResultado(r);
      if (r.ok) setSubiendo(null);
    });
  }

  const logoActual = logo ? imagenesLocales[logo] : null;

  return (
    <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <form onSubmit={alEnviar} className="space-y-space-lg">
        <input type="hidden" name="sitio_id" value={sitioId} />
        <fieldset disabled={!puedeEditar || pendiente} className="space-y-space-lg">
          <fieldset className="space-y-space-sm">
            <legend className="mb-space-sm font-title-md text-[15px] font-bold text-primary">Colores</legend>
            {([['principal', principal, setPrincipal, 'color principal'], ['acento', acento, setAcento, 'color de acento']] as const).map(
              ([clave, valor, cambiar, nombre]) => (
                <div key={clave} className="space-y-1">
                  <label htmlFor={`d-color-${clave}`} className="font-label-md text-[13px] font-bold text-primary">
                    {clave === 'principal' ? 'Principal (cabecera, portada y pie)' : 'Acento (botones y detalles)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input id={`d-color-${clave}`} type="color" value={esColor(valor) ? valor : '#000000'} onChange={(e) => cambiar(e.target.value)}
                      className="h-11 w-14 cursor-pointer rounded-lg border-0 bg-transparent" />
                    <input name={`color_${clave}`} aria-label={`Código del ${nombre}`} value={valor} maxLength={7}
                      onChange={(e) => cambiar(e.target.value)} className={`${claseInput} font-mono`} />
                  </div>
                  <Contraste color={valor} nombre={nombre} />
                </div>
              ),
            )}
          </fieldset>

          <fieldset className="space-y-space-sm">
            <legend className="mb-space-sm font-title-md text-[15px] font-bold text-primary">Logo</legend>
            {logoActual ? (
              <div className="flex items-center gap-space-md rounded-lg bg-surface-container-low p-space-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logoActual.url} alt={logoActual.alt} className="h-12 w-auto max-w-[10rem] object-contain" />
                <button type="button" onClick={() => setLogo(null)} className={claseBotonSec}>Quitar logo</button>
              </div>
            ) : (
              <p className="font-body-sm text-[13px] text-on-surface-variant">Sin logo: en la cabecera sale el nombre de la empresa.</p>
            )}
            <label htmlFor="d-logo" className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-surface-container-highest px-4 font-label-md text-[14px] font-bold text-primary">
              {logoActual ? 'Cambiar logo' : 'Subir logo'}
            </label>
            <input id="d-logo" type="file" accept={TIPOS.join(',')} onChange={alElegirLogo} className="sr-only" aria-describedby="d-logo-ayuda" />
            <p id="d-logo-ayuda" className="font-body-sm text-[12px] text-on-surface-variant">JPG, PNG o WebP. Se reduce sola a 1920 px de ancho.</p>
            {subiendo && (
              <p role="status" className={`font-body-sm text-[12px] font-semibold ${subiendo.startsWith('!') ? 'text-error' : 'text-on-secondary-fixed-variant'}`}>{subiendo}</p>
            )}
          </fieldset>

          <fieldset className="space-y-space-sm">
            <legend className="mb-space-sm font-title-md text-[15px] font-bold text-primary">Redes sociales</legend>
            <p className="font-body-sm text-[12px] text-on-surface-variant">Salen en el pie de la web. Deja vacías las que no use.</p>
            {REDES.map(([red, nombre]) => (
              <div key={red} className="space-y-1">
                <label htmlFor={`d-red-${red}`} className="font-label-md text-[13px] font-bold text-primary">{nombre}</label>
                <input id={`d-red-${red}`} name={`red_${red}`} type="url" defaultValue={diseno.redes?.[red] ?? ''}
                  placeholder={`https://${red === 'x' ? 'x' : red}.com/…`} maxLength={300} className={claseInput} />
              </div>
            ))}
          </fieldset>
        </fieldset>

        {puedeEditar && (
          <div className="flex flex-wrap items-center gap-space-md">
            <button type="submit" disabled={pendiente} className={claseBoton}>{pendiente ? 'Guardando…' : 'Guardar diseño'}</button>
            {resultado && (
              <p role={resultado.ok ? 'status' : 'alert'} className={`font-body-sm text-[13px] font-semibold ${resultado.ok ? 'text-on-secondary-fixed-variant' : 'text-error'}`}>
                {resultado.ok ? resultado.mensaje : `! ${resultado.error}`}
              </p>
            )}
          </div>
        )}
      </form>
      <div className="xl:sticky xl:top-space-md xl:self-start">
        <VistaPrevia html={html} titulo="portada con el diseño elegido" />
      </div>
    </div>
  );
}
