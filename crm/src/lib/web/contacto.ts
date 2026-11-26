/**
 * Lo que ve el visitante encima del formulario tras enviarlo (fase 6).
 * /api/web/contacto redirige a la página con ?contacto=<código>.
 */
const AVISOS: Record<string, { tipo: 'ok' | 'error'; texto: string }> = {
  ok: { tipo: 'ok', texto: 'Mensaje enviado. Gracias: te responderemos lo antes posible.' },
  datos: { tipo: 'error', texto: 'Revisa el formulario: el nombre, un correo completo y el mensaje son obligatorios.' },
  privacidad: { tipo: 'error', texto: 'Para enviar el mensaje hay que aceptar la política de privacidad.' },
  limite: { tipo: 'error', texto: 'Has enviado varios mensajes seguidos. Prueba otra vez dentro de una hora o llámanos.' },
  lleno: { tipo: 'error', texto: 'Hoy hemos recibido muchos mensajes. Prueba mañana o llámanos.' },
  error: { tipo: 'error', texto: 'No se ha podido enviar el mensaje. Prueba otra vez dentro de un momento.' },
};

export function avisoContacto(codigo: string | null | undefined) {
  return codigo ? AVISOS[codigo] : undefined;
}
