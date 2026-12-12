/**
 * Recalibration script: Recomputa criticidad y proximidad para todos los incidentes
 * con las nuevas coordenadas de infraestructura en Neon
 * 
 * Uso: node _recalibrate_incidentes.mjs
 * (Requiere DATABASE_URL configurado en .env)
 */

import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { buscarInfraestructuraCercana } from "./src/services/geoespacial.js";
import { calcularIndiceCriticidad } from "./src/services/criticidad.js";
import { infraestructuraParaServicio, resumirCercanas } from "./src/infra.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Iniciando recalibracion de incidentes...\n");

  // Cargar toda la infraestructura
  const infraestructuras = await prisma.infraestructuraCritica.findMany({});

  if (infraestructuras.length === 0) {
    console.log("ERROR: No hay infraestructura activa. Ejecute seed.js primero.");
    process.exitCode = 1;
    return;
  }

  console.log(`Cargadas ${infraestructuras.length} infraestructuras\n`);
  const infraServicio = infraestructuras.map(infraestructuraParaServicio);

  // Cargar todos los incidentes
  const incidentes = await prisma.incidenteDano.findMany({});
  console.log(`Recalibrando ${incidentes.length} incidentes...\n`);

  let actualizados = 0;
  for (const incidente of incidentes) {
    try {
      // Calcular proximidad con nueva infraestructura
      const cercana = buscarInfraestructuraCercana(
        incidente.gpsLat,
        incidente.gpsLon,
        infraServicio,
        500,
        1500
      );

      // Recalcular criticidad
      const criticidad = calcularIndiceCriticidad({
        severidad: incidente.severidad,
        infraestructurasCercanas: cercana,
        poblacionAfectada: incidente.poblacionAfectada,
        cantidadReportes: incidente.numeroReportes
      });

      // Actualizar metadata y campos
      const metadataActualizada = {
        ...(incidente.metadata || {}),
        infraestructura_cercana_500m: resumirCercanas(cercana),
        desglose_criticidad: criticidad.desglose
      };

      await prisma.incidenteDano.update({
        where: { id: incidente.id },
        data: {
          indiceCriticidad: criticidad.indice,
          metadata: metadataActualizada
        }
      });

      actualizados++;

      const titulo = incidente.metadata?.titulo || `${incidente.tipoInfraestructura} en ${incidente.distrito}`;
      const proximidad = cercana.resultados.length > 0
        ? ` (${cercana.resultados.length} infra cercanas, dist min: ${cercana.resultados[0].distanciaMetros}m)`
        : " (sin infraestructura cercana)";

      console.log(
        `  [OK] ${incidente.id.substring(0, 8)}... | criticidad ${criticidad.indice}/100${proximidad}`
      );
    } catch (err) {
      console.error(`  [ERROR] ${incidente.id}: ${err.message}`);
    }
  }

  console.log(`\nRecalibracion completada: ${actualizados}/${incidentes.length} actualizados`);
}

main()
  .catch((e) => {
    console.error("Error critico:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
