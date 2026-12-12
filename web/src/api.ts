// Cliente HTTP de DagCol. Todas las rutas cuelgan de /api.

import type {
  AnalisisTriaje,
  IncidenteDano,
  IncidenteDetalle,
  InfraestructuraCritica,
  NuevoReporte,
  PlanRecuperacion,
  RespuestaCrearIncidente,
  RespuestaLogin,
  ResultadoOptimizacion,
  Resumen,
  SolicitudOptimizacion,
  SolicitudPlan,
  SolicitudTriaje,
  EstadoIncidente,
  TipoIncidente,
  Usuario,
} from './types/dominio';

// ───────── Sesión ─────────

const CLAVE_TOKEN = 'ia_token';
const CLAVE_USUARIO = 'ia_usuario';
export const EVENTO_SESION_VENCIDA = 'sesion:vencida';

// Usar sessionStorage para coordinadores (más seguro, se limpia al cerrar navegador)
export const obtenerToken = () => {
  // Primero intentar sessionStorage (más seguro)
  let token = sessionStorage.getItem(CLAVE_TOKEN);
  if (token) return token;
  
  // Fallback a localStorage por compatibilidad
  token = localStorage.getItem(CLAVE_TOKEN);
  if (token) {
    // Migrar a sessionStorage
    sessionStorage.setItem(CLAVE_TOKEN, token);
    localStorage.removeItem(CLAVE_TOKEN);
  }
  return token;
};

export function obtenerUsuarioGuardado(): Usuario | null {
  try {
    // Primero intentar sessionStorage
    let crudo = sessionStorage.getItem(CLAVE_USUARIO);
    if (crudo) return JSON.parse(crudo) as Usuario;
    
    // Fallback a localStorage
    crudo = localStorage.getItem(CLAVE_USUARIO);
    if (crudo) {
      const usuario = JSON.parse(crudo) as Usuario;
      // Migrar a sessionStorage
      sessionStorage.setItem(CLAVE_USUARIO, crudo);
      localStorage.removeItem(CLAVE_USUARIO);
      return usuario;
    }
    
    return null;
  } catch {
    return null;
  }
}

export function guardarSesion(token: string, usuario: Usuario) {
  // Guardar en sessionStorage (más seguro)
  sessionStorage.setItem(CLAVE_TOKEN, token);
  sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario));
  
  // Limpiar localStorage por seguridad
  localStorage.removeItem(CLAVE_TOKEN);
  localStorage.removeItem(CLAVE_USUARIO);
}

export function cerrarSesion() {
  sessionStorage.removeItem(CLAVE_TOKEN);
  sessionStorage.removeItem(CLAVE_USUARIO);
  localStorage.removeItem(CLAVE_TOKEN);
  localStorage.removeItem(CLAVE_USUARIO);
}

// ───────── Núcleo ─────────

export class ApiError extends Error {
  constructor(
    /** 0 = sin conexión con el servidor. */
    public status: number,
    message: string,
    public detalles?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Errores que justifican reintentar más tarde (red caída, servidor caído, límite de tasa). */
export const esErrorTransitorio = (e: unknown): boolean =>
  e instanceof ApiError && (e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 500);

export const esAbortado = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';

interface OpcionesSolicitud {
  metodo?: 'GET' | 'POST' | 'PATCH';
  cuerpo?: unknown;
  signal?: AbortSignal;
  sinToken?: boolean;
}

async function solicitar<T>(ruta: string, opciones: OpcionesSolicitud = {}): Promise<T> {
  const { metodo = 'GET', cuerpo, signal, sinToken = false } = opciones;
  const token = sinToken ? null : obtenerToken();

  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      signal,
      cache: 'no-store', // Deshabilitar caché HTTP del navegador
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch (e) {
    if (esAbortado(e)) throw e;
    throw new ApiError(0, 'Sin conexión con el servidor');
  }

  // Token vencido: el servidor responde 401 incluso en rutas públicas, así que se limpia
  // la sesión y las lecturas se reintentan una vez como anónimas.
  if (res.status === 401 && token) {
    cerrarSesion();
    window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA));
    if (metodo === 'GET') return solicitar<T>(ruta, { ...opciones, sinToken: true });
  }

