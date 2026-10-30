/** @type {import('next').NextConfig} */

/**
 * Cabeceras de seguridad para todas las páginas del CRM.
 * - frame-ancestors / X-Frame-Options: nadie puede incrustar el CRM en un
 *   iframe (evita clickjacking sobre botones como "mover a Ganado").
 * - nosniff, Referrer-Policy y Permissions-Policy: valores conservadores.
 */
const cabecerasSeguridad = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Logos de /public servidos al tamaño real en WebP (AVIF dejaba un halo
    // casi invisible en la transparencia del icono: se descarta para no cambiar nada)
    formats: ['image/webp'],
    qualities: [75, 90],
  },
  experimental: {
    // Importa solo los componentes que se usan de las librerías grandes
    // (recharts ya viene en la lista por defecto de Next; aquí queda explícito)
    optimizePackageImports: ['recharts'],
  },
  async headers() {
    return [{ source: '/:path*', headers: cabecerasSeguridad }];
  },
};

export default nextConfig;
