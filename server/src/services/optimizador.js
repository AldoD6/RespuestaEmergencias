/**
 * Motor de optimización puro para el "Modo Alcalde"
 * Implementación de programación dinámica (problema de la mochila 2D)
 * Sin dependencias externas, puramente matemático
 */

/**
 * Optimiza la selección de obras para maximizar impacto bajo restricciones
 * @param {Array} incidentesElegibles - Lista de incidentes candidatos
 * @param {number} presupuestoSoles - Presupuesto total disponible en soles
 * @param {number} maxCuadrillas - Número máximo de cuadrillas disponibles
 * @returns {Object} Resultado de optimización con obras seleccionadas y descartadas
 */
export function optimizarPlanRecuperacion(incidentesElegibles, presupuestoSoles, maxCuadrillas) {
  // Validación de entrada
  if (presupuestoSoles <= 0) {
    throw new Error('El presupuesto debe ser mayor a 0');
  }
  
  if (maxCuadrillas <= 0) {
    throw new Error('Debe haber al menos 1 cuadrilla disponible');
  }
  
  // Filtrar incidentes elegibles (solo estados activos)
  const estadosElegibles = ['REPORTADO', 'EN_EVALUACION', 'APROBADO_PLAN'];
  const elegibles = incidentesElegibles
    .filter(incidente => estadosElegibles.includes(incidente.estado))
    .map(incidente => ({
      ...incidente,
      // Valor compuesto para optimización: criticidad + población
      valorOptimizacion: calcularValorOptimizacion(incidente)
    }));
  
  if (elegibles.length === 0) {
    return generarResultadoVacio(presupuestoSoles, maxCuadrillas);
  }
  
  // Redondear costos a bloques de S/ 1,000 para simplificar DP
  const BLOQUE_PRESUPUESTO = 1000;
  const bloquesPresupuesto = Math.floor(presupuestoSoles / BLOQUE_PRESUPUESTO);
  
  // Ordenar por valor/costo descendente para heurística inicial
  elegibles.sort((a, b) => {
    const ratioA = a.valorOptimizacion / (a.costoEstimadoSoles || 1);
    const ratioB = b.valorOptimizacion / (b.costoEstimadoSoles || 1);
    return ratioB - ratioA;
  });
  
  // Ejecutar algoritmo de mochila 2D (presupuesto + cuadrillas)
  const { seleccionados, dp } = ejecutarMochila2D(
    elegibles,
    bloquesPresupuesto,
    maxCuadrillas,
    BLOQUE_PRESUPUESTO
  );
  
  // Generar resultado completo
  return generarResultadoOptimizacion(
    seleccionados,
    elegibles,
    presupuestoSoles,
    maxCuadrillas,
    dp,
    BLOQUE_PRESUPUESTO
  );
}

/**
 * Calcula el valor de optimización para un incidente
 * @param {Object} incidente - Incidente con indiceCriticidad y poblacionAfectada
 * @returns {number} Valor compuesto para optimización
 */
function calcularValorOptimizacion(incidente) {
  const { indiceCriticidad = 0, poblacionAfectada = 0 } = incidente;
  
  // Fórmula: criticidad (0-100) + población afectada con peso menor
  return indiceCriticidad * 100 + poblacionAfectada * 0.05;
}

/**
 * Ejecuta algoritmo de mochila 2D con programación dinámica
 * @param {Array} items - Items con valor, costo y requerimiento de cuadrillas
 * @param {number} bloquesPresupuesto - Presupuesto en bloques de S/ 1,000
 * @param {number} maxCuadrillas - Máximo de cuadrillas
 * @param {number} bloquePresupuesto - Tamaño del bloque de presupuesto
 * @returns {Object} Resultado de DP con selección óptima
 */
