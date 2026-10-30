'use client';

import { useId, useState } from 'react';

import { BUCKET_RRHH } from '@/types/rrhh';

const MAXIMO = 10 * 1024 * 1024; // 10 MB, igual que el límite del bucket

interface Props {
  /** Nombre del campo oculto que recibirá la ruta del archivo subido. */
  nombre: string;
  etiqueta: string;
  /**
   * Carpeta de destino. Admite {campo}: se sustituye por el valor de ese
   * campo del mismo formulario en el momento de subir (p. ej. "nominas/{empleado_id}").
   */
  carpeta: string;
  accept: string;
  valorInicial?: string | null;
  ayuda?: string;
  /** Bucket de Storage (por defecto, el de RRHH). */
  bucket?: string;
}

/**
 * Sube el archivo DIRECTAMENTE del navegador a Supabase Storage.
 *
 * No pasa por el servidor del CRM a propósito: las funciones de Vercel no
 * aceptan cuerpos de más de 4,5 MB y una nómina escaneada los supera. Aquí se
 * sube con la sesión del usuario (RLS del bucket decide si puede) y al
 * formulario solo viaja la ruta, en un campo oculto.
 */
export function SubidaArchivo({ nombre, etiqueta, carpeta, accept, valorInicial, ayuda, bucket = BUCKET_RRHH }: Props) {
  const id = useId();
  const [ruta, setRuta] = useState(valorInicial ?? '');
  const [estado, setEstado] = useState<'vacio' | 'subiendo' | 'listo' | 'error'>(valorInicial ? 'listo' : 'vacio');
  const [mensaje, setMensaje] = useState(valorInicial ? 'Archivo actual guardado.' : '');

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    if (archivo.size > MAXIMO) {
      setEstado('error');
      setMensaje('El archivo pesa más de 10 MB.');
      return;
    }

    const formulario = e.target.form;
    let incompleta = false;
    const destino = carpeta.replace(/\{(\w+)\}/g, (_, campo: string) => {
      const valor = (formulario?.elements.namedItem(campo) as HTMLInputElement | null)?.value ?? '';
      if (!valor) incompleta = true;
      return valor;
    });
    if (incompleta) {
      setEstado('error');
      setMensaje('Rellena primero los campos de arriba (por ejemplo, el empleado).');
      e.target.value = '';
      return;
    }

    const extension = (archivo.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const destinoFinal = `${destino}/${Date.now()}.${extension}`;

    setEstado('subiendo');
    setMensaje(`Subiendo ${archivo.name}…`);

    // El cliente de Supabase del navegador se carga solo al subir (no pesa en la página)
    const { createSupabaseBrowserClient } = await import('@/lib/supabase/client');
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.storage
      .from(bucket)
      .upload(destinoFinal, archivo, { contentType: archivo.type, upsert: false });

    if (error) {
      setEstado('error');
      setMensaje(
        error.message.includes('mime')
          ? 'Tipo de archivo no permitido (solo PDF, PNG, JPG o WebP).'
          : `No se pudo subir: ${error.message}`,
      );
      return;
    }

    setRuta(destinoFinal);
    setEstado('listo');
    setMensaje(`${archivo.name} subido.`);
  }

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="font-label-md text-[13px] font-bold text-primary">
        {etiqueta}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={alElegir}
        className="block w-full rounded-lg bg-surface-container-low px-3 py-2 font-body-sm text-[13px] text-on-surface file:mr-3 file:rounded-md file:border-0 file:bg-surface-container-highest file:px-3 file:py-1.5 file:font-bold file:text-primary"
      />
      <input type="hidden" name={nombre} value={ruta} />
      {(mensaje || ayuda) && (
        <p
          role={estado === 'error' ? 'alert' : 'status'}
          className={`font-body-sm text-[12px] ${
            estado === 'error' ? 'font-semibold text-error' : estado === 'listo' ? 'text-secondary' : 'text-on-surface-variant'
          }`}
        >
          {mensaje || ayuda}
        </p>
      )}
    </div>
  );
}
