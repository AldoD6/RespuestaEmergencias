// Test: diagnosticar el bug de proximidad
import { prisma } from "./src/prisma.js";
import { buscarInfraestructuraCercana } from "./src/services/geoespacial.js";
import { calcularIndiceCriticidad } from "./src/services/criticidad.js";
import { infraestructuraParaServicio } from "./src/infra.js";

const GRADOS_CAJA_INFRAESTRUCTURA = 0.02;
const RADIO_CRITICO_M = 500;
const RADIO_INFLUENCIA_M = 1500;

try {
  console.log("\n=== DIAGNÓSTICO: BUG DE PROXIMIDAD ===\n");

  // Coordenadas de prueba: Chiclayo, 180m del Hospital Regional de Lambayeque
  const latPrueba = -6.7745;
  const lonPrueba = -79.8415;

  console.log(`Ubicación de prueba: [${latPrueba}, ${lonPrueba}]`);
  console.log(`Esperado: 180m del Hospital Regional de Lambayeque`);
  console.log("");

  // 1. Obtener infraestructura en la caja de búsqueda
  console.log("PASO 1: Consultar infraestructura dentro de la caja de búsqueda...");
  
  const filas = await prisma.infraestructuraCritica.findMany({
    where: {
      gpsLat: { 
        gte: latPrueba - GRADOS_CAJA_INFRAESTRUCTURA, 
        lte: latPrueba + GRADOS_CAJA_INFRAESTRUCTURA 
      },
      gpsLon: { 
        gte: lonPrueba - GRADOS_CAJA_INFRAESTRUCTURA, 
        lte: lonPrueba + GRADOS_CAJA_INFRAESTRUCTURA 
      }
    },
    select: { id: true, nombre: true, tipo: true, gpsLat: true, gpsLon: true, poblacionDependiente: true }
  });

  console.log(`Infraestructura encontrada en caja: ${filas.length}`);
  filas.forEach((f, idx) => {
    console.log(`  ${idx + 1}. ${f.nombre} (${f.tipo}) [${f.gpsLat}, ${f.gpsLon}]`);
  });
  console.log("");

  // 2. Transformar usando infraestructuraParaServicio
  console.log("PASO 2: Transformar con infraestructuraParaServicio()...");
  
  const transformadas = filas.map(infraestructuraParaServicio);
  transformadas.forEach((t, idx) => {
    console.log(`  ${idx + 1}. ${t.nombre} (${t.tipo}) lat=${t.lat} lng=${t.lng} poblacionServida=${t.poblacionServida}`);
  });
  console.log("");

  // 3. Buscar infraestructura cercana
  console.log("PASO 3: Llamar a buscarInfraestructuraCercana()...");
  
  const cercana = buscarInfraestructuraCercana(
    latPrueba,
    lonPrueba,
    transformadas,
    RADIO_CRITICO_M,
    RADIO_INFLUENCIA_M
  );

  console.log(`Resultado de buscarInfraestructuraCercana():`);
  console.log(`  Resultados: ${cercana.resultados.length}`);
  
  cercana.resultados.forEach((r, idx) => {
    console.log(`    ${idx + 1}. ${r.nombre} (${r.tipo})`);
    console.log(`       Distancia: ${r.distanciaMetros}m | Zona: ${r.zona}`);
    console.log(`       lat=${r.lat}, lng=${r.lng}`);
  });
  
  console.log(`  Resumen servicios:`, cercana.resumenServicios);
  console.log("");

  // 4. Calcular criticidad
  console.log("PASO 4: Calcular indiceCriticidad con infraestructura cercana...");
  
  const criticidad = calcularIndiceCriticidad({
    severidad: 4,
    infraestructurasCercanas: cercana,
    poblacionAfectada: 1000,
    cantidadReportes: 1
  });

  console.log(`Resultado de criticidad:`);
  console.log(`  Índice total: ${criticidad.indice}/100`);
  console.log(`  Desglose:`);
  console.log(`    - Severidad: ${criticidad.desglose.puntosSeveridad}/40`);
  console.log(`    - Proximidad: ${criticidad.desglose.puntosProximidad}/35`);
  console.log(`    - Población: ${criticidad.desglose.puntosPoblacion}/15`);
  console.log(`    - Recurrencia: ${criticidad.desglose.puntosRecurrencia}/10`);
  console.log("");

  // 5. Verificación
  console.log("VERIFICACIÓN:");
  
  if (cercana.resultados.length === 0) {
    console.log("  ❌ BUG: No se encontraron infraestructuras cercanas");
  } else if (criticidad.desglose.puntosProximidad === 0) {
    console.log("  ❌ BUG: puntosProximidad es 0 a pesar de haber infraestructura cercana");
  } else {
    console.log("  ✅ OK: Se detectó infraestructura cercana y puntaje de proximidad > 0");
  }

} catch (e) {
  console.error("ERROR:", e.message, e.stack);
} finally {
  await prisma.$disconnect();
}