function ejecutarMochila2D(items, bloquesPresupuesto, maxCuadrillas, bloquePresupuesto) {
  // Inicializar tabla DP 3D: [item][presupuesto][cuadrillas] = valor máximo
  const dp = Array(items.length + 1)
    .fill()
    .map(() => Array(bloquesPresupuesto + 1)
      .fill()
      .map(() => Array(maxCuadrillas + 1).fill(0))
    );
  
  // Tabla para rastrear selección
  const seleccion = Array(items.length + 1)
    .fill()
    .map(() => Array(bloquesPresupuesto + 1)
      .fill()
      .map(() => Array(maxCuadrillas + 1).fill(false))
    );
  
  // Llenar tabla DP
  for (let i = 1; i <= items.length; i++) {
    const item = items[i - 1];
    const bloquesCosto = Math.ceil(item.costoEstimadoSoles / bloquePresupuesto);
    const cuadrillasReq = item.cuadrillasRequeridas || 1;
    
    for (let b = 0; b <= bloquesPresupuesto; b++) {
      for (let c = 0; c <= maxCuadrillas; c++) {
        // Caso 1: No tomar el item
        dp[i][b][c] = dp[i - 1][b][c];
        seleccion[i][b][c] = false;
        
        // Caso 2: Tomar el item si cabe en presupuesto y cuadrillas
        if (b >= bloquesCosto && c >= cuadrillasReq) {
          const valorConItem = dp[i - 1][b - bloquesCosto][c - cuadrillasReq] + item.valorOptimizacion;
          
          if (valorConItem > dp[i][b][c]) {
            dp[i][b][c] = valorConItem;
            seleccion[i][b][c] = true;
          }
        }
      }
    }
  }
  
  // Reconstruir selección óptima
  const seleccionados = [];
  let b = bloquesPresupuesto;
  let c = maxCuadrillas;
  
  for (let i = items.length; i > 0; i--) {
    if (seleccion[i][b][c]) {
      const item = items[i - 1];
      const bloquesCosto = Math.ceil(item.costoEstimadoSoles / bloquePresupuesto);
      const cuadrillasReq = item.cuadrillasRequeridas || 1;
      
      seleccionados.push(item);
      b -= bloquesCosto;
      c -= cuadrillasReq;
    }
  }
  
  return {
    seleccionados: seleccionados.reverse(), // Orden original
    dp
  };
}

/**
 * Genera resultado completo de optimización
 * @param {Array} seleccionados - Incidentes seleccionados
 * @param {Array} todosElegibles - Todos los incidentes elegibles
 * @param {number} presupuestoSoles - Presupuesto original
 * @param {number} maxCuadrillas - Máximo de cuadrillas original
 * @param {Array} dp - Tabla de programación dinámica
 * @param {number} bloquePresupuesto - Tamaño del bloque de presupuesto
 * @returns {Object} Resultado con métricas detalladas
 */
function generarResultadoOptimizacion(
  seleccionados,
  todosElegibles,
  presupuestoSoles,
  maxCuadrillas,
  dp,
  bloquePresupuesto
) {
  // Calcular métricas de selección
  const presupuestoUsado = seleccionados.reduce((sum, item) => sum + item.costoEstimadoSoles, 0);
  const cuadrillasUsadas = seleccionados.reduce((sum, item) => sum + (item.cuadrillasRequeridas || 1), 0);
  const poblacionRecuperada = seleccionados.reduce((sum, item) => sum + (item.poblacionAfectada || 0), 0);
  
  // Calcular servicios esenciales protegidos
  const serviciosProtegidos = calcularServiciosProtegidos(seleccionados);
  
  // Identificar incidentes descartados con motivo
  const descartados = todosElegibles
    .filter(item => !seleccionados.some(sel => sel.id === item.id))
    .map(item => ({
      ...item,
      motivoDescarte: determinarMotivoDescarte(item, seleccionados, presupuestoSoles, maxCuadrillas)
    }));
  
  // Valor total de la selección
  const valorTotalSeleccion = dp[todosElegibles.length]?.[Math.floor(presupuestoSoles / bloquePresupuesto)]?.[maxCuadrillas] || 0;
  
  // Calcular porcentaje de impacto cubierto
  const valorTotalPosible = todosElegibles.reduce((sum, item) => sum + item.valorOptimizacion, 0);
  const porcentajeImpactoCubierto = valorTotalPosible > 0 
    ? Math.round((valorTotalSeleccion / valorTotalPosible) * 100) 
    : 0;
  
  return {
    seleccionados: seleccionados.map((item, index) => ({
      ...item,
      prioridadEjecucion: index + 1,
      porcentajePresupuesto: Math.round((item.costoEstimadoSoles / presupuestoUsado) * 100) || 0
    })),
    descartados,
    resumen: {
      presupuestoUsadoSoles: presupuestoUsado,
      presupuestoRestanteSoles: presupuestoSoles - presupuestoUsado,
      cuadrillasUsadas,
      cuadrillasDisponibles: maxCuadrillas,
      cuadrillasRestantes: maxCuadrillas - cuadrillasUsadas,
      totalObrasAprobadas: seleccionados.length,
      poblacionRecuperada,
      serviciosEsencialesProtegidos: serviciosProtegidos,
      porcentajeImpactoCubierto,
      eficienciaPresupuesto: presupuestoUsado > 0 ? Math.round(valorTotalSeleccion / presupuestoUsado * 1000) / 1000 : 0
    },
    estadisticas: {
      valorTotalOptimizacion: valorTotalSeleccion,
      valorMaximoPosible: valorTotalPosible,
      ratioSeleccion: todosElegibles.length > 0 ? Math.round((seleccionados.length / todosElegibles.length) * 100) : 0
    }
  };
}

