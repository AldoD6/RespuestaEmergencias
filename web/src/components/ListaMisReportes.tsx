// Pestaña "Mis Reportes": primero los reportes que siguen en la cola offline de este
// dispositivo (badge "Pendiente de envío") y debajo los ya registrados en el servidor.

import { AlertCircle, Camera, ChevronRight, LoaderCircle, RefreshCw, WifiOff } from 'lucide-react';
import { ETIQUETA_TIPO_INCIDENTE } from '../lib/formato';
import { etiquetaZonaHoraria, formatearFechaYHora } from '../lib/fechas';
import { GROSOR_TRAZO } from '../lib/iconos';
import type { ReporteVista } from '../lib/misReportes';
import { InsigniaEstado } from './Insignias';

function InsigniaPendiente() {
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-medio bg-superficie px-2 text-xs font-semibold">
      <WifiOff size={13} strokeWidth={GROSOR_TRAZO} className="text-medio" aria-hidden="true" />
      Pendiente de envío (sin conexión)
    </span>
  );
}

function Tarjeta({ reporte, onAbrir }: { reporte: ReporteVista; onAbrir: (r: ReporteVista) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onAbrir(reporte)}
        aria-label={`Ver seguimiento del reporte ${reporte.codigoExpediente || 'pendiente de envío'}, ${ETIQUETA_TIPO_INCIDENTE[reporte.tipoInfraestructura]} en ${reporte.distrito}`}
        className="flex w-full gap-3 rounded-md border border-borde bg-superficie p-3 text-left hover:border-tinta-2 hover:bg-lienzo"
      >
        {reporte.fotoUrl ? (
          <img
            src={reporte.fotoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-16 shrink-0 rounded-md border border-borde object-cover sm:size-20"
          />
        ) : (
          <span className="grid size-16 shrink-0 place-items-center rounded-md border border-dashed border-borde text-tinta-2 sm:size-20">
            <Camera size={20} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          </span>
        )}

        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            {reporte.codigoExpediente ? (
              <span className="num text-sm font-bold">{reporte.codigoExpediente}</span>
            ) : (
              <span className="text-sm font-semibold text-tinta-2">Sin expediente aún</span>
            )}
            {reporte.pendiente ? <InsigniaPendiente /> : <InsigniaEstado estado={reporte.estado} />}
          </span>
          <span className="text-sm">
            {ETIQUETA_TIPO_INCIDENTE[reporte.tipoInfraestructura]} · {reporte.distrito}
          </span>
          <span className="truncate text-xs text-tinta-2">{reporte.direccionReferencia}</span>
          <span className="mt-auto flex items-center justify-between gap-2 pt-1">
            <span className="num text-xs text-tinta-2">
              {formatearFechaYHora(reporte.creadoEn)} {etiquetaZonaHoraria()}
            </span>
            <span className="flex items-center gap-0.5 text-xs font-semibold text-infra">
              Ver seguimiento
              <ChevronRight size={16} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

interface Props {
  pendientes: ReporteVista[];
  enviados: ReporteVista[];
  cargando: boolean;
  /** No se pudo consultar al servidor (se conserva la última lista conocida). */
  error: string | null;
  enLinea: boolean;
  sincronizando: boolean;
  onReintentar: () => void;
  onSincronizar: () => void;
  onAbrir: (r: ReporteVista) => void;
}

export function ListaMisReportes(p: Props) {
  const total = p.pendientes.length + p.enviados.length;

  return (
    <div className="space-y-4">
      {p.error && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-critico p-3 text-sm">
          <AlertCircle size={18} strokeWidth={GROSOR_TRAZO} className="shrink-0 text-critico" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            No se pudo actualizar tu historial: {p.error}.
            {p.pendientes.length > 0 && ' Se muestran los reportes guardados en este dispositivo.'}
          </p>
          <button
            type="button"
            onClick={p.onReintentar}
            className="flex h-9 items-center gap-1.5 rounded-md border border-borde bg-superficie px-3 text-xs font-semibold hover:bg-lienzo"
          >
            <RefreshCw size={14} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {p.pendientes.length > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-medio p-3 text-sm">
          <WifiOff size={18} strokeWidth={GROSOR_TRAZO} className="shrink-0 text-medio" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            <span className="num font-bold">{p.pendientes.length}</span>{' '}
            {p.pendientes.length === 1 ? 'reporte espera' : 'reportes esperan'} enviarse. Se enviarán solos cuando haya conexión.
          </p>
          {p.enLinea && (
            <button
              type="button"
              onClick={p.onSincronizar}
              disabled={p.sincronizando}
              className="flex h-9 items-center gap-1.5 rounded-md border border-borde bg-superficie px-3 text-xs font-semibold hover:bg-lienzo disabled:text-tinta-2"
            >
              <RefreshCw
                size={14}
                strokeWidth={GROSOR_TRAZO}
                className={p.sincronizando ? 'animate-spin' : ''}
                aria-hidden="true"
              />
              {p.sincronizando ? 'Enviando…' : 'Enviar ahora'}
            </button>
          )}
        </div>
      )}

      {total === 0 && p.cargando && (
        <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-tinta-2">
          <LoaderCircle size={18} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
          Cargando tus reportes…
        </p>
      )}

      {total === 0 && !p.cargando && !p.error && (
        <div className="py-10 text-center">
          <AlertCircle size={40} strokeWidth={GROSOR_TRAZO} className="mx-auto mb-3 text-tinta-2" aria-hidden="true" />
          <p className="text-tinta-2">No tienes reportes registrados aún.</p>
        </div>
      )}

      {total > 0 && (
        <ul className="m-0 list-none space-y-3 p-0" aria-busy={p.cargando}>
          {p.pendientes.map((r) => (
            <Tarjeta key={`pendiente-${r.id}`} reporte={r} onAbrir={p.onAbrir} />
          ))}
          {p.enviados.map((r) => (
            <Tarjeta key={r.id} reporte={r} onAbrir={p.onAbrir} />
          ))}
        </ul>
      )}

      {total > 0 && p.cargando && (
        <p role="status" className="flex items-center gap-2 text-xs text-tinta-2">
          <LoaderCircle size={14} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
          Actualizando…
        </p>
      )}
    </div>
  );
}
