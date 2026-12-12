/**
 * server/src/services/seguridad.js
 * Validadores de seguridad: DNI peruano, geocerca Lambayeque, enmascaramiento
 */

/**
 * Valida que un DNI peruano sea válido
 * - Exactamente 8 dígitos numéricos
 * - No sean todos iguales (00000000, 99999999, etc.)
 * - No sean secuencias triviales (12345678, 87654321, 01234567)
 * @param {string} dni
 * @returns {boolean}
 */
export function validarDniPeruano(dni) {
  // Debe ser string exactamente de 8 dígitos numéricos
  if (typeof dni !== "string" || !/^\d{8}$/.test(dni)) {
    return false;
  }

  // Rechazar dígitos repetidos
  if (/^(\d)\1{7}$/.test(dni)) {
    return false;
  }

  // Rechazar secuencias triviales ascendentes/descendentes
  const secuenciasTrivialesAscendentes = [
    "01234567",
    "12345678",
    "23456789"
  ];
  
  const secuenciasTrivialesDescendentes = [
    "76543210",
    "87654321",
    "98765432"
  ];

  if (secuenciasTrivialesAscendentes.includes(dni) || secuenciasTrivialesDescendentes.includes(dni)) {
    return false;
  }

  return true;
}

/**
 * Valida que las coordenadas estén dentro de la geocerca de Lambayeque
 * Rectángulo aproximado: lat [-7.25, -5.45], lon [-80.75, -79.10]
 * @param {number} lat
 * @param {number} lon
 * @returns {boolean}
 */
export function validarGeocercaLambayeque(lat, lon) {
  const LAT_MIN = -7.25;
  const LAT_MAX = -5.45;
  const LON_MIN = -80.75;
  const LON_MAX = -79.10;

  if (typeof lat !== "number" || typeof lon !== "number") {
    return false;
  }

  return lat >= LAT_MIN && lat <= LAT_MAX && lon >= LON_MIN && lon <= LON_MAX;
}

/**
 * Enmascara un DNI para vistas públicas
 * Formato: *****123 (últimos 3 dígitos visibles)
 * @param {string} dni
 * @returns {string}
 */
export function enmascararDni(dni) {
  if (!dni || typeof dni !== "string" || dni.length < 3) {
    return "*".repeat(8);
  }
  const ultimos3 = dni.slice(-3);
  return `*${ultimos3}`.padStart(8, "*");
}
