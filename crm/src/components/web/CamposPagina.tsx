import { Campo, claseInput } from '@/components/ui';
import type { PaginaWeb } from '@/types/web';

/** Campos de una página (alta y edición), para FormularioModal. */
export function CamposPagina({ sitioId, direccionWeb, pagina }: { sitioId: string; direccionWeb: string; pagina?: PaginaWeb }) {
  const rutaFija = pagina && (pagina.es_inicio || pagina.tipo !== 'normal');
  const sufijo = pagina?.id ?? 'nueva';
  return (
    <>
      <input type="hidden" name="sitio_id" value={sitioId} />
      {pagina && <input type="hidden" name="id" value={pagina.id} />}
      <Campo etiqueta="Título *" nombre={`titulo-${sufijo}`}>
        <input id={`titulo-${sufijo}`} name="titulo" required maxLength={80} defaultValue={pagina?.titulo} className={claseInput}
          placeholder="Sobre nosotros" aria-describedby={`titulo-ayuda-${sufijo}`} />
        <p id={`titulo-ayuda-${sufijo}`} className="font-body-sm text-[12px] text-on-surface-variant">Es el texto que sale en el menú.</p>
      </Campo>
      {!rutaFija && (
        <Campo etiqueta="Dirección de la página" nombre={`ruta-${sufijo}`}>
          <div className="flex items-center gap-1">
            <span className="shrink-0 font-mono text-[12px] text-on-surface-variant">/w/{direccionWeb}/</span>
            <input id={`ruta-${sufijo}`} name="ruta" maxLength={40} defaultValue={pagina?.ruta} className={claseInput}
              placeholder="sobre-nosotros" aria-describedby={`ruta-ayuda-${sufijo}`} />
          </div>
          <p id={`ruta-ayuda-${sufijo}`} className="font-body-sm text-[12px] text-on-surface-variant">
            Déjala vacía y se calcula sola a partir del título.
          </p>
        </Campo>
      )}
      <label className="flex min-h-11 items-center gap-2 font-body-md text-[14px] text-on-surface">
        <input type="checkbox" name="en_menu" defaultChecked={pagina ? pagina.en_menu : true} className="h-5 w-5" />
        Mostrar en el menú de la web
      </label>
      <details className="rounded-lg bg-surface-container-low p-space-sm">
        <summary className="min-h-11 cursor-pointer content-center font-label-md text-[13px] font-bold text-primary">Para buscadores (opcional)</summary>
        <div className="mt-space-sm space-y-space-md">
          <Campo etiqueta="Título en Google" nombre={`seo_titulo-${sufijo}`}>
            <input id={`seo_titulo-${sufijo}`} name="seo_titulo" maxLength={70} defaultValue={pagina?.seo_titulo ?? ''} className={claseInput} />
          </Campo>
          <Campo etiqueta="Descripción en Google" nombre={`seo_descripcion-${sufijo}`}>
            <textarea id={`seo_descripcion-${sufijo}`} name="seo_descripcion" maxLength={160} rows={2} defaultValue={pagina?.seo_descripcion ?? ''} className={claseInput} />
          </Campo>
        </div>
      </details>
    </>
  );
}
