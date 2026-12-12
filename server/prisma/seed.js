// server/prisma/seed.js - Datos de demostración del corredor Lambayeque - Jayanca.
//
// Los nombres de establecimientos y sus coordenadas son ILUSTRATIVOS (aproximados
// alrededor del centro de cada distrito). Sustituir por el catálogo oficial antes
// de usar con datos reales. Es idempotente: vacía las tablas y vuelve a cargarlas.

import "dotenv/config";
import bcryptjs from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { buscarInfraestructuraCercana } from "../src/services/geoespacial.js";
import { calcularIndiceCriticidad } from "../src/services/criticidad.js";
import { infraestructuraParaServicio, resumirCercanas, formatearExpediente } from "../src/infra.js";

const prisma = new PrismaClient();

// [nombre, tipo, lat, lon, poblacionDependiente, distrito]
const INFRAESTRUCTURA = [
  ["Hospital Provincial de Lambayeque", "hospital", -6.704, -79.9075, 48000, "Lambayeque"],
  ["Puente Canal Taymi", "puente", -6.6985, -79.896, 21000, "Lambayeque"],
  ["Centro de Salud Lambayeque Sur", "posta", -6.712, -79.902, 9000, "Lambayeque"],
  ["I.E. San José", "colegio", -6.7005, -79.911, 1400, "Lambayeque"],
  ["Reservorio Distrital Lambayeque", "reservorio", -6.693, -79.915, 38000, "Lambayeque"],

  ["Posta de Salud Mochumí", "posta", -6.548, -79.879, 6500, "Mochumí"],
  ["Reservorio Mochumí", "reservorio", -6.553, -79.884, 12000, "Mochumí"],
  ["Puente Mochumí sobre Río La Leche", "puente", -6.556, -79.87, 9000, "Mochumí"],

  ["Centro de Salud Túcume", "posta", -6.5115, -79.8555, 7000, "Túcume"],
  ["I.E. Túcume", "colegio", -6.513, -79.857, 1100, "Túcume"],
  ["Puente Túcume sobre Canal", "puente", -6.509, -79.861, 6800, "Túcume"],
  ["Dren Principal Túcume", "drenaje", -6.516, -79.85, 5200, "Túcume"],

  ["Posta de Salud Íllimo", "posta", -6.478, -79.852, 4200, "Íllimo"],
  ["Subestación Eléctrica Íllimo", "red_electrica", -6.48, -79.856, 6000, "Íllimo"],

  ["Centro de Salud Pacora", "posta", -6.417, -79.834, 5000, "Pacora"],
  ["Vía Pacora - Jayanca", "via", -6.405, -79.828, 8500, "Pacora"],

  ["Hospital Rural de Jayanca", "hospital", -6.3955, -79.82, 16000, "Jayanca"],
  ["I.E. Jayanca", "colegio", -6.3935, -79.8225, 1300, "Jayanca"],
  ["Captación de Agua Potable Jayanca", "agua_potable", -6.397, -79.818, 14000, "Jayanca"],
  ["Puente Jayanca sobre Quebrada", "puente", -6.39, -79.815, 5400, "Jayanca"],

  // CHICLAYO - 5 puntos de infraestructura critica con coordenadas reales
  ["Hospital Regional de Lambayeque (Chiclayo)", "hospital", -6.7631, -79.8625, 85000, "Chiclayo"],
  ["Hospital Las Mercedes", "hospital", -6.7745, -79.8407, 42000, "Chiclayo"],
  ["USAT - Universidad Santo Toribio de Mogrovejo", "colegio", -6.7606, -79.8631, 35000, "Chiclayo"],
  ["Av. Salaverry / Drenaje Pluvial Principal", "drenaje", -6.7658, -79.8402, 28000, "Chiclayo"],
  ["Estacion de Bombeo El Milagro", "agua_potable", -6.7805, -79.8295, 72000, "Chiclayo"]
];

