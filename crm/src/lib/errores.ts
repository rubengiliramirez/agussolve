/**
 * Traduce los errores de Supabase a palabras del trabajo diario (ficha 7).
 * Los mensajes que escriben las funciones de la base de datos ya están en
 * castellano y se dejan tal cual.
 */
export function mensajeError(
  error: { code?: string; message: string },
  duplicado = 'Ya existe un registro con esos datos.',
): string {
  if (error.message.includes('row-level security') || error.code === '42501') {
    return error.message.includes('row-level security') ? 'No tienes permiso para hacer esto.' : error.message;
  }
  if (error.code === '23505') return duplicado;
  if (error.code === '23514' || error.code === '23502') return 'Revisa los datos: hay un valor que no es válido.';
  if (error.code === '23503') return 'Falta un dato relacionado o ya no existe.';
  return error.message;
}
