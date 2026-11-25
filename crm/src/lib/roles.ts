import type { RolUsuario } from '@/types/database';

/**
 * Qué roles abren cada módulo. Es la misma matriz que aplican las políticas
 * RLS (migración 014): aquí solo sirve para no enseñar pantallas vacías.
 * Quien decide de verdad qué datos ve cada uno es la base de datos.
 */
export type Modulo = 'oportunidades' | 'ventas' | 'facturacion' | 'web' | 'rrhh' | 'asistente';

export const ROLES_MODULO: Record<Modulo, RolUsuario[]> = {
  oportunidades: ['admin', 'comercial', 'administracion'],
  ventas:        ['admin', 'comercial', 'administracion'],
  facturacion:   ['admin', 'comercial', 'administracion'],
  // Web (DW8): administración solo consulta; RLS no le deja cambiar nada
  web:           ['admin', 'comercial', 'administracion'],
  rrhh:          ['admin', 'comercial', 'administracion', 'rrhh', 'empleado'],
  asistente:     ['admin', 'comercial', 'administracion', 'rrhh', 'empleado'],
};

export const ETIQUETAS_ROL: Record<RolUsuario, string> = {
  admin: 'Administrador',
  comercial: 'Comercial',
  administracion: 'Administración',
  rrhh: 'RRHH',
  empleado: 'Empleado (solo RRHH)',
};

/** Rutas que cualquiera con sesión puede abrir, sea cual sea su rol. */
const RUTAS_COMUNES = ['/perfil', '/nueva-contrasena', '/auth', '/api', '/presupuesto'];

const PREFIJOS: Array<[string, Modulo]> = [
  ['/ventas', 'ventas'],
  ['/facturacion', 'facturacion'],
  ['/web', 'web'],
  ['/rrhh', 'rrhh'],
  ['/asistente', 'asistente'],
];

function empiezaPor(ruta: string, prefijo: string) {
  return ruta === prefijo || ruta.startsWith(`${prefijo}/`);
}

/** Módulo al que pertenece una ruta. Oportunidades es «todo lo demás». */
export function moduloDeRuta(ruta: string): Modulo {
  return PREFIJOS.find(([prefijo]) => empiezaPor(ruta, prefijo))?.[1] ?? 'oportunidades';
}

export function puedeAbrirModulo(rol: RolUsuario, modulo: Modulo): boolean {
  return ROLES_MODULO[modulo].includes(rol);
}

export function puedeAbrirRuta(rol: RolUsuario, ruta: string): boolean {
  if (RUTAS_COMUNES.some((r) => empiezaPor(ruta, r))) return true;
  return puedeAbrirModulo(rol, moduloDeRuta(ruta));
}

/** Pantalla de inicio de cada rol. */
export function inicioDe(rol: RolUsuario): string {
  return puedeAbrirModulo(rol, 'oportunidades') ? '/' : '/rrhh';
}

export function esRolValido(valor: unknown): valor is RolUsuario {
  return typeof valor === 'string' && valor in ETIQUETAS_ROL;
}
