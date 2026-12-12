// Seguimiento de un reporte del ciudadano: fotografía, datos, línea de tiempo de los 5 estados,
// diagnóstico técnico y ubicación. Todo viene de la lista de "Mis Reportes" (no hay otra consulta),
// así que se abre al instante.

import { useState, type ReactNode } from 'react';
import { Check, ExternalLink, Maximize2, MapPin, WifiOff } from 'lucide-react';
import { ESTADOS_INCIDENTE, type EstadoIncidente } from '../types/dominio';
import { ETIQUETA_ESTADO, ETIQUETA_TIPO_INCIDENTE, formatearPuntaje } from '../lib/formato';
import { etiquetaZonaHoraria, formatearFechaYHora } from '../lib/fechas';
import { GROSOR_TRAZO } from '../lib/iconos';
import type { ReporteVista } from '../lib/misReportes';
import { InsigniaEstado } from './Insignias';
import { Modal } from './Modal';
import { VisorFotoModal } from './VisorFotoModal';

const DESCRIPCION_ESTADO: Record<EstadoIncidente, string> = {
  REPORTADO: 'Recibimos tu reporte y quedó registrado con su código de expediente.',
  EN_EVALUACION: 'El equipo técnico municipal está revisando el daño y definiendo su prioridad.',
  APROBADO_PLAN: 'La obra fue incluida en el plan de recuperación.',
  EN_REPARACION: 'Las cuadrillas están trabajando en el lugar.',
  RECUPERADO: 'La infraestructura fue reparada y vuelve a estar en servicio.',
};

// Clases literales para que Tailwind las detecte.
const BORDE_SEVERIDAD = (severidad: number) =>
  severidad >= 4 ? 'border-critico' : severidad >= 2 ? 'border-medio' : 'border-moderado';
const PUNTO_SEVERIDAD = (severidad: number) =>
  severidad >= 4 ? 'bg-critico' : severidad >= 2 ? 'bg-medio' : 'bg-moderado';

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-tinta-2">{titulo}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

const fechaLima = (iso: string) => (
  <>
    <span className="num">{formatearFechaYHora(iso)}</span> <span className="text-xs text-tinta-2">{etiquetaZonaHoraria()}</span>
  </>
);

interface Props {
  reporte: ReporteVista;
  onCerrar: () => void;
}

