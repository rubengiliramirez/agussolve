/**
 * Linter del CRM (ESLint 9, configuración plana).
 *
 * Usa las reglas oficiales de Next.js («core-web-vitals» + TypeScript) a
 * través de FlatCompat, porque eslint-config-next 15 todavía se publica en
 * el formato antiguo. Se ejecuta con: npm run lint
 */
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
];

export default config;