// Cada incidente: tipo, severidad, título, diagnóstico, distrito, lat, lon, costo S/,
// población afectada, cuadrillas, estado, reportes, maquinaria, materiales
const INCIDENTES = [
  {
    tipo: "PUENTE", sev: 5, distrito: "Túcume", lat: -6.5092, lon: -79.8608,
    titulo: "Socavación de estribo en puente sobre canal",
    diag: "Socavación en el estribo izquierdo con pérdida de apoyo del tablero. Riesgo de colapso con la próxima crecida.",
    costo: 240000, poblacion: 6800, cuadrillas: 3, estado: "EN_EVALUACION", reportes: 3,
    maq: ["grúa", "retroexcavadora", "andamios"], mat: ["gaviones", "hormigón", "acero de refuerzo"]
  },
  {
    tipo: "VIA", sev: 4, distrito: "Pacora", lat: -6.4052, lon: -79.8282,
    titulo: "Plataforma socavada en vía Pacora - Jayanca",
    diag: "Socavación lateral de 12 m de plataforma por escorrentía. Tránsito restringido a un carril.",
    costo: 120000, poblacion: 8500, cuadrillas: 2, estado: "REPORTADO", reportes: 4,
    maq: ["retroexcavadora", "volquete", "compactadora"], mat: ["afirmado", "gaviones", "alcantarilla metálica"]
  },
  {
    tipo: "AGUA_POTABLE", sev: 4, distrito: "Jayanca", lat: -6.3968, lon: -79.8185,
    titulo: "Rotura de línea de conducción de agua potable",
    diag: "Rotura de tubería principal en cruce con quebrada. Sectores altos sin suministro.",
    costo: 85000, poblacion: 14000, cuadrillas: 2, estado: "REPORTADO", reportes: 2,
    maq: ["minicargador", "bomba de achique"], mat: ["tubería PVC 200 mm", "uniones", "válvulas"]
  },
  {
    tipo: "PUENTE", sev: 3, distrito: "Mochumí", lat: -6.5558, lon: -79.8702,
    titulo: "Erosión en pilar central del puente",
    diag: "Erosión de la cimentación del pilar central. Requiere enrocado de protección.",
    costo: 180000, poblacion: 9000, cuadrillas: 2, estado: "REPORTADO", reportes: 2,
    maq: ["retroexcavadora", "volquete"], mat: ["enrocado", "hormigón"]
  },
  {
    tipo: "DRENAJE", sev: 3, distrito: "Túcume", lat: -6.5158, lon: -79.8502,
    titulo: "Colapso parcial del dren principal",
    diag: "Colapso de 25 m de talud del dren con colmatación. Riesgo de desborde hacia viviendas.",
    costo: 60000, poblacion: 5200, cuadrillas: 2, estado: "REPORTADO", reportes: 1,
    maq: ["excavadora", "volquete"], mat: ["geotextil", "enrocado"]
  },
  {
    tipo: "RED_ELECTRICA", sev: 3, distrito: "Íllimo", lat: -6.4803, lon: -79.8558,
    titulo: "Postes inclinados en línea de media tensión",
    diag: "Cuatro postes inclinados por saturación del suelo. Riesgo de corte de suministro.",
    costo: 38000, poblacion: 6000, cuadrillas: 1, estado: "REPORTADO", reportes: 2,
    maq: ["camión grúa", "escalera"], mat: ["postes de concreto", "aisladores"]
  },
  {
    tipo: "ESTABLECIMIENTO_PUBLICO", sev: 1, distrito: "Lambayeque", lat: -6.7118, lon: -79.9022,
    titulo: "Filtraciones en techo de centro de salud",
    diag: "Filtraciones en techo de ambientes de atención. Sin daño estructural.",
    costo: 45000, poblacion: 9000, cuadrillas: 1, estado: "REPORTADO", reportes: 1,
    maq: ["andamios", "herramientas"], mat: ["planchas de techo", "impermeabilizante"]
  },
  {
    tipo: "DRENAJE", sev: 4, distrito: "Lambayeque", lat: -6.6935, lon: -79.9148,
    titulo: "Desborde de canal junto al reservorio distrital",
    diag: "Desborde recurrente del canal por sedimentación. Afecta accesos al reservorio.",
    costo: 95000, poblacion: 18000, cuadrillas: 2, estado: "EN_EVALUACION", reportes: 3,
    maq: ["excavadora", "volquete", "minicargador"], mat: ["geotextil", "hormigón"]
  },
  {
    tipo: "VIA", sev: 2, distrito: "Lambayeque", lat: -6.7036, lon: -79.907,
    titulo: "Baches y hundimiento en acceso al hospital",
    diag: "Hundimiento de calzada en el acceso a emergencia. Dificulta el paso de ambulancias.",
    costo: 28000, poblacion: 20000, cuadrillas: 1, estado: "REPORTADO", reportes: 5,
    maq: ["compactadora", "volquete"], mat: ["asfalto en frío", "base granular"]
  },
  {
    tipo: "ESTABLECIMIENTO_PUBLICO", sev: 3, distrito: "Jayanca", lat: -6.3938, lon: -79.8222,
    titulo: "Muro perimetral colapsado en institución educativa",
    diag: "Colapso de 18 m de muro perimetral. Riesgo para el alumnado en el ingreso.",
    costo: 52000, poblacion: 1300, cuadrillas: 1, estado: "REPORTADO", reportes: 1,
    maq: ["herramientas", "mezcladora"], mat: ["ladrillo", "cemento", "acero"]
  },
  
  // CHICLAYO - 2 incidentes realistas (coordenadas cerca de infraestructura critica real)
  {
    tipo: "VIA", sev: 4, distrito: "Chiclayo", lat: -6.7620, lon: -79.8620,
    titulo: "Aniego y socavon en vía arterial cercana al Hospital Regional",
    diag: "Aniego por desborde de drenaje adyacente. Socavon de 3m x 2m en calzada. Transito completamente restringido.",
    costo: 160000, poblacion: 32000, cuadrillas: 3, estado: "EN_EVALUACION", reportes: 5,
    maq: ["retroexcavadora", "minicargador", "compactadora", "volquete"], mat: ["afirmado granular", "hormigon", "gaviones", "geotextil"]
  },
  {
    tipo: "DRENAJE", sev: 4, distrito: "Chiclayo", lat: -6.7658, lon: -79.8402,
    titulo: "Colapso de colector pluvial principal en Chiclayo",
    diag: "Colapso de 45 m de tuberia de drenaje bajo la Av. Salaverry. Riesgo de desborde e inundaciones en zonas residenciales.",
    costo: 145000, poblacion: 28000, cuadrillas: 3, estado: "REPORTADO", reportes: 4,
    maq: ["excavadora", "volquete", "minicargador", "bomba de achique"], mat: ["tuberias de concreto", "hormigon", "geotextil", "enrocado"]
  }
];

