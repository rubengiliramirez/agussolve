/**
 * Paleta de los gráficos del panel.
 *
 * Validada con el comprobador de paletas (contraste ≥ 3:1 sobre la tarjeta
 * blanca y separación suficiente para los tipos de daltonismo más comunes
 * entre colores que aparecen juntos). Si cambias un color, vuelve a validar.
 */
export const COLORES_GRAFICO = {
  web: '#0d9c7f', // turquesa de la marca, oscurecido para contraste
  crm: '#256abf', // azul
  perdida: '#e34948',
  resaltado: '#eb6834', // naranja: lo que necesita atención
  apagado: '#c3cbd6', // gris de contexto
  // Rampa ordinal de un solo tono (embudo): de más claro a más oscuro
  rampa: ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'],
} as const;
