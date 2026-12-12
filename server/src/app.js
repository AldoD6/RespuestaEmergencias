// server/src/app.js - Backend Express con Prisma + servicios puros

import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

import { attachUser, requerirCoordinador, requerirAutenticacion, login } from "./auth.js";
import { prisma } from "./prisma.js";
import {
  buscarInfraestructuraCercana,
  buscarIncidenteDuplicado
} from "./services/geoespacial.js";
import { calcularIndiceCriticidad } from "./services/criticidad.js";
import { optimizarPlanRecuperacion } from "./services/optimizador.js";
import { analizarImagenInfraestructura } from "./services/visionIa.js";
import { validarDniPeruano, validarGeocercaLambayeque } from "./services/seguridad.js";
import { consultarDniReniec, formatearNombreCompleto } from "./services/consultaDni.js";
import {
  infraestructuraParaServicio,
  incidenteParaServicio,
  resumirCercanas,
  formatearExpediente
} from "./infra.js";

// === CONSTANTES ===

const ESTADOS = ["REPORTADO", "EN_EVALUACION", "APROBADO_PLAN", "EN_REPARACION", "RECUPERADO"];
const ESTADOS_ACTIVOS = ["REPORTADO", "EN_EVALUACION", "APROBADO_PLAN"];
const TIPOS_INCIDENTE = [
  "VIA",
  "PUENTE",
  "DRENAJE",
  "RED_ELECTRICA",
  "ESTABLECIMIENTO_PUBLICO",
  "AGUA_POTABLE"
];

const RADIO_DEDUPLICACION_M = 50;
const RADIO_CRITICO_M = 500;
const RADIO_INFLUENCIA_M = 1500;
// ~0.001 grado de latitud = 111 m. Se usa solo para acotar consultas en la base.
const GRADOS_CAJA_DEDUPLICACION = 0.001;
const GRADOS_CAJA_INFRAESTRUCTURA = 0.02;
// Limites del optimizador (la mochila 2D crece con presupuesto x cuadrillas x obras).
const OPTIMIZADOR_MAX_PRESUPUESTO = 2_000_000;
const OPTIMIZADOR_MAX_CUADRILLAS = 20;
const OPTIMIZADOR_MAX_CANDIDATOS = 100;

// === ESQUEMAS ZOD ===

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200)
});

const triageSchema = z.object({
  imagenBase64: z.string().min(1).max(8_000_000),
  mimeType: z.string().default("image/jpeg"),
  descripcionOpcional: z.string().max(1000).optional().default(""),
  distrito: z.string().default("Lambayeque"),
  dniReportante: z.string().optional()
});

// La foto viaja comprimida como data URL (reporte offline) o como URL https.
const fotoUrlSchema = z
  .string()
  .max(900_000)
  .refine((v) => /^data:image\/[a-z+.-]+;base64,/i.test(v) || /^https?:\/\//i.test(v), {
    message: "fotoUrl debe ser una data URL de imagen o una URL http(s)"
  });

const reporteSchema = z.object({
  clientId: z.string().optional(),
  tipoInfraestructura: z.enum(TIPOS_INCIDENTE),
  gpsLat: z.coerce.number().min(-90).max(90).optional(),
  gpsLon: z.coerce.number().min(-180).max(180).optional(),
  latitud: z.coerce.number().min(-90).max(90).optional(),
  longitud: z.coerce.number().min(-180).max(180).optional(),
  fotoUrl: fotoUrlSchema.optional(),
  fotoBase64: z.string().max(900_000).optional(),
  mimeType: z.string().default("image/jpeg").optional(),
  descripcion: z.string().max(1000).nullish().default(""),
  direccionReferencia: z.string().max(500).nullish().default(""),
  distrito: z.string().min(1).max(60).default("Lambayeque"),
  dniReportante: z.string().optional(),
  nombreReportante: z.string().max(200).optional(),
  reportadoPor: z.string().max(200).optional(),
  triajeDiagnostico: z
    .object({
      severidad: z.coerce.number().min(1).max(5),
      tituloSugerido: z.string().max(200),
      diagnosticoTecnico: z.string().max(2000),
      maquinariaSugerida: z.array(z.string()).max(20),
      materialesSugeridos: z.array(z.string()).max(20),
      costoEstimadoSoles: z.coerce.number().min(0),
      cuadrillasRequeridas: z.coerce.number().min(1).max(3),
      poblacionAfectadaEstimada: z.coerce.number().min(0),
      riesgoColapso: z.string().optional(),
      confianza: z.number().optional(),
      modoAnalisis: z.string().optional()
    })
    .optional()
});

