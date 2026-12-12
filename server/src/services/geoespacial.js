/**
 * Servicio geoespacial puro para cálculos de distancia y proximidad
 * Implementación matemática pura sin dependencias externas
 */

const RADIO_TIERRA_METROS = 6371000; // Radio promedio de la Tierra en metros

/**
 * Calcula distancia entre dos puntos geográficos usando fórmula Haversine
 * @param {number} lat1 - Latitud punto 1 (grados decimales)
 * @param {number} lng1 - Longitud punto 1 (grados decimales)
 * @param {number} lat2 - Latitud punto 2 (grados decimales)
 * @param {number} lng2 - Longitud punto 2 (grados decimales)
 * @returns {number} Distancia en metros (redondeada al entero más cercano)
 */
export function calcularDistanciaMetros(lat1, lng1, lat2, lng2) {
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
 * Busca infraestructura crítica cercana a un punto, clasificando por distancia
 * @param {number} lat - Latitud del punto de referencia
 * @param {number} lng - Longitud del punto de referencia
 * @param {Array} infraestructuras - Lista de objetos infraestructura con {lat, lng, tipo, nombre, poblacionServida, pesoCriticidad}
 * @param {number} radioPrincipalM - Radio principal para zona crítica (default 500m)
 * @param {number} radioSecundarioM - Radio secundario para zona de influencia (default 1500m)
 * @returns {Array} Lista ordenada por distancia con etiqueta de zona y resumen de servicios afectados
 */
export function buscarInfraestructuraCercana(
  lat,
  lng,
  infraestructuras,
  radioPrincipalM = 500,
  radioSecundarioM = 1500
) {
  const resultados = [];
  let serviciosAfectados = new Set();
  let poblacionTotalAfectada = 0;
  
  for (const infra of infraestructuras) {
    if (!infra.activo) continue;
    
    const distancia = calcularDistanciaMetros(lat, lng, infra.lat, infra.lng);
    
    if (distancia <= radioSecundarioM) {
      let zona;
      if (distancia <= radioPrincipalM) {
        zona = 'ZONA_CRITICA';
      } else {
        zona = 'ZONA_INFLUENCIA';
      }
      
      resultados.push({
        ...infra,
        distanciaMetros: distancia,
        zona,
        pesoZona: zona === 'ZONA_CRITICA' ? 2 : 1
      });
      
      // Agregar al resumen de servicios afectados
      serviciosAfectados.add(infra.tipo);
      if (distancia <= radioPrincipalM) {
        poblacionTotalAfectada += Math.floor(infra.poblacionServida * 0.7); // 70% afectado en zona crítica
      } else {
        poblacionTotalAfectada += Math.floor(infra.poblacionServida * 0.3); // 30% afectado en zona de influencia
      }
    }
  }
  
  // Ordenar por distancia más cercana primero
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
 * Busca incidentes duplicados dentro del radio de deduplicación
 * @param {number} lat - Latitud del nuevo reporte
 * @param {number} lng - Longitud del nuevo reporte
 * @param {string} tipoInfraestructura - Tipo de infraestructura del reporte
 * @param {Array} incidentesActivos - Lista de incidentes activos con {id, lat, lng, tipoInfraestructura, estado}
 * @param {number} radioDeduplicacionM - Radio para considerar duplicación (default 50m)
 * @returns {Object|null} Incidente duplicado encontrado o null si no hay duplicados
 */
export function buscarIncidenteDuplicado(
  lat,
  lng,
  tipoInfraestructura,
  incidentesActivos,
  radioDeduplicacionM = 50
) {
  // Estados que consideramos activos para deduplicación
  const estadosActivos = ['REPORTADO', 'EN_EVALUACION', 'APROBADO_PLAN'];
  
  for (const incidente of incidentesActivos) {
    // Verificar estado activo y mismo tipo de infraestructura
    if (!estadosActivos.includes(incidente.estado) || incidente.tipoInfraestructura !== tipoInfraestructura) {
      continue;
    }
    
    const distancia = calcularDistanciaMetros(lat, lng, incidente.lat, incidente.lng);
    
    if (distancia <= radioDeduplicacionM) {
      return {
        ...incidente,
        distanciaMetros: distancia,
        duplicadoExacto: distancia < 10 // Menos de 10m considerado el mismo daño exacto
      };
    }
  }
  
  return null;
}

/**
 * Calcula el centro geográfico de un conjunto de puntos
 * @param {Array} puntos - Array de objetos con {lat, lng}
 * @returns {Object} Coordenadas del centro {lat, lng}
 */
export function calcularCentroGeografico(puntos) {
  if (puntos.length === 0) return { lat: 0, lng: 0 };
  if (puntos.length === 1) return { lat: puntos[0].lat, lng: puntos[0].lng };
  
  // Convertir a coordenadas cartesianas para cálculo del centro
  const cartesianas = puntos.map(p => {
    const latRad = p.lat * Math.PI / 180;
    const lngRad = p.lng * Math.PI / 180;
    
    return {
      x: Math.cos(latRad) * Math.cos(lngRad),
      y: Math.cos(latRad) * Math.sin(lngRad),
      z: Math.sin(latRad)
    };
  });
  
  // Promedio de coordenadas cartesianas
  const centro = {
    x: cartesianas.reduce((sum, c) => sum + c.x, 0) / cartesianas.length,
    y: cartesianas.reduce((sum, c) => sum + c.y, 0) / cartesianas.length,
    z: cartesianas.reduce((sum, c) => sum + c.z, 0) / cartesianas.length
  };
  
  // Convertir de vuelta a coordenadas geográficas
  const centroLng = Math.atan2(centro.y, centro.x);
  const centroHyp = Math.sqrt(centro.x * centro.x + centro.y * centro.y);
  const centroLat = Math.atan2(centro.z, centroHyp);
  
  return {
    lat: centroLat * 180 / Math.PI,
    lng: centroLng * 180 / Math.PI
  };
}
