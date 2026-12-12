/**
 * Servicio de cálculo de criticidad puro y transparente
 * Implementación matemática determinística sin dependencias externas
 */

/**
 * Calcula el índice de criticidad (0-100) basado en múltiples factores ponderados
 * @param {Object} params - Parámetros para el cálculo
 * @param {number} params.severidad - Severidad del daño (1-5)
 * @param {Array} params.infraestructurasCercanas - Resultados de buscarInfraestructuraCercana()
 * @param {number} params.poblacionAfectada - Población afectada estimada
 * @param {number} params.cantidadReportes - Número de reportes fusionados
 * @returns {Object} Resultado con índice, nivel y desglose detallado
 */
export function calcularIndiceCriticidad({
  severidad,
  infraestructurasCercanas = { resultados: [], resumenServicios: { poblacionTotalAfectada: 0 } },
  poblacionAfectada = 0,
  cantidadReportes = 1
}) {
  // Validación de entrada
  if (severidad < 1 || severidad > 5) {
    throw new Error("Severidad debe estar entre 1 y 5");
  }
  
  if (cantidadReportes < 1) {
    throw new Error("Cantidad de reportes debe ser al menos 1");
  }
  
  // 1. Puntos por severidad estructural (40 puntos máximo)
  const puntosSeveridad = calcularPuntosSeveridad(severidad);
  
  // 2. Puntos por proximidad a infraestructura crítica (35 puntos máximo)
  const puntosProximidad = calcularPuntosProximidad(infraestructurasCercanas.resultados);
  
  // 3. Puntos por población afectada (15 puntos máximo)
  const puntosPoblacion = calcularPuntosPoblacion(
    poblacionAfectada,
    infraestructurasCercanas.resumenServicios.poblacionTotalAfectada
  );
  
  // 4. Puntos por recurrencia de reportes (10 puntos máximo)
  const puntosRecurrencia = calcularPuntosRecurrencia(cantidadReportes);
  
  // Calcular índice total (0-100)
  const indiceTotal = puntosSeveridad + puntosProximidad + puntosPoblacion + puntosRecurrencia;
  
  // Determinar nivel de criticidad
  const nivel = determinarNivelCriticidad(indiceTotal);
  
  return {
    indice: Math.round(indiceTotal),
    nivel,
    desglose: {
      puntosSeveridad: Math.round(puntosSeveridad),
      puntosProximidad: Math.round(puntosProximidad),
      puntosPoblacion: Math.round(puntosPoblacion),
      puntosRecurrencia: Math.round(puntosRecurrencia)
    },
    detalles: {
      severidad,
      cantidadInfraestructurasCercanas: infraestructurasCercanas.resultados.length,
      poblacionAfectadaTotal: Math.max(poblacionAfectada, infraestructurasCercanas.resumenServicios.poblacionTotalAfectada),
      cantidadReportes
    }
  };
}

/**
 * Calcula puntos por severidad (escala 1-5 -> 0-40 puntos)
 * @param {number} severidad - Nivel de severidad (1-5)
 * @returns {number} Puntos (0-40)
 */
function calcularPuntosSeveridad(severidad) {
  // Mapeo lineal: 1 -> 0 puntos, 5 -> 40 puntos
  return (severidad - 1) * 10;
}

/**
 * Calcula puntos por proximidad a infraestructura crítica
 * @param {Array} infraestructurasCercanas - Resultados de buscarInfraestructuraCercana()
 * @returns {number} Puntos (0-35)
 */
