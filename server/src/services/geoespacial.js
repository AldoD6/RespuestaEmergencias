/**
 * Servicio geoespacial puro para calculos de distancia y proximidad
 * Implementacion matematica pura sin dependencias externas
 */

const RADIO_TIERRA_METROS = 6371000; // Radio promedio de la Tierra en metros

/**
 * Lee una coordenada con fallback defensivo
 * Intenta leer desde lat/lng, luego gpsLat/gpsLon, luego latitud/longitud
 * @param {Object} obj - Objeto que contiene coordenadas
 * @param {string} tipo - 'lat' o 'lng'
 * @returns {number} Coordenada como numero, NaN si no es valida
 */
function leerCoordenada(obj, tipo) {
  if (!obj || typeof obj !== 'object') return NaN;
  
  let valor;
  
  if (tipo === 'lat') {
    valor = obj.lat ?? obj.gpsLat ?? obj.latitud;
  } else if (tipo === 'lng') {
    valor = obj.lng ?? obj.gpsLon ?? obj.longitud;
  }
  
  // Convertir a numero y validar
  const num = Number(valor);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Calcula distancia entre dos puntos geograficos usando formula Haversine
 * @param {number} lat1 - Latitud punto 1 (grados decimales)
 * @param {number} lng1 - Longitud punto 1 (grados decimales)
 * @param {number} lat2 - Latitud punto 2 (grados decimales)
 * @param {number} lng2 - Longitud punto 2 (grados decimales)
 * @returns {number} Distancia en metros (redondeada al entero mas cercano)
 */
export function calcularDistanciaMetros(lat1, lng1, lat2, lng2) {
  // Validar todas las coordenadas
  if (!Number.isFinite(lat1) || !Number.isFinite(lng1) || 
      !Number.isFinite(lat2) || !Number.isFinite(lng2)) {
    throw new Error(`Coordenadas invalidas: (${lat1},${lng1}) a (${lat2},${lng2})`);
  }
  
  const toRad = (grados) => (grados * Math.PI) / 180;
  
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  return Math.round(RADIO_TIERRA_METROS * c);
}

/**
 * Busca infraestructura critica cercana a un punto, clasificando por distancia
 * @param {number} lat - Latitud del punto de referencia
 * @param {number} lng - Longitud del punto de referencia
 * @param {Array} infraestructuras - Lista de objetos infraestructura con {lat, lng, tipo, nombre, poblacionServida, pesoCriticidad}
 * @param {number} radioPrincipalM - Radio principal para zona critica (default 500m)
 * @param {number} radioSecundarioM - Radio secundario para zona de influencia (default 1500m)
 * @returns {Object} {resultados: [], resumenServicios: {}}
 */
export function buscarInfraestructuraCercana(
  lat,
  lng,
  infraestructuras,
  radioPrincipalM = 500,
  radioSecundarioM = 1500
) {
  // Validar coordenadas de entrada
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { resultados: [], resumenServicios: {} };
  }

  const resultados = [];
  let serviciosAfectados = new Set();
  let poblacionTotalAfectada = 0;
  
  for (const infra of infraestructuras) {
    if (!infra) continue;
    
    // Leer coordenadas con fallback defensivo
    const infraLat = leerCoordenada(infra, 'lat');
    const infraLng = leerCoordenada(infra, 'lng');
    
    // Saltar si las coordenadas no son validas
    if (!Number.isFinite(infraLat) || !Number.isFinite(infraLng)) {
      continue;
    }
    
    const distancia = calcularDistanciaMetros(lat, lng, infraLat, infraLng);
    
    if (distancia <= radioSecundarioM) {
      let zona;
      if (distancia <= radioPrincipalM) {
        zona = 'ZONA_CRITICA';
      } else {
        zona = 'ZONA_INFLUENCIA';
      }
      
      resultados.push({
        ...infra,
        lat: infraLat,
        lng: infraLng,
        distanciaMetros: distancia,
        zona,
        pesoZona: zona === 'ZONA_CRITICA' ? 2 : 1
      });
      
      // Agregar al resumen de servicios afectados
      serviciosAfectados.add(infra.tipo);
      if (distancia <= radioPrincipalM) {
        poblacionTotalAfectada += Math.floor(infra.poblacionServida * 0.7);
      } else {
        poblacionTotalAfectada += Math.floor(infra.poblacionServida * 0.3);
      }
    }
  }
  
  // Ordenar por distancia mas cercana primero
  resultados.sort((a, b) => a.distanciaMetros - b.distanciaMetros);
  
  // Generar resumen consolidado
  const resumenServicios = {
    serviciosAfectados: Array.from(serviciosAfectados),
    poblacionTotalAfectada,
    infraestructurasEnZonaCritica: resultados.filter(r => r.zona === 'ZONA_CRITICA').length,
    infraestructurasEnZonaInfluencia: resultados.filter(r => r.zona === 'ZONA_INFLUENCIA').length,
    distanciaMasCercana: resultados.length > 0 ? resultados[0].distanciaMetros : null
  };
  
  return {
    resultados,
    resumenServicios
  };
}

