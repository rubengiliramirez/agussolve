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
  async headers() {
    return [{ source: '/:path*', headers: cabecerasSeguridad }];
  },
};

export default nextConfig;
