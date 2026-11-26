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

/**
 * Webs públicas de los clientes (/w/…, módulo Web). Es HTML generado por el
 * CRM, sin JavaScript: se prohíbe cualquier script y solo se cargan imágenes
 * del bucket de Supabase. El formulario de contacto solo puede enviar al CRM.
 * Va después de las cabeceras generales: si dos reglas ponen la misma
 * cabecera, gana la última.
 */
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const cabecerasWebPublica = [
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'none'",
      "style-src 'unsafe-inline'",
      `img-src 'self' data: ${supabase}`,
      "form-action 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  },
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
    return [
      { source: '/:path*', headers: cabecerasSeguridad },
      { source: '/w/:path*', headers: cabecerasWebPublica },
    ];
  },
};

export default nextConfig;