/**
 * Busca incidentes duplicados dentro del radio de deduplicacion
 * @param {number} lat - Latitud del nuevo reporte
 * @param {number} lng - Longitud del nuevo reporte
 * @param {string} tipoInfraestructura - Tipo de infraestructura del reporte
 * @param {Array} incidentesActivos - Lista de incidentes activos
 * @param {number} radioDeduplicacionM - Radio para considerar duplicacion (default 50m)
 * @returns {Object|null} Incidente duplicado o null
 */
export function buscarIncidenteDuplicado(
  lat,
  lng,
  tipoInfraestructura,
  incidentesActivos,
  radioDeduplicacionM = 50
) {
  // Validar coordenadas de entrada
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const estadosActivos = ['REPORTADO', 'EN_EVALUACION', 'APROBADO_PLAN'];
  
  for (const incidente of incidentesActivos) {
    if (!estadosActivos.includes(incidente.estado) || incidente.tipoInfraestructura !== tipoInfraestructura) {
      continue;
    }
    
    // Leer coordenadas con fallback defensivo
    const incidenteLat = leerCoordenada(incidente, 'lat');
    const incidenteLng = leerCoordenada(incidente, 'lng');
    
    if (!Number.isFinite(incidenteLat) || !Number.isFinite(incidenteLng)) {
      continue;
    }
    
    const distancia = calcularDistanciaMetros(lat, lng, incidenteLat, incidenteLng);
    
    if (distancia <= radioDeduplicacionM) {
      return {
        ...incidente,
        distanciaMetros: distancia,
        duplicadoExacto: distancia < 10
      };
    }
  }
  
  return null;
}

/**
 * Calcula el centro geografico de un conjunto de puntos
 * @param {Array} puntos - Array de objetos con {lat, lng}
 * @returns {Object} Coordenadas del centro {lat, lng}
 */
export function calcularCentroGeografico(puntos) {
  if (!puntos || puntos.length === 0) return { lat: 0, lng: 0 };
  if (puntos.length === 1) {
    const lat = leerCoordenada(puntos[0], 'lat');
    const lng = leerCoordenada(puntos[0], 'lng');
    return { lat, lng };
  }
  
  // Convertir a coordenadas cartesianas para calculo del centro
  const cartesianas = puntos
    .map(p => {
      const lat = leerCoordenada(p, 'lat');
      const lng = leerCoordenada(p, 'lng');
      
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      
      const latRad = lat * Math.PI / 180;
      const lngRad = lng * Math.PI / 180;
      
      return {
        x: Math.cos(latRad) * Math.cos(lngRad),
        y: Math.cos(latRad) * Math.sin(lngRad),
        z: Math.sin(latRad)
      };
    })
    .filter(c => c !== null);
  
  if (cartesianas.length === 0) return { lat: 0, lng: 0 };
  
  // Promedio de coordenadas cartesianas
  const centro = {
    x: cartesianas.reduce((sum, c) => sum + c.x, 0) / cartesianas.length,
    y: cartesianas.reduce((sum, c) => sum + c.y, 0) / cartesianas.length,
    z: cartesianas.reduce((sum, c) => sum + c.z, 0) / cartesianas.length
  };
  
  // Convertir de vuelta a coordenadas geograficas
  const centroLng = Math.atan2(centro.y, centro.x);
  const centroHyp = Math.sqrt(centro.x * centro.x + centro.y * centro.y);
  const centroLat = Math.atan2(centro.z, centroHyp);
  
  return {
    lat: centroLat * 180 / Math.PI,
    lng: centroLng * 180 / Math.PI
  };
}
