// Modelo de vista de "Mis Reportes": junta los reportes ya enviados (servidor) con los que
// siguen en la cola offline de este dispositivo, para pintarlos con la misma tarjeta y detalle.

import type { MiReporte } from '../api';
import type { ReporteEnCola } from '../outbox';
import { ETIQUETA_TIPO_INCIDENTE } from './formato';

export interface ReporteVista extends MiReporte {
  /** `true`: sigue en IndexedDB y aún no llegó al servidor (no tiene expediente ni estado real). */
  pendiente: boolean;
}

export const vistaDesdeServidor = (r: MiReporte): ReporteVista => ({ ...r, pendiente: false });

export function vistaDesdeCola(r: ReporteEnCola): ReporteVista {
  const triaje = r.triajeDiagnostico;
  return {
    id: r.clientId,
    codigoExpediente: '',
    titulo: triaje?.tituloSugerido || ETIQUETA_TIPO_INCIDENTE[r.tipoInfraestructura],
    tipoInfraestructura: r.tipoInfraestructura,
    estado: 'REPORTADO',
    // 0 = todavía sin analizar (el servidor lo hará al recibir el reporte).
    severidad: triaje?.severidad ?? 0,
    indiceCriticidad: 0,
    gpsLat: r.gpsLat,
    gpsLon: r.gpsLon,
    distrito: r.distrito,
    direccionReferencia: r.direccionReferencia || `${r.distrito} (${r.gpsLat.toFixed(4)}, ${r.gpsLon.toFixed(4)})`,
    fotoUrl: r.fotoUrl,
    diagnosticoIa: triaje?.diagnosticoTecnico ?? '',
    creadoEn: r.encoladoEn,
    actualizadoEn: r.encoladoEn,
    pendiente: true,
  };
}
