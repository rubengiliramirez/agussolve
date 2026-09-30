import type { Config } from 'tailwindcss';

/**
 * AgusSolve · Design System
 * -------------------------------------------------------------------------
 * Traducción 1:1 del frontmatter de DESIGN.md a tokens de Tailwind, de modo
 * que las clases usadas en el prototipo `crm.html` (bg-surface-container-low,
 * text-on-surface-variant, p-space-md, text-title-md…) funcionen sin tocar
 * el marcado.
 *
 * Además se exponen los alias de marca descritos en la prosa de DESIGN.md
 * (`brand-navy`, `brand-teal`, `brand-emerald`) para los componentes nuevos.
 */
const config: Config = {
  darkMode: 'class',
  // Los estilos hover: solo se aplican en dispositivos con ratón. En móvil,
  // un toque no deja "pegado" el hover (p. ej. la barra lateral abierta).
  future: { hoverOnlyWhenSupported: true },
  // Incluye src/types: ahí viven las clases de color de las fases del
  // pipeline (COLUMNAS_PIPELINE). Si Tailwind no escanea ese archivo, no
  // genera esas clases y los puntos, chips y barras salen sin color.
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/types/**/*.{ts,tsx}',
    './src/lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // --- Tokens del sistema (DESIGN.md > frontmatter) ------------------
        surface: '#faf8ff',
        'surface-dim': '#d2d9f4',
        'surface-bright': '#faf8ff',
        'surface-container-lowest': '#ffffff',
        'surface-container-low': '#f2f3ff',
        'surface-container': '#eaedff',
        'surface-container-high': '#e2e7ff',
        'surface-container-highest': '#dae2fd',
        'surface-variant': '#dae2fd',
        'surface-tint': '#436082',
        'on-surface': '#131b2e',
        'on-surface-variant': '#43474e',
        'inverse-surface': '#283044',
        'inverse-on-surface': '#eef0ff',
        outline: '#73777e',
        'outline-variant': '#c3c6ce',

        primary: '#00162c',
        'on-primary': '#ffffff',
        'primary-container': '#072b4a',
        'on-primary-container': '#7693b7',
        'inverse-primary': '#abc9f0',
        'primary-fixed': '#d1e4ff',
        'primary-fixed-dim': '#abc9f0',
        'on-primary-fixed': '#001d36',
        'on-primary-fixed-variant': '#2b4969',

        secondary: '#006b5c',
        'on-secondary': '#ffffff',
        'secondary-container': '#68fadd',
        'on-secondary-container': '#007261',
        'secondary-fixed': '#68fadd',
        'secondary-fixed-dim': '#44ddc1',
        'on-secondary-fixed': '#00201a',
        'on-secondary-fixed-variant': '#005145',

        tertiary: '#001910',
        'on-tertiary': '#ffffff',
        'tertiary-container': '#003022',
        'on-tertiary-container': '#00a47b',
        'tertiary-fixed': '#74fac9',
        'tertiary-fixed-dim': '#54ddae',
        'on-tertiary-fixed': '#002116',
        'on-tertiary-fixed-variant': '#00513b',

        error: '#ba1a1a',
        'on-error': '#ffffff',
        'error-container': '#ffdad6',
        'on-error-container': '#93000a',

        background: '#faf8ff',
        'on-background': '#131b2e',

        // --- Alias de marca (DESIGN.md > sección "Colors") -----------------
        'brand-navy': '#072b4a',
        'brand-navy-hover': '#0b3a63',
        'brand-teal': '#00bfa5',
        'brand-emerald': '#05b084',
        'brand-emerald-tint': '#e6f8f3',
        'brand-slate': '#64748b',
      },

      fontFamily: {
        sans: ['var(--font-jakarta)', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        'display-lg': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'display-lg-mobile': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'headline-lg': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'headline-lg-mobile': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'headline-md': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'headline-sm': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'title-md': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'body-lg': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'body-md': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'body-sm': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'label-md': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
        'label-sm': ['var(--font-jakarta)', 'Plus Jakarta Sans', 'sans-serif'],
      },

      fontSize: {
        'display-lg': ['56px', { lineHeight: '64px', letterSpacing: '-0.02em', fontWeight: '800' }],
        'display-lg-mobile': ['36px', { lineHeight: '44px', letterSpacing: '-0.01em', fontWeight: '800' }],
        'headline-lg': ['40px', { lineHeight: '48px', letterSpacing: '-0.02em', fontWeight: '700' }],
        'headline-lg-mobile': ['28px', { lineHeight: '36px', letterSpacing: '-0.01em', fontWeight: '700' }],
        'headline-md': ['28px', { lineHeight: '36px', letterSpacing: '-0.01em', fontWeight: '700' }],
        'headline-sm': ['20px', { lineHeight: '28px', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '24px', fontWeight: '600' }],
        'body-lg': ['18px', { lineHeight: '28px', fontWeight: '400' }],
        'body-md': ['15px', { lineHeight: '24px', fontWeight: '400' }],
        'body-sm': ['13px', { lineHeight: '20px', fontWeight: '400' }],
        'label-md': ['14px', { lineHeight: '20px', letterSpacing: '0.01em', fontWeight: '600' }],
        'label-sm': ['11px', { lineHeight: '16px', letterSpacing: '0.08em', fontWeight: '700' }],
      },

      borderRadius: {
        sm: '0.25rem',
        DEFAULT: '0.5rem',
        md: '0.75rem',
        lg: '0.5rem',
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.5rem',
        full: '9999px',
      },

      spacing: {
        gutter: '1.5rem',
        'gutter-mobile': '1rem',
        margin: '3rem',
        'margin-mobile': '1.25rem',
        'space-xs': '0.25rem',
        'space-sm': '0.5rem',
        'space-md': '1rem',
        'space-lg': '1.5rem',
        'space-xl': '2.5rem',
      },

      // Elevación según DESIGN.md > "Elevation & Depth"
      boxShadow: {
        'tier-1': '0 1px 3px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.03)',
        'tier-2': '0 10px 25px -5px rgba(7, 43, 74, 0.08), 0 8px 10px -6px rgba(7, 43, 74, 0.04)',
        flyout: '0 20px 35px -5px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(226, 232, 240, 0.8)',
      },

      maxWidth: {
        canvas: '1280px',
      },
    },
  },
  plugins: [],
};

export default config;
