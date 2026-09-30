/**
 * AgusSolve · Build de la landing estática.
 *
 * Vercel lo ejecuta con `npm run build` y publica la carpeta `dist/`.
 * En local: `npm install` y `npm run dev` (compila y sirve en :3000).
 *
 * Pasos:
 *   1. config.js      ← SUPABASE_URL y SUPABASE_ANON_KEY (variables de entorno)
 *   2. estilos.css    ← Tailwind compilado (solo las clases que se usan)
 *   3. vendor/        ← supabase-js 2.45.4 desde node_modules (sin CDN)
 *   4. HTML           ← datos de datos-empresa.json + CSP con los hashes de
 *                        los <script> en línea
 *   5. img/, fonts/, robots.txt, sitemap.xml → copia tal cual
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RAIZ = __dirname;
const DIST = path.join(RAIZ, 'dist');
const enVercel = Boolean(process.env.VERCEL);

function log(msg) { console.log(`[AgusSolve] ${msg}`); }

// ---------------------------------------------------------------- 0. limpiar
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'vendor'), { recursive: true });

// ---------------------------------------------------------------- 1. config.js
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;

if (!url || !key) {
  const aviso =
    'Faltan variables de entorno SUPABASE_URL y SUPABASE_ANON_KEY.\n' +
    '  En Vercel: Settings → Environment Variables (sin prefijo NEXT_PUBLIC_).';
  if (enVercel) {
    // En producción, mejor fallar que publicar un formulario que no envía.
    console.error(`\n[AgusSolve] ${aviso}\n`);
    process.exit(1);
  }
  log(`AVISO: ${aviso}\n  En local se genera un config.js de ejemplo: el formulario no enviará.`);
}

fs.writeFileSync(
  path.join(DIST, 'config.js'),
  '/* Generado automáticamente en build. No editar a mano. */\n' +
    'window.AGUSSOLVE_CONFIG = ' +
    JSON.stringify(
      { SUPABASE_URL: url || 'https://TU_PROYECTO.supabase.co', SUPABASE_ANON_KEY: key || 'TU_ANON_KEY' },
      null,
      2,
    ) +
    ';\n',
);
log('config.js generado');

// ---------------------------------------------------------------- 2. Tailwind
execFileSync(
  process.execPath,
  [
    require.resolve('tailwindcss/lib/cli.js'),
    '-c', path.join(RAIZ, 'tailwind.config.js'),
    '-i', path.join(RAIZ, 'src', 'estilos.css'),
    '-o', path.join(DIST, 'estilos.css'),
    '--minify',
  ],
  { stdio: 'inherit', cwd: RAIZ },
);
log('estilos.css compilado');

// ---------------------------------------------------------------- 3. supabase-js
// Se copia la carpeta UMD entera: además de supabase.js trae un trozo
// (NNN.supabase.js) que la librería carga bajo demanda.
const carpetaUmd = path.join(
  path.dirname(require.resolve('@supabase/supabase-js/package.json')),
  'dist', 'umd',
);
fs.cpSync(carpetaUmd, path.join(DIST, 'vendor'), { recursive: true });
log(`supabase-js ${require('@supabase/supabase-js/package.json').version} copiado a vendor/`);

// ---------------------------------------------------------------- 4. HTML
const datos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'datos-empresa.json'), 'utf8'));
const pendientes = new Set();

const ETIQUETAS = {
  'empresa.razon_social': 'razón social',
  'empresa.nif': 'NIF',
  'empresa.domicilio': 'domicilio',
  'empresa.email': 'email de contacto',
  'empresa.telefono': 'teléfono',
  'empresa.registro_mercantil': 'datos del Registro Mercantil',
};

function valor(ruta) {
  return ruta.split('.').reduce((obj, k) => (obj == null ? undefined : obj[k]), datos);
}

function escapar(texto) {
  return String(texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function procesarHtml(html) {
  // Bloques opcionales: <!--si:email--> … <!--/si:email--> desaparecen si el dato está vacío.
  html = html.replace(/<!--si:(\w+)-->([\s\S]*?)<!--\/si:\1-->/g, (_, campo, dentro) =>
    String(datos.empresa[campo] ?? '').trim() ? dentro : '',
  );

  // {{empresa.campo}} y {{sitio.url}}
  html = html.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, ruta) => {
    const v = valor(ruta);
    if (v === undefined || String(v).trim() === '') {
      pendientes.add(ruta);
      return `<span class="pendiente">[pendiente: ${ETIQUETAS[ruta] ?? ruta}]</span>`;
    }
    return escapar(v);
  });

  // Content-Security-Policy con el hash de cada <script> en línea. Si alguien
  // edita el script del formulario, el hash se recalcula solo en el siguiente
  // build. Cualquier script inyectado que no esté aquí, el navegador lo bloquea.
  const hashes = [];
  html.replace(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g, (_, codigo) => {
    hashes.push(`'sha256-${crypto.createHash('sha256').update(codigo, 'utf8').digest('base64')}'`);
    return '';
  });

  const origenSupabase = url ? new URL(url).origin : 'https://*.supabase.co';
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    `connect-src 'self' ${origenSupabase}`,
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ');

  return html.replace(
    '<meta charset="utf-8"/>',
    `<meta charset="utf-8"/>\n<meta http-equiv="Content-Security-Policy" content="${csp}"/>`,
  );
}

const paginas = fs.readdirSync(RAIZ).filter((f) => f.endsWith('.html'));
for (const pagina of paginas) {
  const html = fs.readFileSync(path.join(RAIZ, pagina), 'utf8');
  fs.writeFileSync(path.join(DIST, pagina), procesarHtml(html));
}
log(`${paginas.length} páginas HTML: ${paginas.join(', ')}`);

if (pendientes.size) {
  log(`AVISO: faltan datos en datos-empresa.json → ${[...pendientes].join(', ')}`);
}

// ---------------------------------------------------------------- 5. estáticos
for (const carpeta of ['img', 'fonts']) {
  fs.cpSync(path.join(RAIZ, carpeta), path.join(DIST, carpeta), { recursive: true });
}
for (const archivo of ['robots.txt', 'sitemap.xml']) {
  const texto = fs.readFileSync(path.join(RAIZ, archivo), 'utf8').replace(/\{\{\s*sitio\.url\s*\}\}/g, datos.sitio.url);
  fs.writeFileSync(path.join(DIST, archivo), texto);
}

log('Listo → dist/');