const estadoSchema = z.object({ estado: z.enum(ESTADOS) });

const optimizadorSchema = z.object({
  presupuestoSoles: z.number().min(1).max(OPTIMIZADOR_MAX_PRESUPUESTO),
  maxCuadrillas: z.number().int().min(1).max(OPTIMIZADOR_MAX_CUADRILLAS),
  distrito: z.string().optional()
});

const planSchema = z.object({
  presupuestoSoles: z.number().min(1).max(OPTIMIZADOR_MAX_PRESUPUESTO),
  numCuadrillas: z.number().int().min(1).max(OPTIMIZADOR_MAX_CUADRILLAS),
  obrasSeleccionadas: z.array(z.string().min(1)).min(1).max(OPTIMIZADOR_MAX_CANDIDATOS)
});

// === HELPERS ===

const wrap = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const redondearEntre = (valor, min, max) => Math.min(max, Math.max(min, Math.round(Number(valor) || min)));

function extraerImagenDeDataUrl(fotoUrl) {
  const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(fotoUrl ?? "");
  return m ? { mimeType: m[1], imagenBase64: m[2] } : null;
}

/** Gemini puede devolver decimales; las columnas son enteras. */
function normalizarTriaje(t) {
  return {
    ...t,
    severidad: redondearEntre(t.severidad, 1, 5),
    cuadrillasRequeridas: redondearEntre(t.cuadrillasRequeridas, 1, 3),
    costoEstimadoSoles: Math.max(0, Math.round(Number(t.costoEstimadoSoles) || 0)),
    poblacionAfectadaEstimada: Math.max(0, Math.round(Number(t.poblacionAfectadaEstimada) || 0))
  };
}

async function infraestructuraCercanaA(lat, lon) {
  const filas = await prisma.infraestructuraCritica.findMany({
    where: {
      gpsLat: { gte: lat - GRADOS_CAJA_INFRAESTRUCTURA, lte: lat + GRADOS_CAJA_INFRAESTRUCTURA },
      gpsLon: { gte: lon - GRADOS_CAJA_INFRAESTRUCTURA, lte: lon + GRADOS_CAJA_INFRAESTRUCTURA }
    }
  });
  return buscarInfraestructuraCercana(
    lat,
    lon,
    filas.map(infraestructuraParaServicio),
    RADIO_CRITICO_M,
    RADIO_INFLUENCIA_M
  );
}

