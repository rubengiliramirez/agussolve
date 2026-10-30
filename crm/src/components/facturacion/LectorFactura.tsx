'use client';

import { useId, useState, useTransition } from 'react';

import { leerFacturaProveedor, type Lectura } from '@/app/actions/ocr';
import { IconoModuloAsistente } from '@/components/iconos';
import { BUCKET_GASTOS } from '@/types/facturacion';

const MAXIMO_PDF = 900 * 1024;
const LADO_MAXIMO = 1600;

/**
 * Las fotos del móvil pesan 3-5 MB y las acciones del servidor admiten 1 MB:
 * se reducen aquí (1600 px de lado, JPEG al 80 %), que sigue siendo legible
 * para el modelo y además gasta menos.
 */
async function reducirImagen(archivo: File): Promise<File> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  if (escala === 1 && archivo.size <= MAXIMO_PDF) return archivo;
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const ctx = lienzo.getContext('2d');
  if (!ctx) return archivo;
  ctx.fillStyle = 'white'; // fondo para PNG transparentes
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.8));
  if (!blob) return archivo;
  return new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

/**
 * «Leer la factura con IA» (fase 8): se elige la foto o el PDF, la IA
 * devuelve los datos y el formulario se rellena. No guarda nada: la persona
 * revisa los campos y pulsa Guardar como siempre.
 */
export function LectorFactura({ alLeer }: { alLeer: (lectura: Lectura, archivoPath: string | null) => void }) {
  const id = useId();
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'ok' | 'info'; texto: string } | null>(null);
  const [pendiente, startTransition] = useTransition();

  function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0];
    e.target.value = '';
    if (!original) return;
    setMensaje({ tipo: 'info', texto: `Leyendo ${original.name}… puede tardar hasta un minuto.` });

    startTransition(async () => {
      let enviar = original;
      if (original.type.startsWith('image/')) {
        try { enviar = await reducirImagen(original); } catch { /* si el navegador no puede, va tal cual */ }
      } else if (original.type !== 'application/pdf') {
        setMensaje({ tipo: 'error', texto: 'Formato no admitido: usa una foto (JPG, PNG, WebP) o un PDF.' });
        return;
      }
      if (enviar.size > MAXIMO_PDF) {
        setMensaje({ tipo: 'error', texto: 'El archivo pesa más de 900 KB. Si es un PDF escaneado, haz una foto de la factura.' });
        return;
      }

      const fd = new FormData();
      fd.set('archivo', enviar);
      const lectura = await leerFacturaProveedor(fd);
      if (!lectura.ok) {
        setMensaje({ tipo: 'error', texto: lectura.error ?? 'No se pudo leer la factura.' });
        return;
      }

      // Se guarda también el original (con la sesión del usuario, como SubidaArchivo).
      // Si falla, no pasa nada: los datos ya están leídos.
      let ruta: string | null = null;
      try {
        const extension = (original.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
        const destino = `ocr/${Date.now()}.${extension}`;
        // El cliente de Supabase del navegador se carga solo aquí (no pesa en la página)
        const { createSupabaseBrowserClient } = await import('@/lib/supabase/client');
        const { error } = await createSupabaseBrowserClient().storage
          .from(BUCKET_GASTOS).upload(destino, original, { contentType: original.type, upsert: false });
        if (!error) ruta = destino;
      } catch { /* sin archivo adjunto */ }

      alLeer(lectura, ruta);
      setMensaje({ tipo: 'ok', texto: '✓ Datos leídos. Revísalos con el documento antes de guardar.' });
    });
  }

  return (
    <div className="rounded-xl bg-surface-container-low p-space-md">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <p className="flex items-center gap-2 font-label-md text-[13px] font-bold text-primary">
          <IconoModuloAsistente width={18} height={18} aria-hidden />
          ¿Tienes la factura? Deja que la IA rellene los campos
        </p>
        <label htmlFor={id}
          className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brand-navy px-4 font-label-md text-[14px] font-bold text-on-primary hover:bg-brand-navy-hover focus-within:ring-[3px] focus-within:ring-brand-teal/30 ${pendiente ? 'pointer-events-none opacity-60' : ''}`}>
          {pendiente ? 'Leyendo…' : 'Leer foto o PDF'}
          <input id={id} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={alElegir} disabled={pendiente} className="sr-only" />
        </label>
      </div>
      {mensaje && (
        <p role={mensaje.tipo === 'error' ? 'alert' : 'status'}
          className={`mt-space-sm flex items-center gap-2 font-body-sm text-[13px] ${mensaje.tipo === 'error' ? 'font-semibold text-error' : mensaje.tipo === 'ok' ? 'font-semibold text-secondary' : 'text-on-surface-variant'}`}>
          {pendiente && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
          {mensaje.tipo === 'error' ? `! ${mensaje.texto}` : mensaje.texto}
        </p>
      )}
      {!mensaje && (
        <p className="mt-1 font-body-sm text-[12px] text-on-surface-variant">Foto o PDF (los PDF, hasta 900 KB). La IA no guarda nada: tú revisas y guardas.</p>
      )}
    </div>
  );
}
