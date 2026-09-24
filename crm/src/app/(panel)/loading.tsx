/**
 * Esqueleto de carga del área privada.
 *
 * Next.js lo muestra EN CUANTO pulsas un enlace, sin esperar al servidor.
 * Sin este archivo la pantalla se queda congelada en la página anterior
 * hasta que llegan los datos, y parece que el clic no ha funcionado.
 *
 * Además habilita el prefetch: al pasar el ratón por encima de un enlace,
 * Next se adelanta y precarga la ruta.
 */
export default function Cargando() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>

      {/* Cabecera */}
      <div className="mb-space-lg">
        <div className="h-3 w-32 rounded bg-surface-container-high" />
        <div className="mt-space-sm h-9 w-64 rounded-lg bg-surface-container-high" />
      </div>

      {/* Fila de métricas */}
      <div className="mb-space-xl grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1">
            <div className="h-7 w-24 rounded bg-surface-container-high" />
            <div className="mt-space-sm h-3 w-32 rounded bg-surface-container" />
          </div>
        ))}
      </div>

      {/* Contenido */}
      <div className="grid grid-cols-1 gap-space-md md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="rounded-xl bg-surface-container-lowest p-space-md shadow-tier-1">
            <div className="flex items-center gap-space-sm">
              <div className="h-10 w-10 shrink-0 rounded-full bg-surface-container-high" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded bg-surface-container-high" />
                <div className="h-3 w-1/2 rounded bg-surface-container" />
              </div>
            </div>
            <div className="mt-space-md space-y-2 border-t border-surface-container-high/60 pt-space-sm">
              <div className="h-3 w-2/3 rounded bg-surface-container" />
              <div className="h-3 w-1/2 rounded bg-surface-container" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
