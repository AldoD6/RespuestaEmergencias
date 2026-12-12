// Tipos de dominio de DagCol.
// Reflejan las respuestas reales del backend (server/src/app.js, server/prisma/schema.prisma
// y los servicios en server/src/services). Si cambia el backend, cambian aquí.

// ───────── Catálogos ─────────

export const DISTRITOS = ['Chiclayo', 'Lambayeque', 'Mochumí', 'Túcume', 'Íllimo', 'Pacora', 'Jayanca'] as const;
export type Distrito = (typeof DISTRITOS)[number];
export type FiltroDistrito = Distrito | 'Todos';

export const TIPOS_INCIDENTE = [
  'VIA',
  'PUENTE',
  'DRENAJE',
  'RED_ELECTRICA',
  'ESTABLECIMIENTO_PUBLICO',
  'AGUA_POTABLE',
] as const;
export type TipoIncidente = (typeof TIPOS_INCIDENTE)[number];

export const ESTADOS_INCIDENTE = [
  'REPORTADO',
  'EN_EVALUACION',
  'APROBADO_PLAN',
  'EN_REPARACION',
  'RECUPERADO',
] as const;
export type EstadoIncidente = (typeof ESTADOS_INCIDENTE)[number];

export type TipoInfraestructuraCritica =
  | 'hospital'
  | 'posta'
  | 'colegio'
  | 'puente'
  | 'reservorio'
  | 'via'
  | 'red_electrica'
  | 'drenaje'
  | 'agua_potable';

export type ZonaImpacto = 'ZONA_CRITICA' | 'ZONA_INFLUENCIA';
export type RiesgoColapso = 'BAJO' | 'MODERADO' | 'ALTO' | 'INMINENTE';
export type ModoAnalisis = 'GEMINI_VISION' | 'MOTOR_HEURISTICO_RESPALDO';
export type RolUsuario = 'ciudadano' | 'coordinador';
export type MotivoDescarte = 'PRESUPUESTO_INSUFICIENTE' | 'CUADRILLAS_INSUFICIENTES' | 'VALOR_RELATIVO_BAJO';

// ───────── GET /api/resumen ─────────

export interface Resumen {
  totalIncidentesActivos: number;
  incidentesCriticos: number;
  obrasRecuperadas: number;
  poblacionTotalAfectada: number;
  /** Suma del costo estimado de los incidentes activos (brecha de financiamiento). */
  presupuestoTotalRequerido: number;
  incidentesPorDistrito: Record<string, number>;
}

// ───────── GET /api/infraestructura-critica ─────────

export interface InfraestructuraCritica {
  id: string;
  nombre: string;
  tipo: TipoInfraestructuraCritica;
  gpsLat: number;
  gpsLon: number;
  poblacionDependiente: number;
  distrito: string;
  createdAt: string;
}

/** Elemento de `metadata.infraestructura_cercana_500m`. */
export interface InfraestructuraCercana {
  id: string;
  nombre: string;
  tipo: TipoInfraestructuraCritica;
  distanciaMetros: number;
  zona: ZonaImpacto;
}

// ───────── GET /api/incidentes ─────────

export interface DesgloseCriticidad {
  /** 0–40 */ puntosSeveridad: number;
  /** 0–35 */ puntosProximidad: number;
  /** 0–15 */ puntosPoblacion: number;
  /** 0–10 */ puntosRecurrencia: number;
}

export interface MetadataIncidente {
  codigo_expediente?: string;
  titulo?: string;
  infraestructura_cercana_500m?: InfraestructuraCercana[];
  desglose_criticidad?: DesgloseCriticidad;
}

export interface MaquinariaMateriales {
  maquinaria?: string[];
  materiales?: string[];
}

export interface IncidenteDano {
  id: string;
  tipoInfraestructura: TipoIncidente;
  /** 1–5 */
  severidad: number;
  diagnostico: string;
  maquinariaMateriales: MaquinariaMateriales;
  costoEstimadoSoles: number;
  gpsLat: number;
  gpsLon: number;
  /** 0–100 */
  indiceCriticidad: number;
  numeroReportes: number;
  poblacionAfectada: number;
  cuadrillasRequeridas: number;
  estado: EstadoIncidente;
  distrito: string;
  metadata: MetadataIncidente;
  /** Id del plan de recuperación que aprobó la obra. */
  cuadrilla_asignada_id: string | null;
  createdAt: string;
  updatedAt: string;
}

// ───────── GET /api/incidentes/:id ─────────

export interface MetadataTriajeReporte {
  modoAnalisis?: ModoAnalisis | null;
  confianza?: number | null;
  riesgoColapso?: RiesgoColapso | null;
  tituloSugerido?: string | null;
}

export interface ReporteCiudadano {
  id: string;
  incidenteId: string;
  /** Data URL (foto comprimida) o URL http(s). Cadena vacía si no hubo foto. */
  fotoUrl: string;
  gpsLat: number;
  gpsLon: number;
  reporterId: string | null;
  clientId: string | null;
  estadoSincronizacion: string;
  metadata_triaje: MetadataTriajeReporte;
  createdAt: string;
  /** Campos adicionales para trazabilidad */
  dniReportante?: string | null;
  reportadoPor?: string | null;
  descripcion?: string | null;
  origenOffline?: boolean;
}

