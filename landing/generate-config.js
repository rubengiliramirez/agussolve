/**
 * AgusSolve · Generador de config.js para el despliegue estático en Vercel.
 *
 * Un index.html estático no puede leer process.env en el navegador, así que
 * inyectamos las variables en tiempo de build escribiendo un config.js.
 *
 * Vercel > Settings > Build & Development Settings:
 *   Build Command:     node generate-config.js
 *   Output Directory:  .
 */
const fs = require('node:fs');
const path = require('node:path');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error(
    '\n[AgusSolve] Faltan variables de entorno.\n' +
    '  Define SUPABASE_URL y SUPABASE_ANON_KEY en Vercel > Settings > Environment Variables.\n'
  );
  process.exit(1);
}

const contenido =
  '/* Generado automáticamente en build. No editar a mano. */\n' +
  'window.AGUSSOLVE_CONFIG = ' +
  JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key }, null, 2) +
  ';\n';

fs.writeFileSync(path.join(__dirname, 'config.js'), contenido, 'utf8');
console.log('[AgusSolve] config.js generado correctamente para', url);