/**
 * Calcula servicios esenciales protegidos por las obras seleccionadas
 * @param {Array} seleccionados - Incidentes seleccionados
 * @returns {number} Número de servicios esenciales protegidos
 */
function calcularServiciosProtegidos(seleccionados) {
  const servicios = new Set();
  
  for (const item of seleccionados) {
    // Considerar el tipo de infraestructura como servicio esencial
    if (item.tipoInfraestructura) {
      servicios.add(item.tipoInfraestructura);
    }
  }
  
  return servicios.size;
}

/**
 * Determina el motivo por el cual un incidente fue descartado
 * @param {Object} item - Incidente descartado
 * @param {Array} seleccionados - Incidentes seleccionados
 * @param {number} presupuestoSoles - Presupuesto total
 * @param {number} maxCuadrillas - Máximo de cuadrillas
 * @returns {string} Motivo del descarte
 */
function determinarMotivoDescarte(item, seleccionados, presupuestoSoles, maxCuadrillas) {
  // Calcular recursos usados si se agregara este item
  const presupuestoUsado = seleccionados.reduce((sum, sel) => sum + sel.costoEstimadoSoles, 0);
  const cuadrillasUsadas = seleccionados.reduce((sum, sel) => sum + (sel.cuadrillasRequeridas || 1), 0);
  
  if (item.costoEstimadoSoles > presupuestoSoles - presupuestoUsado) {
    return 'PRESUPUESTO_INSUFICIENTE';
  }
  
  if ((item.cuadrillasRequeridas || 1) > maxCuadrillas - cuadrillasUsadas) {
    return 'CUADRILLAS_INSUFICIENTES';
  }
  
  return 'VALOR_RELATIVO_BAJO';
}

/**
 * Genera resultado vacío cuando no hay incidentes elegibles
 * @param {number} presupuestoSoles - Presupuesto disponible
 * @param {number} maxCuadrillas - Máximo de cuadrillas
 * @returns {Object} Resultado vacío
 */
function generarResultadoVacio(presupuestoSoles, maxCuadrillas) {
  return {
    seleccionados: [],
    descartados: [],
    resumen: {
      presupuestoUsadoSoles: 0,
      presupuestoRestanteSoles: presupuestoSoles,
      cuadrillasUsadas: 0,
      cuadrillasDisponibles: maxCuadrillas,
      cuadrillasRestantes: maxCuadrillas,
      totalObrasAprobadas: 0,
      poblacionRecuperada: 0,
      serviciosEsencialesProtegidos: 0,
      porcentajeImpactoCubierto: 0,
      eficienciaPresupuesto: 0
    },
    estadisticas: {
      valorTotalOptimizacion: 0,
      valorMaximoPosible: 0,
      ratioSeleccion: 0
    }
  };
}