async function main() {
  console.log("Iniciando seed de DagCol");

  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error("Defina ADMIN_EMAIL y ADMIN_PASSWORD en server/.env");
  }

  await prisma.reporteCiudadano.deleteMany({});
  await prisma.incidenteDano.deleteMany({});
  await prisma.planRecuperacion.deleteMany({});
  await prisma.infraestructuraCritica.deleteMany({});
  await prisma.usuario.deleteMany({});

  await prisma.usuario.create({
    data: {
      email: ADMIN_EMAIL,
      password_hash: await bcryptjs.hash(ADMIN_PASSWORD, 10),
      nombre: "Coordinador de Emergencias",
      rol: "coordinador"
    }
  });
  console.log(`Coordinador creado: ${ADMIN_EMAIL}`);

  const filasInfra = [];
  for (const [nombre, tipo, gpsLat, gpsLon, poblacionDependiente, distrito] of INFRAESTRUCTURA) {
    filasInfra.push(
      await prisma.infraestructuraCritica.create({
        data: { nombre, tipo, gpsLat, gpsLon, poblacionDependiente, distrito }
      })
    );
  }
  console.log(`${filasInfra.length} puntos de infraestructura crítica`);
  const infraServicio = filasInfra.map(infraestructuraParaServicio);

  const contadorPorDistrito = {};
  const ahora = Date.now();
  for (const [indice, inc] of INCIDENTES.entries()) {
    const cercana = buscarInfraestructuraCercana(inc.lat, inc.lon, infraServicio, 500, 1500);
    const criticidad = calcularIndiceCriticidad({
      severidad: inc.sev,
      infraestructurasCercanas: cercana,
      poblacionAfectada: inc.poblacion,
      cantidadReportes: inc.reportes
    });

    contadorPorDistrito[inc.distrito] = (contadorPorDistrito[inc.distrito] || 0) + 1;
    const creadoEn = new Date(ahora - (indice + 1) * 5 * 3600 * 1000);

    await prisma.incidenteDano.create({
      data: {
        tipoInfraestructura: inc.tipo,
        severidad: inc.sev,
        diagnostico: inc.diag,
        costoEstimadoSoles: inc.costo,
        poblacionAfectada: inc.poblacion,
        cuadrillasRequeridas: inc.cuadrillas,
        gpsLat: inc.lat,
        gpsLon: inc.lon,
        indiceCriticidad: criticidad.indice,
        numeroReportes: inc.reportes,
        estado: inc.estado,
        distrito: inc.distrito,
        maquinariaMateriales: { maquinaria: inc.maq, materiales: inc.mat },
        metadata: {
          codigo_expediente: formatearExpediente(inc.distrito, contadorPorDistrito[inc.distrito]),
          titulo: inc.titulo,
          infraestructura_cercana_500m: resumirCercanas(cercana),
          desglose_criticidad: criticidad.desglose
        },
        createdAt: creadoEn,
        reportesCiudadanos: {
          create: Array.from({ length: inc.reportes }, (_, k) => ({
            gpsLat: inc.lat + (k % 2 ? 1 : -1) * k * 0.00005,
            gpsLon: inc.lon + (k % 2 ? -1 : 1) * k * 0.00005,
            estadoSincronizacion: "SINCRONIZADO",
            createdAt: new Date(creadoEn.getTime() + k * 40 * 60 * 1000)
          }))
        }
      }
    });
    console.log(
      `  ${formatearExpediente(inc.distrito, contadorPorDistrito[inc.distrito])}  ${inc.tipo.padEnd(24)} criticidad ${criticidad.indice}/100`
    );
  }
  console.log(`${INCIDENTES.length} incidentes iniciales`);
  console.log("Seed completado");
}

main()
  .catch((e) => {
    console.error("Error en seed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
