// Test: verificar qué devuelve GET /api/incidentes
import { prisma } from "./src/prisma.js";

const ESTADOS_ACTIVOS = ["REPORTADO", "EN_EVALUACION", "APROBADO_PLAN"];

try {
  console.log("\n=== SIMULANDO GET /api/incidentes (sin filtros) ===\n");
  
  const incidentes = await prisma.incidenteDano.findMany({
    orderBy: { indiceCriticidad: "desc" },
    take: 500
  });

  console.log(`Total devueltos: ${incidentes.length}`);
  console.log(`\nÚltimos 5 por criticidad (como lo hace el endpoint):\n`);
  
  incidentes.slice(0, 5).forEach((inc, idx) => {
    const codigo = inc.metadata?.codigo_expediente || `INC-${inc.id.slice(0, 8)}`;
    console.log(`${idx + 1}. ${codigo}`);
    console.log(`   Criticidad: ${inc.indiceCriticidad} | Estado: ${inc.estado}`);
    console.log(`   Tipo: ${inc.tipoInfraestructura} | Distrito: ${inc.distrito}`);
    console.log(`   GPS: [${inc.gpsLat}, ${inc.gpsLon}]`);
    console.log(`   Creado: ${inc.createdAt.toISOString()}`);
    console.log("");
  });

  console.log("\n=== BUSCANDO EXP-LAM-004 (el más reciente) ===\n");
  
  const lamIncidente = incidentes.find(i => i.metadata?.codigo_expediente === "EXP-LAM-004");
  
  if (lamIncidente) {
    console.log("✅ ENCONTRADO en la respuesta del endpoint");
    console.log(`   Posición en array: ${incidentes.findIndex(i => i.id === lamIncidente.id) + 1} de ${incidentes.length}`);
    console.log(`   Criticidad: ${lamIncidente.indiceCriticidad}`);
    console.log(`   Estado: ${lamIncidente.estado}`);
  } else {
    console.log("❌ NO ENCONTRADO en la respuesta del endpoint");
    
    // Buscar directamente en BD
    const directoBd = await prisma.incidenteDano.findFirst({
      where: {
        metadata: { path: ["codigo_expediente"], equals: "EXP-LAM-004" }
      }
    });
    
    if (directoBd) {
      console.log("   Pero SÍ existe en la BD:");
      console.log(`   ID: ${directoBd.id}`);
      console.log(`   Criticidad: ${directoBd.indiceCriticidad}`);
      console.log(`   Estado: ${directoBd.estado}`);
    }
  }

  console.log("\n=== VERIFICAR ESTADOS ACTIVOS ===\n");
  
  const activos = incidentes.filter(i => ESTADOS_ACTIVOS.includes(i.estado));
  const lamActivo = activos.find(i => i.metadata?.codigo_expediente === "EXP-LAM-004");
  
  console.log(`Total activos: ${activos.length} de ${incidentes.length}`);
  console.log(`EXP-LAM-004 está en activos: ${lamActivo ? "SÍ" : "NO"}`);

} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await prisma.$disconnect();
}