/**
 * Compara diferentes estrategias de selección y devuelve la mejor
 * @param {Array} incidentes - Lista de incidentes
 * @param {number} presupuesto - Presupuesto disponible
 * @param {number} cuadrillas - Cuadrillas disponibles
 * @returns {Object} Mejor estrategia con comparativa
 */
export function compararEstrategiasOptimizacion(incidentes, presupuesto, cuadrillas) {
  const estrategias = [];
  
  // 1. Estrategia base: optimización completa
  estrategias.push({
    nombre: 'OPTIMIZACION_COMPLETA',
    resultado: optimizarPlanRecuperacion(incidentes, presupuesto, cuadrillas)
  });
  
  // 2. Estrategia: solo por criticidad
  const porCriticidad = [...incidentes]
    .sort((a, b) => (b.indiceCriticidad || 0) - (a.indiceCriticidad || 0));
  estrategias.push({
    nombre: 'SOLO_CRITICIDAD',
    resultado: simularSeleccionManual(porCriticidad, presupuesto, cuadrillas)
  });
  
  // 3. Estrategia: solo por población afectada
  const porPoblacion = [...incidentes]
    .sort((a, b) => (b.poblacionAfectada || 0) - (a.poblacionAfectada || 0));
  estrategias.push({
    nombre: 'SOLO_POBLACION',
    resultado: simularSeleccionManual(porPoblacion, presupuesto, cuadrillas)
  });
  
  // 4. Estrategia: solo por costo-beneficio (criticidad/costo)
  const porCostoBeneficio = [...incidentes]
    .filter(i => i.costoEstimadoSoles > 0)
    .sort((a, b) => {
      const ratioA = (a.indiceCriticidad || 0) / a.costoEstimadoSoles;
      const ratioB = (b.indiceCriticidad || 0) / b.costoEstimadoSoles;
      return ratioB - ratioA;
    });
  estrategias.push({
    nombre: 'SOLO_COSTO_BENEFICIO',
    resultado: simularSeleccionManual(porCostoBeneficio, presupuesto, cuadrillas)
  });
  
  // Encontrar la mejor estrategia por valor total
  const mejorEstrategia = estrategias.reduce((mejor, actual) => {
    const valorActual = actual.resultado.estadisticas.valorTotalOptimizacion;
    const valorMejor = mejor.resultado.estadisticas.valorTotalOptimizacion;
    return valorActual > valorMejor ? actual : mejor;
  });
  
  return {
    mejorEstrategia,
    todasEstrategias: estrategias,
    comparativa: estrategias.map(e => ({
      nombre: e.nombre,
      obrasSeleccionadas: e.resultado.seleccionados.length,
      valorTotal: e.resultado.estadisticas.valorTotalOptimizacion,
      presupuestoUsado: e.resultado.resumen.presupuestoUsadoSoles,
      poblacionRecuperada: e.resultado.resumen.poblacionRecuperada
    }))
  };
}

/**
 * Simula selección manual (greedy) para comparación
 * @param {Array} incidentesOrdenados - Incidentes ordenados por algún criterio
 * @param {number} presupuesto - Presupuesto disponible
 * @param {number} cuadrillas - Cuadrillas disponibles
 * @returns {Object} Resultado similar a optimizarPlanRecuperacion
 */
function simularSeleccionManual(incidentesOrdenados, presupuesto, cuadrillas) {
  const seleccionados = [];
  let presupuestoRestante = presupuesto;
  let cuadrillasRestantes = cuadrillas;
  
  for (const incidente of incidentesOrdenados) {
    if (incidente.costoEstimadoSoles <= presupuestoRestante && 
        (incidente.cuadrillasRequeridas || 1) <= cuadrillasRestantes) {
      seleccionados.push(incidente);
      presupuestoRestante -= incidente.costoEstimadoSoles;
      cuadrillasRestantes -= (incidente.cuadrillasRequeridas || 1);
    }
  }
  
  return generarResultadoOptimizacion(
    seleccionados,
    incidentesOrdenados,
    presupuesto,
    cuadrillas,
    [], // DP vacío
    1000
  );
}