export function DetalleReporteCiudadano({ reporte, onCerrar }: Props) {
  const [visorAbierto, setVisorAbierto] = useState(false);

  // Un reporte pendiente aún no existe en el servidor: ningún paso de la línea de tiempo está cumplido.
  const indiceActual = reporte.pendiente ? -1 : ESTADOS_INCIDENTE.indexOf(reporte.estado);
  const recuperado = reporte.estado === 'RECUPERADO' && !reporte.pendiente;
  const tieneSeveridad = reporte.severidad > 0;
  const enlaceMapa = `https://www.google.com/maps/search/?api=1&query=${reporte.gpsLat},${reporte.gpsLon}`;

  return (
    <>
      <Modal
        titulo="Seguimiento del reporte"
        ancho="amplio"
        // Con la foto ampliada, Escape y el clic fuera solo cierran el visor.
        onCerrar={() => {
          if (!visorAbierto) onCerrar();
        }}
      >
        <div className="space-y-6">
          {reporte.pendiente && (
            <div role="status" className="flex items-start gap-2.5 rounded-md border border-medio p-3 text-sm">
              <WifiOff size={18} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-medio" aria-hidden="true" />
              <p>
                Este reporte quedó guardado en tu dispositivo y todavía no llegó al servidor. Se enviará automáticamente
                cuando vuelva la conexión y recibirá su código de expediente.
              </p>
            </div>
          )}

          {/* Fotografía */}
          {reporte.fotoUrl ? (
            <button
              type="button"
              data-autofocus
              onClick={() => setVisorAbierto(true)}
              aria-label="Ampliar la fotografía del reporte a pantalla completa"
              className="group relative block w-full overflow-hidden rounded-md border border-borde bg-lienzo"
            >
              <img
                src={reporte.fotoUrl}
                alt={`Fotografía del reporte${reporte.codigoExpediente ? ` ${reporte.codigoExpediente}` : ''}`}
                className="h-56 w-full object-cover sm:h-72"
              />
              <span className="absolute bottom-2 right-2 flex h-8 items-center gap-1.5 rounded-md border border-borde bg-superficie px-2.5 text-xs font-semibold">
                <Maximize2 size={14} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                Ver completa
              </span>
            </button>
          ) : (
            <div className="grid h-28 place-items-center rounded-md border border-dashed border-borde text-xs text-tinta-2">
              Este reporte no tiene fotografía
            </div>
          )}

          {/* Identificación */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-tinta-2">Código de expediente</p>
              {reporte.codigoExpediente ? (
                <p className="num text-xl font-bold leading-tight">{reporte.codigoExpediente}</p>
              ) : (
                <p className="text-sm font-semibold text-tinta-2">Se asignará al enviarse</p>
              )}
              {reporte.titulo && <p className="mt-1 text-sm">{reporte.titulo}</p>}
            </div>
            {!reporte.pendiente && <InsigniaEstado estado={reporte.estado} />}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
            <Dato titulo="Distrito">{reporte.distrito}</Dato>
            <Dato titulo="Tipo de infraestructura">{ETIQUETA_TIPO_INCIDENTE[reporte.tipoInfraestructura]}</Dato>
            <Dato titulo="Severidad">
              {tieneSeveridad ? (
                <span
                  className={`num inline-flex h-6 items-center gap-1.5 rounded-md border bg-superficie px-2 text-xs font-bold ${BORDE_SEVERIDAD(reporte.severidad)}`}
                >
                  <span className={`size-2 rounded-full ${PUNTO_SEVERIDAD(reporte.severidad)}`} aria-hidden="true" />
                  {reporte.severidad}/5
                </span>
              ) : (
                <span className="text-tinta-2">Pendiente de análisis</span>
              )}
            </Dato>
            <Dato titulo={reporte.pendiente ? 'Guardado en el dispositivo' : 'Registrado'}>{fechaLima(reporte.creadoEn)}</Dato>
            {!reporte.pendiente && <Dato titulo="Última actualización">{fechaLima(reporte.actualizadoEn)}</Dato>}
            {!reporte.pendiente && (
              <Dato titulo="Criticidad">
                <span className="num font-semibold">{formatearPuntaje(reporte.indiceCriticidad)}</span>
              </Dato>
            )}
          </dl>

          {/* Línea de tiempo */}
          <section aria-labelledby="titulo-linea-tiempo" className="border-t border-borde pt-5">
            <h3 id="titulo-linea-tiempo" className="mb-4 text-sm font-semibold">
              Línea de tiempo
            </h3>
            <ol className="m-0 list-none p-0">
              {ESTADOS_INCIDENTE.map((estado, i) => {
                const superado = i < indiceActual || (i === indiceActual && recuperado);
                const actual = i === indiceActual && !recuperado;
                const ultimo = i === ESTADOS_INCIDENTE.length - 1;
                return (
                  <li key={estado} aria-current={i === indiceActual ? 'step' : undefined} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${
                          superado
                            ? 'border-aprobado bg-aprobado text-white'
                            : actual
                              ? 'border-infra bg-superficie'
                              : 'border-borde bg-superficie'
                        }`}
                        aria-hidden="true"
                      >
                        {superado && <Check size={14} strokeWidth={2.5} />}
                        {actual && <span className="size-2.5 rounded-full bg-infra" />}
                      </span>
                      {!ultimo && <span className={`my-1 w-0.5 flex-1 ${i < indiceActual ? 'bg-aprobado' : 'bg-borde'}`} />}
                    </div>
                    <div className={`mb-3 min-w-0 flex-1 rounded-md px-3 py-2 ${actual ? 'border border-infra bg-lienzo' : ''}`}>
                      <p className={`text-sm font-semibold ${superado || actual ? 'text-tinta' : 'text-tinta-2'}`}>
                        {ETIQUETA_ESTADO[estado]}
                        {actual && (
                          <span className="ml-2 inline-flex h-5 items-center rounded-md bg-infra px-1.5 align-middle text-[11px] font-semibold text-white">
                            Estado actual
                          </span>
                        )}
                        <span className="sr-only">{superado ? ' (completado)' : actual ? ' (estado actual)' : ' (pendiente)'}</span>
                      </p>
                      <p className={`mt-0.5 text-xs ${actual ? 'text-tinta' : 'text-tinta-2'}`}>
                        {actual ? DESCRIPCION_ESTADO[estado] : superado ? 'Completado' : 'Pendiente'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Diagnóstico técnico */}
          <section aria-labelledby="titulo-diagnostico" className="border-t border-borde pt-5">
            <h3 id="titulo-diagnostico" className="mb-2 text-sm font-semibold">
              Diagnóstico técnico de la IA
            </h3>
            {reporte.diagnosticoIa ? (
              <p className="text-sm leading-relaxed">{reporte.diagnosticoIa}</p>
            ) : (
              <p className="text-sm text-tinta-2">
                {reporte.pendiente
                  ? 'El servidor analizará la fotografía cuando reciba el reporte.'
                  : 'Este reporte no tiene diagnóstico registrado.'}
              </p>
            )}
          </section>

          {/* Ubicación */}
          <section aria-labelledby="titulo-ubicacion" className="border-t border-borde pt-5">
            <h3 id="titulo-ubicacion" className="mb-2 text-sm font-semibold">
              Ubicación
            </h3>
            <div className="flex items-start gap-2">
              <MapPin size={16} strokeWidth={GROSOR_TRAZO} className="mt-0.5 shrink-0 text-tinta-2" aria-hidden="true" />
              <div className="min-w-0 text-sm">
                <p>
                  <span className="text-tinta-2">Referencia: </span>
                  {reporte.direccionReferencia}
                </p>
                <p className="num mt-1 text-xs text-tinta-2">
                  {reporte.gpsLat.toFixed(6)}, {reporte.gpsLon.toFixed(6)}
                </p>
              </div>
            </div>
            <a
              href={enlaceMapa}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-10 items-center gap-2 rounded-md border border-borde px-4 text-sm font-semibold hover:bg-lienzo"
            >
              <ExternalLink size={16} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
              Abrir en Google Maps
            </a>
          </section>

          <div className="flex justify-end border-t border-borde pt-4">
            <button
              type="button"
              onClick={onCerrar}
              className="h-10 rounded-md bg-infra px-5 text-sm font-semibold text-white hover:brightness-90"
            >
              Cerrar
            </button>
          </div>
        </div>
      </Modal>

      {visorAbierto && reporte.fotoUrl && (
        <VisorFotoModal
          fotoUrl={reporte.fotoUrl}
          codigo={reporte.codigoExpediente || undefined}
          distrito={reporte.distrito}
          fecha={reporte.creadoEn}
          onCerrar={() => setVisorAbierto(false)}
        />
      )}
    </>
  );
}