/** EXP-TUC-001: correlativo por distrito, verificando que el codigo no exista. */
async function siguienteExpediente(distrito) {
  let numero = (await prisma.incidenteDano.count({ where: { distrito } })) + 1;
  for (let intentos = 0; intentos < 50; intentos++, numero++) {
    const codigo = formatearExpediente(distrito, numero);
    const existe = await prisma.incidenteDano.findFirst({
      where: { metadata: { path: ["codigo_expediente"], equals: codigo } },
      select: { id: true }
    });
    if (!existe) return codigo;
  }
  return `${formatearExpediente(distrito, numero)}-${Date.now() % 1000}`;
}

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// === APP ===

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN?.split(",") || "*"
    })
  );
  app.use(express.json({ limit: "10mb" }));
  app.use(attachUser);

  // Rate limits
  const generalLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    message: { error: "Demasiadas solicitudes" }
  });

  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { error: "Demasiados intentos de login" }
  });

  const triageLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 50,
    message: { error: "Demasiados análisis, espere un minuto" }
  });

  app.use("/api", generalLimit);

  // === HEALTH ===

  app.get(
    "/api/salud",
    wrap(async (_req, res) => {
      try {
        await prisma.$queryRaw`SELECT 1`;
        res.json({
          ok: true,
          timestamp: new Date().toISOString(),
          base_datos: "conectada"
        });
      } catch {
        res.status(503).json({ ok: false, error: "Base de datos no disponible" });
      }
    })
  );

  // === AUTENTICACIÓN ===

  app.post(
    "/api/auth/login",
    loginLimit,
    wrap(async (req, res) => {
      const data = loginSchema.safeParse(req.body);
      if (!data.success) {
        return res.status(400).json({ error: "Datos inválidos", details: data.error.issues });
      }

      const result = await login(data.data.email, data.data.password);
      if (!result) {
        return res.status(401).json({ error: "Credenciales incorrectas" });
      }

      res.json(result);
    })
  );

  app.get(
    "/api/auth/perfil",
    requerirAutenticacion,
    wrap(async (req, res) => {
      const usuario = await prisma.usuario.findUnique({
        where: { id: req.user.sub },
        select: { id: true, email: true, nombre: true, rol: true }
      });
      if (!usuario) return res.status(404).json({ error: "Usuario no encontrado" });
      res.json(usuario);
    })
  );

  // === RESUMEN / KPIs ===

  app.get(
    "/api/resumen",
    wrap(async (_req, res) => {
      res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.set("Pragma", "no-cache");
      res.set("Expires", "0");
      
      const activos = await prisma.incidenteDano.findMany({
        where: { estado: { in: ESTADOS_ACTIVOS } },
        select: {
          indiceCriticidad: true,
          poblacionAfectada: true,
          costoEstimadoSoles: true,
          distrito: true
        }
      });

      const incidentesPorDistrito = {};
      for (const i of activos) {
        incidentesPorDistrito[i.distrito] = (incidentesPorDistrito[i.distrito] || 0) + 1;
      }

      const obrasRecuperadas = await prisma.incidenteDano.count({ where: { estado: "RECUPERADO" } });

      res.json({
        totalIncidentesActivos: activos.length,
        incidentesCriticos: activos.filter((i) => i.indiceCriticidad >= 75).length,
        obrasRecuperadas,
        poblacionTotalAfectada: activos.reduce((s, i) => s + (i.poblacionAfectada || 0), 0),
        presupuestoTotalRequerido: activos.reduce((s, i) => s + (i.costoEstimadoSoles || 0), 0),
        incidentesPorDistrito
      });
    })
  );

  // === INFRAESTRUCTURA CRÍTICA ===

  app.get(
    "/api/infraestructura-critica",
    wrap(async (req, res) => {
      const { distrito, tipo } = req.query;

      const infraestructuras = await prisma.infraestructuraCritica.findMany({
        where: {
          ...(typeof distrito === "string" && distrito && { distrito }),
          ...(typeof tipo === "string" && tipo && { tipo })
        },
        orderBy: { createdAt: "desc" }
      });

      res.json(infraestructuras);
    })
  );

  // === INCIDENTES ===

  app.get(
    "/api/incidentes",
    wrap(async (req, res) => {
      res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.set("Pragma", "no-cache");
      res.set("Expires", "0");
      
      const { distrito, estado, tipo } = req.query;

      const incidentes = await prisma.incidenteDano.findMany({
        where: {
          ...(typeof distrito === "string" && distrito && { distrito }),
          ...(typeof estado === "string" && estado && { estado }),
          ...(typeof tipo === "string" && tipo && { tipoInfraestructura: tipo })
        },
        orderBy: { indiceCriticidad: "desc" },
        take: 500
      });

      res.json(incidentes);
    })
  );

  app.get(
    "/api/incidentes/:id",
    wrap(async (req, res) => {
      const incidente = await prisma.incidenteDano.findUnique({
        where: { id: req.params.id },
        include: {
          reportesCiudadanos: { 
            orderBy: { createdAt: "desc" } // Más reciente primero
          },
          planRecuperacion: true
        }
      });

      if (!incidente) {
        return res.status(404).json({ error: "Incidente no encontrado" });
      }

      // Enmascarar DNI si no es coordinador autenticado
      const esCoordinador = req.user && req.user.rol === "coordinador";
      const reportesCiudadanos = incidente.reportesCiudadanos.map((r) => ({
        ...r,
        dniReportante: esCoordinador 
          ? r.dniReportante 
          : r.dniReportante 
            ? `${r.dniReportante.slice(0, 2)}${"*".repeat(r.dniReportante.length - 4)}${r.dniReportante.slice(-2)}`
            : null
      }));

      res.json({
        ...incidente,
        reportesCiudadanos,
        infraestructurasCercanas: incidente.metadata?.infraestructura_cercana_500m || [],
        desgloseCriticidad: incidente.metadata?.desglose_criticidad || null
      });
    })
  );

  // === TRIAJE CON IA DE VISIÓN ===

  app.post(
    "/api/triaje-imagen",
    triageLimit,
    wrap(async (req, res) => {
      const data = triageSchema.safeParse(req.body);
      if (!data.success) {
        return res.status(400).json({ error: "Datos inválidos", details: data.error.issues });
      }

      // === QUOTA CHECK: Si viene dniReportante, verificar límite 24h ===
      if (data.data.dniReportante && validarDniPeruano(data.data.dniReportante)) {
        const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const reportes24h = await prisma.reporteCiudadano.count({
          where: {
            dniReportante: data.data.dniReportante,
            createdAt: { gte: hace24h }
          }
        });

        const LIMITE_24H = 4;
        if (reportes24h >= LIMITE_24H) {
          return res.status(429).json({
            error: "Límite de reportes alcanzado",
            mensaje: `Has alcanzado el límite de ${LIMITE_24H} reportes en 24 horas. Intenta mañana.`,
            cuota: {
              usados24h: reportes24h,
              limite24h: LIMITE_24H,
              restantes24h: 0
            }
          });
        }
      }

      const analisis = await analizarImagenInfraestructura(data.data);
      res.json(analisis);
    })
  );

  // === POST INCIDENTE (OFFLINE-FIRST, IDEMPOTENTE POR clientId) ===

  app.post(
    "/api/incidentes",
    wrap(async (req, res) => {
      const parsed = reporteSchema.safeParse(req.body);
      if (!parsed.success) {
        const detallesLegibles = parsed.error.issues.map(issue => ({
          campo: issue.path.join('.') || 'raíz',
          problema: issue.message,
          valor: req.body[issue.path[0]]
        }));
        console.warn(`[POST /api/incidentes] Validación fallida:`, JSON.stringify(detallesLegibles));
        return res.status(400).json({ 
          error: "Datos inválidos", 
          detalles: detallesLegibles 
        });
      }
      let datos = parsed.data;

      // Convertir fotoBase64 + mimeType a fotoUrl si no hay fotoUrl
      if (!datos.fotoUrl && datos.fotoBase64) {
        const mimeType = datos.mimeType || "image/jpeg";
        datos.fotoUrl = `data:${mimeType};base64,${datos.fotoBase64}`;
      }

      // Normalizar campos de coordenadas (latitud/longitud -> gpsLat/gpsLon)
      if (!datos.gpsLat && datos.latitud !== undefined) {
        datos.gpsLat = datos.latitud;
      }
      if (!datos.gpsLon && datos.longitud !== undefined) {
        datos.gpsLon = datos.longitud;
      }

      // Validar que tenemos coordenadas
      if (datos.gpsLat === undefined || datos.gpsLon === undefined) {
        return res.status(400).json({ 
          error: "Datos inválidos", 
          details: "Se requieren coordenadas GPS (gpsLat/gpsLon o latitud/longitud)" 
        });
      }

      // === VALIDACIÓN 1: DNI Peruano (requerido para nuevos reportes) ===
      if (!datos.dniReportante || !validarDniPeruano(datos.dniReportante)) {
        return res.status(400).json({
          error: "DNI de reportante inválido o faltante",
          detalles: "Ingrese un DNI válido de 8 dígitos. Se rechazan números repetidos y secuencias triviales."
        });
      }

      // === VALIDACIÓN 2: Geocerca de Lambayeque ===
      if (!validarGeocercaLambayeque(datos.gpsLat, datos.gpsLon)) {
        return res.status(400).json({
          error: "Ubicación fuera del corredor Lambayeque",
          detalles: "El reporte debe estar dentro de los límites geográficos de Lambayeque (-7.25 a -5.45 lat, -80.75 a -79.10 lon)"
        });
      }

      // === VALIDACIÓN 3: Cuota anti-spam (máximo 4 reportes por DNI en 24 horas) ===
      const hace24horas = new Date(Date.now() - 24 * 3600 * 1000);
      const reportesRecientes = await prisma.reporteCiudadano.count({
        where: {
          dniReportante: datos.dniReportante,
          createdAt: { gte: hace24horas }
        }
      });

      if (reportesRecientes >= 4) {
        return res.status(429).json({
          error: "Límite diario alcanzado: máximo 4 reportes cada 24 horas por DNI."
        });
      }

      // 1. Idempotencia: un reintento con el mismo clientId devuelve el incidente ya creado.
      const respuestaRepetida = async () => {
        const previo = await prisma.reporteCiudadano.findUnique({
          where: { clientId: datos.clientId },
          include: { incidente: true }
        });
        if (!previo) return null;
        return {
          repetido: true,
          fusionado: previo.incidente.numeroReportes > 1,
          incidente: previo.incidente
        };
      };

      if (datos.clientId) {
        const previo = await respuestaRepetida();
        if (previo) return res.status(200).json(previo);
      }

      // 2. Triaje: el del cliente, o el servidor (con la foto si viene como data URL).
      let triaje = datos.triajeDiagnostico;
      if (!triaje) {
        const imagen = extraerImagenDeDataUrl(datos.fotoUrl);
        triaje = await analizarImagenInfraestructura({
          imagenBase64: imagen?.imagenBase64 ?? "",
          mimeType: imagen?.mimeType ?? "image/jpeg",
          descripcionOpcional: datos.descripcion,
          distrito: datos.distrito
        });
      }

      // === VALIDACIÓN 4: Rechazo si Gemini determina esInfraestructuraValida === false ===
      if (triaje.esInfraestructuraValida === false) {
        return res.status(422).json({
          error: "Imagen rechazada",
          motivoRechazo: triaje.motivoRechazo || "La imagen no corresponde a infraestructura dañada."
        });
      }

      triaje = normalizarTriaje(triaje);

      // Datos del reporte que "Mis Reportes" muestra (no hay columnas propias; viven en el JSON).
      const metadataTriaje = {
        modoAnalisis: triaje.modoAnalisis ?? null,
        confianza: triaje.confianza ?? null,
        riesgoColapso: triaje.riesgoColapso ?? null,
        tituloSugerido: triaje.tituloSugerido ?? null,
        diagnosticoTecnico: triaje.diagnosticoTecnico ?? null,
        direccionReferencia: datos.direccionReferencia?.trim() || null,
        descripcion: datos.descripcion?.trim() || null
      };

      const cercana = await infraestructuraCercanaA(datos.gpsLat, datos.gpsLon);

      // 3. Deduplicación: mismo tipo dentro de 50 m de un incidente activo.
      const candidatos = await prisma.incidenteDano.findMany({
        where: {
          estado: { in: ESTADOS_ACTIVOS },
          tipoInfraestructura: datos.tipoInfraestructura,
          gpsLat: {
            gte: datos.gpsLat - GRADOS_CAJA_DEDUPLICACION,
            lte: datos.gpsLat + GRADOS_CAJA_DEDUPLICACION
          },
          gpsLon: {
            gte: datos.gpsLon - GRADOS_CAJA_DEDUPLICACION,
            lte: datos.gpsLon + GRADOS_CAJA_DEDUPLICACION
          }
        }
      });

      const duplicado = buscarIncidenteDuplicado(
        datos.gpsLat,
        datos.gpsLon,
        datos.tipoInfraestructura,
        candidatos.map(incidenteParaServicio),
        RADIO_DEDUPLICACION_M
      );

      try {
        if (duplicado) {
          // === FUSIONAR ===
          const existente = candidatos.find((c) => c.id === duplicado.id);
          const numeroReportes = existente.numeroReportes + 1;
          const severidad = Math.max(existente.severidad, triaje.severidad);
          const poblacionAfectada = Math.max(existente.poblacionAfectada, triaje.poblacionAfectadaEstimada);

          const criticidad = calcularIndiceCriticidad({
            severidad,
            infraestructurasCercanas: cercana,
            poblacionAfectada,
            cantidadReportes: numeroReportes
          });

          const [, incidente] = await prisma.$transaction([
            prisma.reporteCiudadano.create({
              data: {
                incidenteId: existente.id,
                fotoUrl: datos.fotoUrl || "",
                gpsLat: datos.gpsLat,
                gpsLon: datos.gpsLon,
                clientId: datos.clientId,
                dniReportante: datos.dniReportante,
                nombreReportante: datos.nombreReportante,
                reporterId: req.user?.sub,
                estadoSincronizacion: "SINCRONIZADO",
                metadata_triaje: metadataTriaje
              }
            }),
            prisma.incidenteDano.update({
              where: { id: existente.id },
              data: {
                numeroReportes,
                severidad,
                poblacionAfectada,
                indiceCriticidad: criticidad.indice,
                metadata: {
                  ...(existente.metadata ?? {}),
                  infraestructura_cercana_500m: resumirCercanas(cercana),
                  desglose_criticidad: criticidad.desglose
                }
              }
            })
          ]);

          return res.status(200).json({ 
            fusionado: true, 
            repetido: false, 
            incidente,
            codigoExpediente: incidente.metadata?.codigo_expediente || `INC-${incidente.id.slice(0, 8).toUpperCase()}`
          });
        }

        // === CREAR NUEVO ===
        const criticidad = calcularIndiceCriticidad({
          severidad: triaje.severidad,
          infraestructurasCercanas: cercana,
          poblacionAfectada: triaje.poblacionAfectadaEstimada,
          cantidadReportes: 1
        });

        const incidente = await prisma.incidenteDano.create({
          data: {
            tipoInfraestructura: datos.tipoInfraestructura,
            severidad: triaje.severidad,
            diagnostico: triaje.diagnosticoTecnico,
            costoEstimadoSoles: triaje.costoEstimadoSoles,
            poblacionAfectada: triaje.poblacionAfectadaEstimada,
            cuadrillasRequeridas: triaje.cuadrillasRequeridas,
            gpsLat: datos.gpsLat,
            gpsLon: datos.gpsLon,
            indiceCriticidad: criticidad.indice,
            numeroReportes: 1,
            estado: "REPORTADO",
            distrito: datos.distrito,
            maquinariaMateriales: {
              maquinaria: triaje.maquinariaSugerida,
              materiales: triaje.materialesSugeridos
            },
            metadata: {
              codigo_expediente: await siguienteExpediente(datos.distrito),
              titulo: triaje.tituloSugerido,
              infraestructura_cercana_500m: resumirCercanas(cercana),
              desglose_criticidad: criticidad.desglose
            },
            reportesCiudadanos: {
              create: {
                fotoUrl: datos.fotoUrl || "",
                gpsLat: datos.gpsLat,
                gpsLon: datos.gpsLon,
                clientId: datos.clientId,
                dniReportante: datos.dniReportante,
                nombreReportante: datos.nombreReportante,
                reporterId: req.user?.sub,
                estadoSincronizacion: "SINCRONIZADO",
                metadata_triaje: metadataTriaje
              }
            }
          }
        });

        return res.status(201).json({ 
          fusionado: false, 
          repetido: false, 
          incidente,
          codigoExpediente: incidente.metadata?.codigo_expediente || `INC-${incidente.id.slice(0, 8).toUpperCase()}`
        });
      } catch (error) {
        // Dos envíos simultáneos con el mismo clientId: el segundo choca con la restricción única.
        if (error?.code === "P2002" && datos.clientId) {
          const previo = await respuestaRepetida();
          if (previo) return res.status(200).json(previo);
        }
        throw error;
      }
    })
  );

  // === ACTUALIZAR ESTADO INCIDENTE ===

  app.patch(
    "/api/incidentes/:id/estado",
    requerirCoordinador,
    wrap(async (req, res) => {
      const data = estadoSchema.safeParse(req.body);
      if (!data.success) {
        return res.status(400).json({ error: "Estado inválido" });
      }

      try {
        const incidente = await prisma.incidenteDano.update({
          where: { id: req.params.id },
          data: { estado: data.data.estado }
        });
        res.json(incidente);
      } catch (error) {
        if (error?.code === "P2025") return res.status(404).json({ error: "Incidente no encontrado" });
        throw error;
      }
    })
  );

  // === SIMULADOR / OPTIMIZADOR ===

  app.post(
    "/api/simulador/optimizar",
    wrap(async (req, res) => {
      const data = optimizadorSchema.safeParse(req.body);
      if (!data.success) {
        return res.status(400).json({ error: "Datos inválidos", details: data.error.issues });
      }

      const incidentesElegibles = await prisma.incidenteDano.findMany({
        where: {
          estado: { in: ESTADOS_ACTIVOS },
          ...(data.data.distrito && { distrito: data.data.distrito })
        },
        orderBy: { indiceCriticidad: "desc" },
        take: OPTIMIZADOR_MAX_CANDIDATOS
      });

      res.json(
        optimizarPlanRecuperacion(incidentesElegibles, data.data.presupuestoSoles, data.data.maxCuadrillas)
      );
    })
  );

  // === PLANES DE RECUPERACIÓN ===

  app.get(
    "/api/planes",
    wrap(async (_req, res) => {
      const planes = await prisma.planRecuperacion.findMany({
        orderBy: { fechaGeneracion: "desc" },
        take: 100
      });
      res.json(planes);
    })
  );

  app.post(
    "/api/planes",
    requerirCoordinador,
    wrap(async (req, res) => {
      const data = planSchema.safeParse(req.body);
      if (!data.success) {
        return res.status(400).json({ error: "Datos inválidos", details: data.error.issues });
      }
      const { presupuestoSoles, numCuadrillas, obrasSeleccionadas } = data.data;
      const ids = [...new Set(obrasSeleccionadas)];

      // El servidor recalcula todo a partir de la base; no confía en cifras del cliente.
      const obras = await prisma.incidenteDano.findMany({
        where: { id: { in: ids }, estado: { in: ESTADOS_ACTIVOS } }
      });
      if (obras.length !== ids.length) {
        return res.status(422).json({ error: "Hay obras inexistentes o que ya no están activas" });
      }

      const costo = obras.reduce((s, o) => s + o.costoEstimadoSoles, 0);
      const cuadrillas = obras.reduce((s, o) => s + o.cuadrillasRequeridas, 0);
      if (costo > presupuestoSoles) {
        return res.status(422).json({ error: "Las obras superan el presupuesto indicado" });
      }
      if (cuadrillas > numCuadrillas) {
        return res.status(422).json({ error: "Las obras superan las cuadrillas indicadas" });
      }

      const criticidadTotal = await prisma.incidenteDano.aggregate({
        where: { estado: { in: ESTADOS_ACTIVOS } },
        _sum: { indiceCriticidad: true }
      });
      const sumaSeleccion = obras.reduce((s, o) => s + o.indiceCriticidad, 0);
      const indiceRecuperacion = criticidadTotal._sum.indiceCriticidad
        ? Math.round((sumaSeleccion / criticidadTotal._sum.indiceCriticidad) * 100)
        : 0;

      const plan = await prisma.$transaction(async (tx) => {
        const creado = await tx.planRecuperacion.create({
          data: {
            presupuestoSoles,
            numCuadrillas,
            indiceRecuperacion,
            poblacionBeneficiada: obras.reduce((s, o) => s + o.poblacionAfectada, 0),
            obrasSeleccionadas: obras.map((o) => ({
              id: o.id,
              codigoExpediente: o.metadata?.codigo_expediente ?? null,
              tipoInfraestructura: o.tipoInfraestructura,
              distrito: o.distrito,
              costoEstimadoSoles: o.costoEstimadoSoles,
              cuadrillasRequeridas: o.cuadrillasRequeridas,
              indiceCriticidad: o.indiceCriticidad
            }))
          }
        });
        await tx.incidenteDano.updateMany({
          where: { id: { in: ids } },
          data: { estado: "APROBADO_PLAN", cuadrilla_asignada_id: creado.id }
        });
        return creado;
      });

      res.status(201).json(plan);
    })
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // ENDPOINTS CIUDADANOS (SIN AUTENTICACIÓN)
  // ═══════════════════════════════════════════════════════════════════════════

  // GET /api/ciudadano/dni/:dni - Verificación DNI con caché persistente en Neon
  app.get(
    "/api/ciudadano/dni/:dni",
    asyncHandler(async (req, res) => {
      const { dni } = req.params;

      // Validar formato DNI
      if (!validarDniPeruano(dni)) {
        return res.status(400).json({ error: "DNI inválido (debe ser 8 dígitos numéricos)" });
      }

      // 1. Contar reportes en últimas 24 horas
      const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const reportes24h = await prisma.reporteCiudadano.count({
        where: {
          dniReportante: dni,
          createdAt: { gte: hace24h }
        }
      });

      const LIMITE_24H = 4;
      const restantes = Math.max(0, LIMITE_24H - reportes24h);

      // La cuota cambia con cada reporte: nunca debe servirse desde caché.
      res.set("Cache-Control", "no-store");

      // 2. Buscar en caché Neon primero
      let ciudadano = await prisma.ciudadanoVerificado.findUnique({
        where: { dni }
      });

      if (ciudadano) {
        // ✅ Caché hit: responder sin consumir API
        return res.json({
          dni,
          nombreCompleto: ciudadano.nombreCompleto,
          fuente: "CACHE_BD",
          cuota: {
            usados24h: reportes24h,
            limite24h: LIMITE_24H,
            restantes24h: restantes
          }
        });
      }

      // 3. Si no existe en caché, consultar ApiPeru
      let nombreCompleto = null;
      let fuente = "VERIFICACION_MANUAL";

      try {
        const datosReniec = await consultarDniReniec(dni);
        if (datosReniec && datosReniec.nombreCompleto) {
          nombreCompleto = datosReniec.nombreCompleto;
          fuente = "API_RENIEC";

          // Guardar en caché para próximas consultas
          await prisma.ciudadanoVerificado.upsert({
            where: { dni },
            update: {
              nombreCompleto,
              nombres: datosReniec.nombres,
              apellidoPaterno: datosReniec.apellidoPaterno,
              apellidoMaterno: datosReniec.apellidoMaterno,
              fuente: "API_RENIEC"
            },
            create: {
              dni,
              nombreCompleto,
              nombres: datosReniec.nombres,
              apellidoPaterno: datosReniec.apellidoPaterno,
              apellidoMaterno: datosReniec.apellidoMaterno,
              fuente: "API_RENIEC"
            }
          });
        }
      } catch (error) {
        console.warn(`Error consultando ApiPeru para DNI ${dni}:`, error.message);
        // Continuar con verificación manual
      }

      res.json({
        dni,
        nombreCompleto,
        fuente,
        cuota: {
          usados24h: reportes24h,
          limite24h: LIMITE_24H,
          restantes24h: restantes
        }
      });
    })
  );

  // GET /api/ciudadano/mis-reportes/:dni - Historial del ciudadano
  app.get(
    "/api/ciudadano/mis-reportes/:dni",
    asyncHandler(async (req, res) => {
      const { dni } = req.params;

      if (!validarDniPeruano(dni)) {
        return res.status(400).json({ error: "DNI inválido" });
      }

      // Un elemento por reporte enviado por este DNI (si dos se fusionaron en un mismo
      // incidente, ambos aparecen con el mismo expediente). El estado es el actual del incidente.
      const reportes = await prisma.reporteCiudadano.findMany({
        where: { dniReportante: dni },
        select: {
          id: true,
          fotoUrl: true,
          gpsLat: true,
          gpsLon: true,
          metadata_triaje: true,
          createdAt: true,
          incidente: {
            select: {
              id: true,
              tipoInfraestructura: true,
              estado: true,
              severidad: true,
              indiceCriticidad: true,
              diagnostico: true,
              distrito: true,
              metadata: true,
              updatedAt: true
            }
          }
        },
        orderBy: { createdAt: "desc" },
        take: 50 // Limitar a últimos 50 reportes
      });

      const resultado = reportes.map((r) => {
        const incidente = r.incidente;
        const meta = r.metadata_triaje ?? {};
        return {
          id: r.id,
          codigoExpediente: incidente.metadata?.codigo_expediente || `INC-${incidente.id.slice(0, 8).toUpperCase()}`,
          titulo:
            meta.tituloSugerido ||
            incidente.metadata?.titulo ||
            `${incidente.tipoInfraestructura.replace("_", " ")} - ${incidente.distrito}`,
          tipoInfraestructura: incidente.tipoInfraestructura,
          estado: incidente.estado,
          severidad: incidente.severidad,
          indiceCriticidad: incidente.indiceCriticidad,
          // Ubicación que marcó el ciudadano (el incidente conserva la del primer reporte fusionado).
          gpsLat: r.gpsLat,
          gpsLon: r.gpsLon,
          distrito: incidente.distrito,
          direccionReferencia:
            meta.direccionReferencia || `${incidente.distrito} (${r.gpsLat.toFixed(4)}, ${r.gpsLon.toFixed(4)})`,
          fotoUrl: r.fotoUrl || "",
          diagnosticoIa: meta.diagnosticoTecnico || incidente.diagnostico || "",
          creadoEn: r.createdAt.toISOString(),
          actualizadoEn: incidente.updatedAt.toISOString()
        };
      });

      // Datos personales y cambiantes: nunca desde caché del navegador, del service worker o de un CDN.
      res.set("Cache-Control", "no-store");
      res.json(resultado);
    })
  );

  // === ERROR HANDLER ===

  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "JSON inválido" });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "La solicitud es demasiado grande" });
    }
    console.error(err);
    res.status(500).json({ error: "Error interno del servidor" });
  });

  return app;
}
