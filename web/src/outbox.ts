// Cola offline de reportes de daño (IndexedDB).
//
// Un reporte se intenta enviar de inmediato. Si no hay red o el servidor no responde,
// se guarda aquí con su clientId y se reenvía solo al recuperar la conexión. El
// servidor es idempotente por clientId, así que un reintento nunca duplica.

import { openDB, type IDBPDatabase } from 'idb';
import { ApiError, crearIncidente, esErrorTransitorio } from './api';
import type { NuevoReporte, RespuestaCrearIncidente } from './types/dominio';

const NOMBRE_BD = 'infraalerta';
const ALMACEN = 'cola_reportes';
export const EVENTO_COLA = 'cola-reportes:cambio';

export interface ReporteEnCola extends NuevoReporte {
  encoladoEn: string;
  dniReportante?: string;
  nombreReportante?: string;
}

export type ResultadoEnvio =
  | { estado: 'enviado'; respuesta: RespuestaCrearIncidente }
  | { estado: 'en_cola' };

export interface ResultadoSincronizacion {
  enviados: number;
  /** El servidor los rechazó de forma definitiva (datos inválidos). Se descartan. */
  rechazados: number;
  restantes: number;
}

// La base antigua del reto anterior ya no se usa.
try {
  indexedDB.deleteDatabase('emergencias');
} catch {
  /* IndexedDB no disponible */
}

// Si IndexedDB no está disponible (p. ej. modo privado en algunos navegadores) la cola
// vive en memoria: funciona mientras la pestaña siga abierta.
const memoria = new Map<string, ReporteEnCola>();
let conexionBd: Promise<IDBPDatabase | null> | null = null;

function abrirBd(): Promise<IDBPDatabase | null> {
  conexionBd ??= openDB(NOMBRE_BD, 1, {
    upgrade(db) {
      db.createObjectStore(ALMACEN, { keyPath: 'clientId' });
    },
  }).catch(() => null);
  return conexionBd;
}

const avisarCambio = () => window.dispatchEvent(new Event(EVENTO_COLA));

async function guardar(reporte: ReporteEnCola) {
  const bd = await abrirBd();
  if (bd) await bd.put(ALMACEN, reporte);
  else memoria.set(reporte.clientId, reporte);
  avisarCambio();
}

async function eliminar(clientId: string) {
  const bd = await abrirBd();
  if (bd) await bd.delete(ALMACEN, clientId);
  else memoria.delete(clientId);
}

async function listar(): Promise<ReporteEnCola[]> {
  const bd = await abrirBd();
  const lista = bd ? ((await bd.getAll(ALMACEN)) as ReporteEnCola[]) : [...memoria.values()];
  return lista.sort((a, b) => a.encoladoEn.localeCompare(b.encoladoEn));
}

export async function contarPendientes(): Promise<number> {
  const bd = await abrirBd();
  return bd ? bd.count(ALMACEN) : memoria.size;
}

/** Reportes aún no enviados de un DNI, del más reciente al más antiguo. */
export async function listarPendientes(dni: string): Promise<ReporteEnCola[]> {
  const todos = await listar();
  return todos.filter((r) => r.dniReportante === dni).reverse();
}

/** El servidor respondió 429 por la cuota de 4 reportes cada 24 h (no por saturación). */
const esLimiteDiario = (e: unknown): boolean =>
  e instanceof ApiError && e.status === 429 && /l[ií]mite diario/i.test(e.message);

/**
 * Envía el reporte; si no hay red, lo deja en la cola. Lanza ApiError si el servidor lo rechaza,
 * incluida la cuota diaria: encolar un reporte que el servidor ya dijo que no aceptará hoy
 * lo dejaría atascado y a la vista como "pendiente" sin que pueda enviarse.
 */
export async function enviarReporte(reporte: NuevoReporte): Promise<ResultadoEnvio> {
  try {
    const respuesta = await crearIncidente(reporte);
    return { estado: 'enviado', respuesta };
  } catch (e) {
    if (!esErrorTransitorio(e) || esLimiteDiario(e)) throw e;
    await guardar({ ...reporte, encoladoEn: new Date().toISOString() });
    return { estado: 'en_cola' };
  }
}

let sincronizando: Promise<ResultadoSincronizacion> | null = null;

/** Reenvía la cola en orden. Es seguro llamarla varias veces a la vez. */
export function sincronizarCola(): Promise<ResultadoSincronizacion> {
  sincronizando ??= (async () => {
    let enviados = 0;
    let rechazados = 0;
    try {
      for (const reporte of await listar()) {
        const { encoladoEn: _omitido, ...carga } = reporte;
        void _omitido;
        try {
          await crearIncidente(carga);
          await eliminar(reporte.clientId);
          enviados++;
        } catch (e) {
          if (e instanceof ApiError && !esErrorTransitorio(e)) {
            await eliminar(reporte.clientId);
            rechazados++;
          } else if (esLimiteDiario(e)) {
            continue; // ese DNI agotó su cuota: se conserva y no frena los reportes de otros DNI
          } else {
            break; // sin red o servidor caído: se reintenta luego
          }
        }
      }
    } finally {
      sincronizando = null;
    }
    const restantes = await contarPendientes();
    if (enviados || rechazados) avisarCambio();
    return { enviados, rechazados, restantes };
  })();
  return sincronizando;
}