export interface ObraDelPlan {
  id: string;
  codigoExpediente: string | null;
  tipoInfraestructura: TipoIncidente;
  distrito: string;
  costoEstimadoSoles: number;
  cuadrillasRequeridas: number;
  indiceCriticidad: number;
}

export interface PlanRecuperacion {
  id: string;
  presupuestoSoles: number;
  numCuadrillas: number;
  fechaGeneracion: string;
  obrasSeleccionadas: ObraDelPlan[];
  /** % de la criticidad activa que cubre el plan (0–100). */
  indiceRecuperacion: number;
  poblacionBeneficiada: number;
  createdAt: string;
}

export interface IncidenteDetalle extends IncidenteDano {
  reportesCiudadanos: ReporteCiudadano[];
  planRecuperacion: PlanRecuperacion | null;
  infraestructurasCercanas: InfraestructuraCercana[];
}

// ───────── POST /api/triaje-imagen ─────────

export interface SolicitudTriaje {
  /** Base64 sin el prefijo `data:`. */
  imagenBase64: string;
  mimeType: string;
  descripcionOpcional?: string;
  distrito?: string;
  dniReportante?: string;
}

export interface AnalisisTriaje {
  esInfraestructuraValida?: boolean;
  motivoRechazo?: string | null;
  tipoInfraestructura: TipoIncidente | null;
  /** 1–5 */
  severidad: number | null;
  tituloSugerido: string | null;
  diagnosticoTecnico: string | null;
  riesgoColapso: RiesgoColapso | null;
  maquinariaSugerida: string[] | null;
  materialesSugeridos: string[] | null;
  costoEstimadoSoles: number | null;
  /** 1–3 */
  cuadrillasRequeridas: number | null;
  poblacionAfectadaEstimada: number | null;
  /** 0–100 */
  confianza: number | null;
  modoAnalisis: ModoAnalisis;
}

/** Triaje sin tipoInfraestructura (ya viene en la raíz del reporte). */
export interface TriajeDiagnostico {
  severidad: number | null;
  tituloSugerido: string | null;
  diagnosticoTecnico: string | null;
  riesgoColapso?: RiesgoColapso | null;
  maquinariaSugerida?: string[] | null;
  materialesSugeridos?: string[] | null;
  costoEstimadoSoles?: number | null;
  cuadrillasRequeridas?: number | null;
  poblacionAfectadaEstimada?: number | null;
  confianza?: number | null;
  modoAnalisis?: ModoAnalisis;
}

// ───────── POST /api/incidentes (offline-first) ─────────

export interface NuevoReporte {
  /** UUID generado en el dispositivo; hace idempotente el reintento. */
  clientId: string;
  tipoInfraestructura: TipoIncidente;
  distrito: string;
  descripcion: string;
  gpsLat: number;
  gpsLon: number;
  direccionReferencia: string;
  fotoUrl: string;
  reportadoPor: string;
  /** DNI del reportante (8 dígitos, cadena numérica). Protegido server-side. */
  dniReportante?: string;
  /** Nombre completo del reportante (verificado por API o ingresado manualmente). */
  nombreReportante?: string;
  /** Presente solo si el análisis se hizo con conexión; si falta, lo hace el servidor. */
  triajeDiagnostico?: TriajeDiagnostico;
}

export interface RespuestaCrearIncidente {
  /** El reporte se unió a un incidente existente a menos de 50 m. */
  fusionado: boolean;
  /** El clientId ya estaba registrado (reintento). */
  repetido: boolean;
  incidente: IncidenteDano;
  codigoExpediente: string;
}

// ───────── POST /api/simulador/optimizar ─────────

export interface SolicitudOptimizacion {
  presupuestoSoles: number;
  maxCuadrillas: number;
  distrito?: string;
}

export interface ObraSeleccionada extends IncidenteDano {
  valorOptimizacion: number;
  prioridadEjecucion: number;
  porcentajePresupuesto: number;
}

export interface ObraPostergada extends IncidenteDano {
  valorOptimizacion: number;
  motivoDescarte: MotivoDescarte;
}

export interface ResumenOptimizacion {
  presupuestoUsadoSoles: number;
  presupuestoRestanteSoles: number;
  cuadrillasUsadas: number;
  cuadrillasDisponibles: number;
  cuadrillasRestantes: number;
  totalObrasAprobadas: number;
  poblacionRecuperada: number;
  /** Cantidad de tipos de infraestructura distintos que recuperan las obras elegidas. */
  serviciosEsencialesProtegidos: number;
  /** 0–100 */
  porcentajeImpactoCubierto: number;
  eficienciaPresupuesto: number;
}

export interface ResultadoOptimizacion {
  seleccionados: ObraSeleccionada[];
  descartados: ObraPostergada[];
  resumen: ResumenOptimizacion;
  estadisticas: {
    valorTotalOptimizacion: number;
    valorMaximoPosible: number;
    ratioSeleccion: number;
  };
}

// ───────── /api/planes ─────────

export interface SolicitudPlan {
  presupuestoSoles: number;
  numCuadrillas: number;
  /** Ids de incidentes. El servidor recalcula costos y población. */
  obrasSeleccionadas: string[];
}

// ───────── /api/auth ─────────

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
}

export interface RespuestaLogin {
  token: string;
  usuario: Usuario;
}
