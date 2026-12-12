// Detección inteligente del distrito por coordenadas GPS
// Usa primero Nominatim (si está disponible) como fallback Haversine al centroide más cercano

import { type Distrito } from '../types/dominio';

/** Centroides geográficos reales (aproximados) de los 7 distritos */
const CENTROIDES_DISTRITOS: Record<Distrito, { lat: number; lon: number }> = {
  'Chiclayo': { lat: -6.7646, lon: -79.5401 },
  'Lambayeque': { lat: -6.3869, lon: -79.2050 },
  'Mochumí': { lat: -6.2531, lon: -79.6264 },
  'Túcume': { lat: -6.3369, lon: -79.5892 },
  'Íllimo': { lat: -6.3703, lon: -79.5156 },
  'Pacora': { lat: -6.3414, lon: -79.3928 },
  'Jayanca': { lat: -6.0531, lon: -79.3889 },
};

const DISTRITOS_LISTA: Distrito[] = ['Chiclayo', 'Lambayeque', 'Mochumí', 'Túcume', 'Íllimo', 'Pacora', 'Jayanca'];

/**
 * Calcula la distancia Haversine entre dos puntos en metros.
 */
function distanciaHaversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Radio de la Tierra en metros
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Normaliza un nombre de distrito (elimina tildes, espacios, mayúsculas).
 */
function normalizarNombre(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Detecta automáticamente el distrito por coordenadas GPS.
 * 
 * 1. Intenta usar Nominatim para obtener el nombre del lugar
 * 2. Si Nominatim no está disponible o no devuelve un resultado válido,
 *    calcula la distancia Haversine al centroide de cada distrito y elige el más cercano.
 * 
 * @param lat Latitud (grados decimales)
 * @param lon Longitud (grados decimales)
 * @returns Objeto con { distrito, metodo, distancia (si Haversine), nombreNominatim (si se usó) }
 */
export async function detectarDistritoAutomatico(
  lat: number,
  lon: number
): Promise<{ 
  distrito: Distrito; 
  metodo: 'nominatim' | 'haversine'; 
  distancia?: number;
  nombreNominatim?: string;
  /** Calle y urbanización del punto, para autocompletar "Punto de Referencia" (solo con Nominatim). */
  referenciaSugerida?: string;
}> {
  let referenciaSugerida: string | undefined;

  // 1. Intenta Nominatim (sin cabeceras personalizadas: así el navegador no hace preflight CORS;
  //    el límite de tiempo evita que una red lenta retrase la detección).
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&accept-language=es&zoom=18&lat=${lat}&lon=${lon}`,
      { signal: AbortSignal.timeout(6000) }
    );

    if (response.ok) {
      const data = await response.json() as { name?: string; address?: Record<string, string> };
      const address = data.address || {};

      const calle = address.road || address.pedestrian || address.footway || address.path;
      const zona = address.neighbourhood || address.suburb || address.hamlet;
      referenciaSugerida = [calle, zona].filter(Boolean).join(', ') || data.name || undefined;

      // Busca entre los campos relevantes de Nominatim
      const candidatos = [
        address.city_district,
        address.town,
        address.village,
        address.municipality,
        address.city,
        address.county,
      ].filter(Boolean) as string[];

      const nombreNormalizadoNominatim = candidatos.map(c => normalizarNombre(c));

      for (const distrito of DISTRITOS_LISTA) {
        const distritNormalizado = normalizarNombre(distrito);
        if (nombreNormalizadoNominatim.some(n => n.includes(distritNormalizado) || distritNormalizado.includes(n))) {
          return { distrito, metodo: 'nominatim', nombreNominatim: candidatos[0], referenciaSugerida };
        }
      }
    }
  } catch (err) {
    console.warn('Nominatim no disponible, usando Haversine como fallback:', err);
  }

  // 2. Fallback: Haversine al centroide más cercano
  let distriteMasCercano: Distrito = 'Chiclayo';
  let distanciaMenor = Infinity;

  for (const distrito of DISTRITOS_LISTA) {
    const centroide = CENTROIDES_DISTRITOS[distrito];
    const dist = distanciaHaversine(lat, lon, centroide.lat, centroide.lon);

    if (dist < distanciaMenor) {
      distanciaMenor = dist;
      distriteMasCercano = distrito;
    }
  }

  return { 
    distrito: distriteMasCercano, 
    metodo: 'haversine', 
    distancia: distanciaMenor,
    referenciaSugerida
  };
}

/** Centro aproximado de un distrito, para encuadrar el mini-mapa. */
export function centroDeDistrito(distrito: Distrito): [number, number] {
  const { lat, lon } = CENTROIDES_DISTRITOS[distrito];
  return [lat, lon];
}

/**
 * Espejo de `validarGeocercaLambayeque` del servidor (server/src/services/seguridad.js):
 * fuera de este rectángulo POST /api/incidentes responde 400. Sirve para avisar antes de enviar.
 */
export function dentroDelCorredor(lat: number, lon: number): boolean {
  return lat >= -7.25 && lat <= -5.45 && lon >= -80.75 && lon <= -79.1;
}

/**
 * Variante síncrona: solo usa Haversine (útil para modo offline).
 */
export function detectarDistritoSync(lat: number, lon: number): { 
  distrito: Distrito; 
  distancia: number; 
} {
  let distriteMasCercano: Distrito = 'Chiclayo';
  let distanciaMenor = Infinity;

  for (const distrito of DISTRITOS_LISTA) {
    const centroide = CENTROIDES_DISTRITOS[distrito];
    const dist = distanciaHaversine(lat, lon, centroide.lat, centroide.lon);

    if (dist < distanciaMenor) {
      distanciaMenor = dist;
      distriteMasCercano = distrito;
    }
  }

  return { distrito: distriteMasCercano, distancia: distanciaMenor };
}
