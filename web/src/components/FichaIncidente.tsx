import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, ChevronLeft, Map as IconoMapa, Printer } from 'lucide-react';
import { ApiError, cambiarEstadoIncidente, esAbortado, obtenerIncidente } from '../api';
import {
  ESTADOS_INCIDENTE,
  type EstadoIncidente,
  type IncidenteDano,
  type IncidenteDetalle,
  type InfraestructuraCercana,
  type ReporteCiudadano,
} from '../types/dominio';
import {
  ETIQUETA_ESTADO,
  ETIQUETA_TIPO_INCIDENTE,
  ETIQUETA_TIPO_INFRA,
  codigoExpediente,
  formatearCoordenadas,
  formatearDistancia,
  formatearEntero,
  formatearSoles,
} from '../lib/formato';
import { formatearFechaYHora, etiquetaZonaHoraria } from '../lib/fechas';
import { GROSOR_TRAZO, ICONO_TIPO_INCIDENTE, ICONO_TIPO_INFRA } from '../lib/iconos';
import { InsigniaCriticidad, InsigniaEstado } from './Insignias';
import { VisorFotoModal } from './VisorFotoModal';

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-tinta-2">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm font-semibold">{children}</dd>
    </div>
  );
}

function BarraPuntos({ etiqueta, valor, maximo }: { etiqueta: string; valor: number; maximo: number }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-tinta-2">{etiqueta}</span>
        <span className="num font-bold">
          {valor}/{maximo}
        </span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-lienzo" role="presentation">
        <div className="h-full rounded-full bg-tinta" style={{ width: `${Math.min(100, (valor / maximo) * 100)}%` }} />
      </div>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="border-t border-borde pt-4">
      <h4 className="mb-2.5 text-sm font-semibold">{titulo}</h4>
      {children}
    </section>
  );
}

