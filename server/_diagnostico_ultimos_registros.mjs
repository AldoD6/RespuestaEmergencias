// Diagnóstico: verificar los 3 registros más recientes en Neon
import { prisma } from "./src/prisma.js";

try {
  console.log("\n=== ÚLTIMOS 3 INCIDENTES EN NEON ===\n");
  
  const incidentes = await prisma.incidenteDano.findMany({
    orderBy: { createdAt: "desc" },
    take: 3,
    select: {
      id: true,
      metadata: true,
      tipoInfraestructura: true,
      severidad: true,
      indiceCriticidad: true,
      estado: true,
      distrito: true,
      gpsLat: true,
      gpsLon: true,
      numeroReportes: true,
      createdAt: true,
      updatedAt: true,
      reportesCiudadanos: {
        select: {
          id: true,
          dniReportante: true,
          nombreReportante: true,
          createdAt: true
        },
        orderBy: { createdAt: "desc" }
      }
    }
  });

  incidentes.forEach((inc, idx) => {
    console.log(`${idx + 1}. ${inc.metadata?.codigo_expediente || `INC-${inc.id.slice(0, 8)}`}`);
    console.log(`   Tipo: ${inc.tipoInfraestructura} | Distrito: ${inc.distrito} | Estado: ${inc.estado}`);
    console.log(`   GPS: [${inc.gpsLat}, ${inc.gpsLon}]`);
    console.log(`   Severidad: ${inc.severidad}/5 | Criticidad: ${inc.indiceCriticidad}/100`);
    console.log(`   Reportes: ${inc.numeroReportes} | Fusionados: ${inc.reportesCiudadanos.length}`);
    console.log(`   Creado: ${inc.createdAt.toISOString()}`);
    console.log(`   Actualizado: ${inc.updatedAt.toISOString()}`);
    if (inc.reportesCiudadanos.length > 0) {
      console.log(`   Reportantes:`);
      inc.reportesCiudadanos.forEach((r, i) => {
        console.log(`     ${i + 1}. ${r.nombreReportante || 'Anónimo'} (DNI: ${r.dniReportante || 'N/A'}) - ${r.createdAt.toISOString()}`);
      });
    }
    console.log("");
  });

  console.log("\n=== ÚLTIMOS 5 REPORTES CIUDADANOS ===\n");
  
  const reportes = await prisma.reporteCiudadano.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      id: true,
      dniReportante: true,
      nombreReportante: true,
      incidenteId: true,
      estadoSincronizacion: true,
      createdAt: true,
      incidente: {
        select: {
          metadata: true,
          tipoInfraestructura: true,
          distrito: true
        }
      }
    }
  });

  reportes.forEach((rep, idx) => {
    const codigo = rep.incidente?.metadata?.codigo_expediente || `INC-${rep.incidenteId.slice(0, 8)}`;
    console.log(`${idx + 1}. ${rep.nombreReportante || 'Anónimo'} (DNI: ${rep.dniReportante || 'N/A'})`);
    console.log(`   Vinculado a: ${codigo}`);
    console.log(`   Tipo: ${rep.incidente?.tipoInfraestructura} | Distrito: ${rep.incidente?.distrito}`);
    console.log(`   Estado sync: ${rep.estadoSincronizacion}`);
    console.log(`   Creado: ${rep.createdAt.toISOString()}`);
    console.log("");
  });

  console.log("\n=== ESTADÍSTICAS GENERALES ===\n");
  
  const totalIncidentes = await prisma.incidenteDano.count();
  const totalReportes = await prisma.reporteCiudadano.count();
  const incidentesActivos = await prisma.incidenteDano.count({
    where: { estado: { in: ["REPORTADO", "EN_EVALUACION", "APROBADO_PLAN"] } }
  });

  console.log(`Total incidentes: ${totalIncidentes}`);
  console.log(`Incidentes activos: ${incidentesActivos}`);
  console.log(`Total reportes ciudadanos: ${totalReportes}`);

} catch (e) {
  console.error("ERROR:", e.message);
} finally {
  await prisma.$disconnect();
}
