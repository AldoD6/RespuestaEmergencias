/**
 * web/src/lib/fechas.ts
 * Formateadores de fecha y hora en zona horaria Perú (America/Lima)
 */

/**
 * Formatea fecha corta: "11/12/2026"
 */
export function formatearFechaCorta(fecha: Date | string): string {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '';

  const opciones: Intl.DateTimeFormatOptions = {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  };

  return new Intl.DateTimeFormat('es-PE', opciones).format(d);
}

/**
 * Formatea fecha y hora: "11/12/2026, 14:32"
 */
export function formatearFechaYHora(fecha: Date | string): string {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '';

  const opciones: Intl.DateTimeFormatOptions = {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  };

  return new Intl.DateTimeFormat('es-PE', opciones).format(d);
}

/**
 * Formatea fecha completa: "11 de diciembre de 2026, 14:32:45"
 */
export function formatearFechaCompleta(fecha: Date | string): string {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '';

  const opciones: Intl.DateTimeFormatOptions = {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  };

  return new Intl.DateTimeFormat('es-PE', opciones).format(d);
}

/**
 * Calcula tiempo relativo (ej: "hace 2 horas", "hace 3 días")
 * Formato amigable para tarjetas y listas
 */
export function formatearTiempoRelativo(fecha: Date | string): string {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '';

  // Convertir a zona horaria Perú para cálculo correcto
  const ahora = new Date();
  const diff = ahora.getTime() - d.getTime();
  const segundos = Math.floor(diff / 1000);
  const minutos = Math.floor(segundos / 60);
  const horas = Math.floor(minutos / 60);
  const días = Math.floor(horas / 24);

  if (segundos < 60) return 'justo ahora';
  if (minutos < 60) return `hace ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
  if (horas < 24) return `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  if (días < 7) return `hace ${días} ${días === 1 ? 'día' : 'días'}`;

  // Para fechas más antiguas, mostrar fecha corta
  return `${formatearFechaCorta(d)}`;
}

/**
 * Obtiene etiqueta de zona horaria sutil para EDAN
 */
export function etiquetaZonaHoraria(): string {
  return 'PET';
}
