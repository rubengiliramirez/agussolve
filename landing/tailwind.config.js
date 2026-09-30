/**
 * Tailwind de la landing, compilado en el build (npm run build).
 *
 * Antes se cargaba el "Play CDN" de Tailwind, que compila en el navegador de
 * cada visitante: ~300 KB de JavaScript, un parpadeo sin estilos al cargar y
 * un aviso de "no usar en producción" en la consola. Ahora se genera un CSS
 * estático con solo las clases que se usan.
 *
 * Si añades clases nuevas en cualquier .html, el build las recoge solas.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./*.html'],
  theme: {
    extend: {
      colors: {
        // Paleta de DESIGN.md
        tinta:       '#00162c', // titulares
        navy:        '#072b4a', // botón principal, bloques de contraste
        teal:        '#00bfa5', // acento puntual
        'teal-osc':  '#006b5c', // acento sobre fondo claro
        esmeralda:   '#05b084', // estados de éxito
        'esm-tint':  '#e6f8f3', // fondo de chips de éxito
        fondo:       '#faf8ff', // superficie de la marca
        linea:       '#e2e8f0', // bordes de 1px
        err:         '#ba1a1a',
        'err-fondo': '#ffdad6',
        'err-texto': '#93000a',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        marco: '0 1px 2px rgba(15,23,42,.04), 0 12px 32px -12px rgba(7,43,74,.18)',
      },
    },
  },
  plugins: [],
};