/** Contenido de solo lectura de la ficha. Se usa en pantalla y en la copia de impresión. */
function CuerpoFicha(props: {
  i: IncidenteDano;
  cercanas: InfraestructuraCercana[];
  fotos: ReporteCiudadano[];
  reportantes: ReporteCiudadano[];
  paraImprimir?: boolean;
  onFotoClick?: (url: string) => void;
}) {
  const { i, cercanas, fotos, reportantes, onFotoClick } = props;
  const Icono = ICONO_TIPO_INCIDENTE[i.tipoInfraestructura];
  const desglose = i.metadata.desglose_criticidad;
  const { maquinaria = [], materiales = [] } = i.maquinariaMateriales;

  return (
    <div className="space-y-4">
      <header>
        {props.paraImprimir && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-tinta-2">
            Ficha Técnica de Daños (EDAN) · DagCol · Corredor Lambayeque – Jayanca
          </p>
        )}
        <div className="flex items-start justify-between gap-2">
          <h3 className="num text-[20px] font-bold leading-tight">{codigoExpediente(i)}</h3>
          <InsigniaCriticidad indice={i.indiceCriticidad} conEtiqueta />
        </div>
        <p className="mt-1 text-sm font-semibold leading-snug">
          {i.metadata.titulo ?? ETIQUETA_TIPO_INCIDENTE[i.tipoInfraestructura]}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <InsigniaEstado estado={i.estado} />
          <span className="flex items-center gap-1.5 text-xs text-tinta-2">
            <Icono size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            {ETIQUETA_TIPO_INCIDENTE[i.tipoInfraestructura]} · {i.distrito}
          </span>
        </div>
      </header>

      {/* Fotografía principal: se muestra destacada al inicio si está disponible */}
      {fotos.length > 0 && (
        <div className="rounded-md border border-borde overflow-hidden">
          <button
            type="button"
            onClick={() => onFotoClick?.(fotos[0].fotoUrl)}
            className="group relative w-full"
            title="Click para ampliar"
          >
            <img
              src={fotos[0].fotoUrl}
              alt={`Fotografía principal del incidente ${codigoExpediente(i)}`}
              loading="eager"
              className="w-full h-auto max-h-72 object-cover group-hover:brightness-90 transition-all"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 transition-colors" aria-hidden="true">
              <span className="opacity-0 group-hover:opacity-100 text-white text-sm font-semibold px-3 py-1.5 rounded-md bg-black/70 transition-opacity">
                Click para ampliar
              </span>
            </div>
          </button>
          {fotos.length > 1 && (
            <div className="border-t border-borde p-2 bg-lienzo">
              <p className="text-xs text-tinta-2">
                <strong>+{fotos.length - 1} fotografía{fotos.length > 2 ? 's' : ''} adicional{fotos.length > 2 ? 'es' : ''}</strong> (ver abajo)
              </p>
            </div>
          )}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Dato etiqueta="Severidad">
          <span className="num">{i.severidad}/5</span>
        </Dato>
        <Dato etiqueta="Reportes fusionados">
          <span className="num">{i.numeroReportes}</span>
        </Dato>
        <Dato etiqueta="Costo estimado">
          <span className="num">{formatearSoles(i.costoEstimadoSoles)}</span>
        </Dato>
        <Dato etiqueta="Cuadrillas requeridas">
          <span className="num">{i.cuadrillasRequeridas}</span>
        </Dato>
        <Dato etiqueta="Población afectada">
          <span className="num">{formatearEntero(i.poblacionAfectada)}</span>
        </Dato>
        <Dato etiqueta="Coordenadas GPS">
          <span className="num text-[13px]">{formatearCoordenadas(i.gpsLat, i.gpsLon, 5)}</span>
        </Dato>
        <Dato etiqueta="Registrado">
          <span className="num text-[13px]">{formatearFechaYHora(i.createdAt)} {etiquetaZonaHoraria()}</span>
        </Dato>
        <Dato etiqueta="Actualizado">
          <span className="num text-[13px]">{formatearFechaYHora(i.updatedAt)} {etiquetaZonaHoraria()}</span>
        </Dato>
      </dl>

      <Seccion titulo="Reportante y Trazabilidad">
        {reportantes && reportantes.length > 0 ? (
          <div className="space-y-3">
            {reportantes.map((r) => (
              <div key={r.id} className="rounded-md border border-borde bg-lienzo p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{r.reportadoPor || 'Reportante no identificado'}</p>
                    {r.dniReportante && (
                      <p className="num mt-0.5 text-xs text-tinta-2">
                        DNI: <span className="font-semibold">{r.dniReportante}</span>
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-tinta-2">
                      {r.origenOffline ? 'Sincronizado Offline' : 'En línea'}
                    </p>
                    <p className="num mt-0.5 text-xs">{formatearFechaYHora(r.createdAt)} {etiquetaZonaHoraria()}</p>
                  </div>
                </div>
                {r.descripcion && <p className="mt-1.5 text-xs leading-relaxed text-tinta-2">{r.descripcion}</p>}
              </div>
            ))}
            {reportantes.length > 1 && (
              <p className="text-xs text-tinta-2">
                <strong>{reportantes.length} reportes fusionados</strong> para seguimiento municipal.
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-tinta-2">No hay información de reportante disponible.</p>
        )}
      </Seccion>

      <Seccion titulo="Diagnóstico técnico">
        <p className="text-sm leading-relaxed">{i.diagnostico || 'Sin diagnóstico registrado.'}</p>
      </Seccion>

      {(maquinaria.length > 0 || materiales.length > 0) && (
        <Seccion titulo="Maquinaria y materiales">
          <div className="space-y-2.5">
            {(
              [
                ['Maquinaria', maquinaria],
                ['Materiales', materiales],
              ] as const
            ).map(([etiqueta, lista]) =>
              lista.length > 0 ? (
                <div key={etiqueta}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-tinta-2">{etiqueta}</p>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {lista.map((x) => (
                      <li key={x} className="rounded-md border border-borde px-2 py-0.5 text-xs">
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null,
            )}
          </div>
        </Seccion>
      )}

      {desglose && (
        <Seccion titulo="Desglose del índice de criticidad">
          <div className="space-y-2.5">
            <BarraPuntos etiqueta="Severidad" valor={desglose.puntosSeveridad} maximo={40} />
            <BarraPuntos etiqueta="Proximidad a servicios esenciales" valor={desglose.puntosProximidad} maximo={35} />
            <BarraPuntos etiqueta="Población afectada" valor={desglose.puntosPoblacion} maximo={15} />
            <BarraPuntos etiqueta="Reportes recurrentes" valor={desglose.puntosRecurrencia} maximo={10} />
          </div>
        </Seccion>
      )}

      <Seccion titulo="Infraestructura crítica a ≤500 m">
        {cercanas.length === 0 ? (
          <p className="text-sm text-tinta-2">No hay servicios esenciales dentro del radio de impacto.</p>
        ) : (
          <ul className="space-y-1.5">
            {cercanas.map((c) => {
              const IconoInfra = ICONO_TIPO_INFRA[c.tipo];
              return (
                <li key={c.id} className="flex items-center gap-2 text-sm">
                  {IconoInfra && (
                    <IconoInfra size={16} strokeWidth={GROSOR_TRAZO} className="shrink-0 text-infra" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {c.nombre}
                    <span className="text-tinta-2"> · {ETIQUETA_TIPO_INFRA[c.tipo] ?? c.tipo}</span>
                  </span>
                  <span className="num shrink-0 text-xs font-semibold">{formatearDistancia(c.distanciaMetros)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Seccion>

      {fotos.length > 1 && (
        <Seccion titulo={`Fotografías adicionales (${fotos.length - 1})`}>
          <ul className="flex flex-wrap gap-2">
            {fotos.slice(1).map((r, n) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => onFotoClick?.(r.fotoUrl)}
                  className="group relative size-20 overflow-hidden rounded-md border border-borde"
                  title="Click para ampliar"
                >
                  <img
                    src={r.fotoUrl}
                    alt={`Fotografía del daño, reporte ${n + 2}`}
                    loading="lazy"
                    className="size-full object-cover group-hover:brightness-75 transition-all"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </div>
  );
}

interface Props {
  /** Datos de la lista: se muestran al instante mientras llega el detalle. */
  base: IncidenteDano;
  esCoordinador: boolean;
  onVolver: () => void;
  onVerEnMapa: () => void;
  /** Tras cambiar el estado, para refrescar listas y KPIs. */
  onEstadoCambiado: () => void;
}

export function FichaIncidente({ base, esCoordinador, onVolver, onVerEnMapa, onEstadoCambiado }: Props) {
  const [detalle, setDetalle] = useState<IncidenteDetalle | null>(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [estadoNuevo, setEstadoNuevo] = useState<EstadoIncidente>(base.estado);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [imprimiendo, setImprimiendo] = useState(false);
  const [fotoVisorUrl, setFotoVisorUrl] = useState<string | null>(null);

  useEffect(() => {
    const controlador = new AbortController();
    setDetalle(null);
    setErrorCarga(false);
    setEstadoNuevo(base.estado);
    obtenerIncidente(base.id, controlador.signal)
      .then(setDetalle)
      .catch((e) => {
        if (!esAbortado(e)) setErrorCarga(true);
      });
    return () => controlador.abort();
  }, [base.id, base.estado]);

  useEffect(() => setMensaje(null), [base.id]);

  // La copia imprimible se monta solo durante la impresión: oculta el resto de la app
  // (ver @media print en styles.css) y así no depende de contenedores con scroll.
  useEffect(() => {
    if (!imprimiendo) return;
    const terminar = () => setImprimiendo(false);
    window.addEventListener('afterprint', terminar);
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    return () => {
      window.removeEventListener('afterprint', terminar);
      cancelAnimationFrame(cuadro);
    };
  }, [imprimiendo]);

  const i: IncidenteDano = detalle ?? base;
  const cercanas = detalle?.infraestructurasCercanas ?? i.metadata.infraestructura_cercana_500m ?? [];
  const fotos = (detalle?.reportesCiudadanos ?? []).filter((r) => r.fotoUrl);
  const reportantes = detalle?.reportesCiudadanos ?? [];

  async function aplicarEstado() {
    setGuardando(true);
    setMensaje(null);
    try {
      await cambiarEstadoIncidente(i.id, estadoNuevo);
      setMensaje({ ok: true, texto: `Estado actualizado: ${ETIQUETA_ESTADO[estadoNuevo]}.` });
      onEstadoCambiado();
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof ApiError ? e.message : 'No se pudo actualizar el estado.' });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <article className="space-y-4 rounded-md border border-borde bg-superficie p-4" aria-label={`Ficha ${codigoExpediente(i)}`}>
        <div className="-mt-1 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onVolver}
            className="flex h-8 items-center gap-1 rounded-md pr-2 text-xs font-semibold text-tinta-2 hover:bg-lienzo"
          >
            <ChevronLeft size={16} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            Volver a la lista
          </button>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onVerEnMapa}
              className="flex h-8 items-center gap-1.5 rounded-md border border-borde px-2.5 text-xs font-semibold hover:bg-lienzo lg:hidden"
            >
              <IconoMapa size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
              Ver en mapa
            </button>
            <button
              type="button"
              onClick={() => setImprimiendo(true)}
              className="flex h-8 items-center gap-1.5 rounded-md border border-borde px-2.5 text-xs font-semibold hover:bg-lienzo"
            >
              <Printer size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
              Imprimir
            </button>
          </div>
        </div>

        <CuerpoFicha i={i} cercanas={cercanas} fotos={fotos} reportantes={reportantes} onFotoClick={setFotoVisorUrl} />

        {errorCarga && (
          <p className="flex items-center gap-2 text-xs text-tinta-2" role="status">
            <AlertCircle size={15} strokeWidth={GROSOR_TRAZO} className="text-medio" aria-hidden="true" />
            No se pudo cargar el detalle completo. Se muestran los datos de la lista.
          </p>
        )}

        {esCoordinador && (
          <section className="border-t border-borde pt-4">
            <h4 className="mb-2.5 text-sm font-semibold">Estado de la obra</h4>
            <div className="flex gap-2">
              <label htmlFor="estado-nuevo" className="sr-only">
                Nuevo estado
              </label>
              <select
                id="estado-nuevo"
                value={estadoNuevo}
                onChange={(e) => setEstadoNuevo(e.target.value as EstadoIncidente)}
                className="campo !min-h-9 !py-1.5"
              >
                {ESTADOS_INCIDENTE.map((e) => (
                  <option key={e} value={e}>
                    {ETIQUETA_ESTADO[e]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={aplicarEstado}
                disabled={guardando || estadoNuevo === i.estado}
                className="h-9 shrink-0 rounded-md bg-tinta px-3 text-sm font-semibold text-white hover:bg-[#1e293b] disabled:bg-inhabilitado"
              >
                {guardando ? 'Guardando…' : 'Aplicar'}
              </button>
            </div>
            {mensaje && (
              <p role="status" className="mt-2 flex items-start gap-2 text-xs font-semibold">
                {mensaje.ok ? (
                  <CheckCircle2 size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-aprobado" aria-hidden="true" />
                ) : (
                  <AlertCircle size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-critico" aria-hidden="true" />
                )}
                {mensaje.texto}
              </p>
            )}
          </section>
        )}
      </article>

      {imprimiendo &&
        createPortal(
          <div id="zona-impresion">
            <CuerpoFicha i={i} cercanas={cercanas} fotos={fotos} reportantes={reportantes} paraImprimir />
          </div>,
          document.body,
        )}

      {fotoVisorUrl && (
        <VisorFotoModal
          fotoUrl={fotoVisorUrl}
          codigo={codigoExpediente(i)}
          distrito={i.distrito}
          fecha={detalle?.reportesCiudadanos?.[0]?.createdAt}
          onCerrar={() => setFotoVisorUrl(null)}
        />
      )}
    </>
  );
}
