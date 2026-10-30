'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { firmarNomina } from '@/app/actions/rrhh';
import { claseBoton, claseBotonSec } from '@/components/ui';
import { BUCKET_RRHH } from '@/types/rrhh';

interface Props {
  nominaId: string;
  empleadoId: string;
  pdfUrl: string; // enlace temporal al PDF original
  firmante: string;
  periodo: string; // "Septiembre 2026"
}

/**
 * Firma dibujada de la nómina.
 *
 * 1. El trabajador dibuja su firma con el ratón o el dedo.
 * 2. En el navegador se estampa en la última página del PDF (pdf-lib), con
 *    su nombre y la fecha.
 * 3. Se suben la imagen de la firma y el PDF firmado a su carpeta privada.
 * 4. La base de datos registra la hora y quién firmó (no se fía del navegador).
 */
export function FirmaNomina({ nominaId, empleadoId, pdfUrl, firmante, periodo }: Props) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={`${claseBoton} !px-3 !py-1.5 !text-[13px]`}>
        Firmar
      </button>
      {abierto && (
        <DialogoFirma
          onCerrar={() => setAbierto(false)}
          nominaId={nominaId}
          empleadoId={empleadoId}
          pdfUrl={pdfUrl}
          firmante={firmante}
          periodo={periodo}
        />
      )}
    </>
  );
}

function DialogoFirma({
  onCerrar, nominaId, empleadoId, pdfUrl, firmante, periodo,
}: Props & { onCerrar: () => void }) {
  const idTitulo = useId();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dibujando = useRef(false);
  const [hayTrazo, setHayTrazo] = useState(false);
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'error'>('listo');
  const [aviso, setAviso] = useState<string | null>(null);

  // Lienzo nítido en pantallas de alta densidad.
  useEffect(() => {
    const c = lienzo.current;
    if (!c) return;
    const escala = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = Math.round(width * escala);
    c.height = Math.round(height * escala);
    const ctx = c.getContext('2d')!;
    ctx.scale(escala, escala);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#072b4a';
  }, []);

  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && estado !== 'enviando') onCerrar();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [estado, onCerrar]);

  function punto(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function empezar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const ctx = e.currentTarget.getContext('2d')!;
    const { x, y } = punto(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setHayTrazo(true);
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dibujando.current) return;
    const ctx = e.currentTarget.getContext('2d')!;
    const { x, y } = punto(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function borrar() {
    const c = lienzo.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setHayTrazo(false);
  }

  async function confirmar() {
    const c = lienzo.current;
    if (!c || !hayTrazo) return;
    setEstado('enviando');
    setAviso(null);

    try {
      const pngBlob: Blob = await new Promise((ok, ko) =>
        c.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo leer la firma.'))), 'image/png'),
      );
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

      // Estampa la firma en la última página del PDF.
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const original = await fetch(pdfUrl);
      if (!original.ok) throw new Error('No se pudo descargar la nómina. Recarga la página.');
      const pdf = await PDFDocument.load(await original.arrayBuffer(), { ignoreEncryption: true });
      const imagen = await pdf.embedPng(pngBytes);
      const fuente = await pdf.embedFont(StandardFonts.Helvetica);
      const pagina = pdf.getPages()[pdf.getPageCount() - 1];
      const { width } = pagina.getSize();

      const ancho = 150;
      const alto = (imagen.height / imagen.width) * ancho;
      const x = width - ancho - 48;
      const y = 56;
      pagina.drawImage(imagen, { x, y: y + 14, width: ancho, height: alto });
      pagina.drawLine({ start: { x, y: y + 12 }, end: { x: x + ancho, y: y + 12 }, thickness: 0.6, color: rgb(0.45, 0.47, 0.5) });
      const fecha = new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid',
      }).format(new Date());
      pagina.drawText(`Firmado por ${firmante}`, { x, y, size: 8, font: fuente, color: rgb(0.03, 0.17, 0.29) });
      pagina.drawText(`${fecha} · AgusSolve CRM`, { x, y: y - 10, size: 7, font: fuente, color: rgb(0.4, 0.42, 0.45) });

      const pdfFirmado = await pdf.save();

      // El cliente de Supabase del navegador se carga solo al firmar (no pesa en la página)
      const { createSupabaseBrowserClient } = await import('@/lib/supabase/client');
      const supabase = createSupabaseBrowserClient();
      const base = `firmas/${empleadoId}/${nominaId}-${Date.now()}`;
      const subidaFirma = await supabase.storage.from(BUCKET_RRHH)
        .upload(`${base}.png`, pngBlob, { contentType: 'image/png' });
      if (subidaFirma.error) throw new Error(subidaFirma.error.message);

      const subidaPdf = await supabase.storage.from(BUCKET_RRHH)
        .upload(`${base}.pdf`, new Blob([pdfFirmado.slice().buffer as ArrayBuffer], { type: 'application/pdf' }), { contentType: 'application/pdf' });
      if (subidaPdf.error) throw new Error(subidaPdf.error.message);

      const r = await firmarNomina(nominaId, `${base}.png`, `${base}.pdf`);
      if (!r.ok) throw new Error(r.error);
      onCerrar();
    } catch (error) {
      setEstado('error');
      setAviso(error instanceof Error ? error.message : 'No se pudo firmar.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inverse-surface/40 p-space-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        className="my-space-xl w-full max-w-lg rounded-2xl bg-surface-container-lowest p-space-lg text-left shadow-flyout"
      >
        <h2 id={idTitulo} className="font-headline-sm text-headline-sm font-bold text-primary">
          Firmar nómina · {periodo}
        </h2>
        <p className="mt-1 font-body-sm text-[13px] text-on-surface-variant">
          Dibuja tu firma en el recuadro. Se añadirá al PDF con tu nombre y la fecha, y quedará
          registrado que la firmaste.
        </p>

        <canvas
          ref={lienzo}
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={() => { dibujando.current = false; }}
          onPointerLeave={() => { dibujando.current = false; }}
          aria-label="Recuadro para dibujar la firma"
          className="mt-space-md h-44 w-full cursor-crosshair touch-none rounded-xl border-2 border-dashed border-outline-variant bg-surface-container-low"
        />

        {aviso && (
          <p role="alert" className="mt-space-sm rounded-lg bg-error-container px-space-md py-space-sm font-body-sm text-[13px] font-semibold text-on-error-container">
            {aviso}
          </p>
        )}

        <div className="mt-space-md flex flex-wrap items-center justify-between gap-space-sm">
          <button type="button" onClick={borrar} disabled={!hayTrazo || estado === 'enviando'} className="font-label-md text-[13px] font-bold text-secondary hover:underline disabled:opacity-40">
            Borrar y repetir
          </button>
          <div className="flex gap-space-sm">
            <button type="button" onClick={onCerrar} disabled={estado === 'enviando'} className={claseBotonSec}>
              Cancelar
            </button>
            <button type="button" onClick={confirmar} disabled={!hayTrazo || estado === 'enviando'} className={claseBoton}>
              {estado === 'enviando' ? 'Firmando…' : 'Firmar nómina'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