function calcularPuntosProximidad(infraestructurasCercanas) {
  if (!infraestructurasCercanas || infraestructurasCercanas.length === 0) {
    return 0;
  }
  
  let puntos = 0;
  
  // Ponderar por tipo de infraestructura y distancia
  for (const infra of infraestructurasCercanas) {
    let pesoTipo = 1;
    
    // Asignar pesos según criticidad del tipo de infraestructura
    switch (infra.tipo) {
      case "HOSPITAL":
        pesoTipo = 4.0;
        break;
      case "PUENTE":
      case "VIA_PRINCIPAL":
        pesoTipo = 3.5;
        break;
      case "RESERVORIO_AGUA":
      case "SUBESTACION_ELECTRICA":
        pesoTipo = 3.0;
        break;
      case "POSTA_MEDICA":
        pesoTipo = 2.5;
        break;
      case "COLEGIO":
        pesoTipo = 2.0;
        break;
      default:
        pesoTipo = 1.0;
    }
    
    // Factor de distancia: más puntos si está más cerca
    let factorDistancia;
    if (infra.zona === "ZONA_CRITICA") {
      // En zona crítica: 500m -> factor 1.0, 0m -> factor 1.5
      factorDistancia = 1.5 - (infra.distanciaMetros / 1000);
    } else {
      // En zona de influencia: 1500m -> factor 0.3, 500m -> factor 0.8
      factorDistancia = 0.8 - (infra.distanciaMetros - 500) / 2000;
    }
    
    // Puntos por esta infraestructura
    puntos += (infra.pesoCriticidad || 5) * pesoTipo * Math.max(0.1, factorDistancia);
  }
  
  // Limitar a 35 puntos máximo y aplicar atenuación por muchas infraestructuras
  const puntosCrudos = Math.min(puntos, 35);
  
  // Atenuar si hay muchas infraestructuras para evitar explosión de puntos
  const factorAtenuacion = Math.min(1, 10 / Math.sqrt(infraestructurasCercanas.length));
  
  return puntosCrudos * factorAtenuacion;
}

/**
 * Calcula puntos por población afectada
 * @param {number} poblacionDirecta - Población directamente afectada
 * @param {number} poblacionInfraestructuras - Población de infraestructuras cercanas afectada
 * @returns {number} Puntos (0-15)
 */
function calcularPuntosPoblacion(poblacionDirecta, poblacionInfraestructuras) {
  const poblacionTotal = Math.max(poblacionDirecta, poblacionInfraestructuras);
  
  if (poblacionTotal <= 0) return 0;
  
  // Escala logarítmica: 100 personas -> ~3 puntos, 10,000 personas -> ~15 puntos
  const puntos = 15 * Math.log10(poblacionTotal + 1) / Math.log10(10001);
  
  return Math.min(puntos, 15);
}

/**
 * Calcula puntos por recurrencia de reportes
 * @param {number} cantidadReportes - Número de reportes fusionados
 * @returns {number} Puntos (0-10)
 */
function calcularPuntosRecurrencia(cantidadReportes) {
  // Primer reporte: 0 puntos, reportes adicionales: hasta 10 puntos
  const reportesAdicionales = cantidadReportes - 1;
  
  if (reportesAdicionales <= 0) return 0;
  
  // Escala: 1 reporte adicional -> 2 puntos, 5+ adicionales -> 10 puntos
  const puntos = Math.min(reportesAdicionales * 2, 10);
  
  return puntos;
}

/**
 * Determina el nivel de criticidad basado en el índice total
 * @param {number} indiceTotal - Índice de criticidad (0-100)
 * @returns {string} Nivel de criticidad
 */
function determinarNivelCriticidad(indiceTotal) {
  if (indiceTotal >= 80) return "CRITICO";
  if (indiceTotal >= 60) return "ALTO";
  if (indiceTotal >= 30) return "MEDIO";
  return "BAJO";
}

/**
 * Genera un resumen textual del desglose de criticidad
 * @param {Object} resultado - Resultado de calcularIndiceCriticidad
 * @returns {string} Resumen en texto legible
 */
export function generarResumenCriticidad(resultado) {
  const { indice, nivel, desglose, detalles } = resultado;
  
  return `
Indice de Criticidad: ${indice}/100 (${nivel})

Desglose detallado:
- Severidad estructural: ${desglose.puntosSeveridad} pts (nivel ${detalles.severidad}/5)
- Proximidad a infraestructura critica: ${desglose.puntosProximidad} pts (${detalles.cantidadInfraestructurasCercanas} infraestructuras cercanas)
- Poblacion afectada: ${desglose.puntosPoblacion} pts (${detalles.poblacionAfectadaTotal.toLocaleString()} personas estimadas)
- Recurrencia de reportes: ${desglose.puntosRecurrencia} pts (${detalles.cantidadReportes} reporte${detalles.cantidadReportes !== 1 ? "s" : ""})

Nivel de intervencion requerida: ${nivel}
`;
}