  if (!res.ok) {
    const datos = (await res.json().catch(() => ({}))) as { error?: string; detalles?: unknown; details?: unknown };
    const detalles = datos.detalles || datos.details;
    throw new ApiError(res.status, datos.error ?? 'Error de red', detalles);
  }
  if (res.status === 204) return undefined as T;
  try {
    return (await res.json()) as T;
  } catch {
    // 200 con un cuerpo que no es JSON (p. ej. la página index.html de un despliegue sin /api).
    throw new ApiError(502, 'Respuesta inválida del servidor');
  }
}

// ───────── Endpoints ─────────

export const iniciarSesion = (email: string, password: string) =>
  solicitar<RespuestaLogin>('/auth/login', { metodo: 'POST', cuerpo: { email, password } });

export const obtenerPerfil = () => solicitar<Usuario>('/auth/perfil');

export const obtenerResumen = (signal?: AbortSignal) => solicitar<Resumen>('/resumen', { signal });

export const listarInfraestructura = (signal?: AbortSignal) =>
  solicitar<InfraestructuraCritica[]>('/infraestructura-critica', { signal });

export const listarIncidentes = (signal?: AbortSignal) => solicitar<IncidenteDano[]>('/incidentes', { signal });

export const obtenerIncidente = (id: string, signal?: AbortSignal) =>
  solicitar<IncidenteDetalle>(`/incidentes/${encodeURIComponent(id)}`, { signal });

export const crearIncidente = (reporte: NuevoReporte) =>
  solicitar<RespuestaCrearIncidente>('/incidentes', { metodo: 'POST', cuerpo: reporte });

export const cambiarEstadoIncidente = (id: string, estado: EstadoIncidente) =>
  solicitar<IncidenteDano>(`/incidentes/${encodeURIComponent(id)}/estado`, { metodo: 'PATCH', cuerpo: { estado } });

export const analizarImagen = (solicitud: SolicitudTriaje, signal?: AbortSignal) =>
  solicitar<AnalisisTriaje>('/triaje-imagen', { metodo: 'POST', cuerpo: solicitud, signal });

export const optimizarPlan = (solicitud: SolicitudOptimizacion, signal?: AbortSignal) =>
  solicitar<ResultadoOptimizacion>('/simulador/optimizar', { metodo: 'POST', cuerpo: solicitud, signal });

export const listarPlanes = (signal?: AbortSignal) => solicitar<PlanRecuperacion[]>('/planes', { signal });

export const guardarPlan = (solicitud: SolicitudPlan) =>
  solicitar<PlanRecuperacion>('/planes', { metodo: 'POST', cuerpo: solicitud });

// ───────── Portal Ciudadano ─────────

export interface ConsultaDniRespuesta {
  ok: boolean;
  dni: string;
  nombreCompleto: string | null;
  fuente: 'API_RENIEC' | 'CACHE_BD' | 'VERIFICACION_MANUAL';
  cuota: {
    usados24h: number;
    limite24h: number;
    restantes24h: number;
  };
}

/** Elemento de GET /api/ciudadano/mis-reportes/:dni (la respuesta es un arreglo de estos). */
export interface MiReporte {
  /** Id del reporte ciudadano (único; el expediente puede repetirse si dos reportes se fusionaron). */
  id: string;
  codigoExpediente: string;
  titulo: string;
  tipoInfraestructura: TipoIncidente;
  /** Estado actual del incidente. */
  estado: EstadoIncidente;
  severidad: number;
  indiceCriticidad: number;
  gpsLat: number;
  gpsLon: number;
  distrito: string;
  direccionReferencia: string;
  /** Data URL o URL http(s); cadena vacía si el reporte no tiene fotografía. */
  fotoUrl: string;
  diagnosticoIa: string;
  creadoEn: string;
  actualizadoEn: string;
}

export const consultarDni = (dni: string, signal?: AbortSignal) =>
  solicitar<ConsultaDniRespuesta>(`/ciudadano/dni/${encodeURIComponent(dni)}`, { signal, sinToken: true });

export async function obtenerMisReportes(dni: string, signal?: AbortSignal): Promise<MiReporte[]> {
  const lista = await solicitar<unknown>(`/ciudadano/mis-reportes/${encodeURIComponent(dni)}`, { signal, sinToken: true });
  // Si algo intermedio devuelve HTML o un objeto, es un fallo y no "cero reportes".
  if (!Array.isArray(lista)) throw new ApiError(502, 'Respuesta inesperada del servidor al consultar tus reportes');
  return lista as MiReporte[];
}
