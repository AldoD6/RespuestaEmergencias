// Vista de Detalle del Reporte - Ciudadano
// Muestra información completa con línea de tiempo de estados

import { X, MapPin, ExternalLink } from 'lucide-react';
import { type MiReporte } from '../api';

const ESTADOS_TIMELINE = [
  { estado: 'REPORTADO', label: 'Reportado', descripcion: 'Tu reporte ha sido recibido' },
  { estado: 'EN_EVALUACION', label: 'En Evaluación', descripcion: 'El equipo técnico está analizando' },
  { estado: 'APROBADO_PLAN', label: 'Aprobado en Plan', descripcion: 'Se ha incluido en el plan de recuperación' },
  { estado: 'EN_REPARACION', label: 'En Reparación', descripcion: 'Las cuadrillas están trabajando' },
  { estado: 'RECUPERADO', label: 'Recuperado', descripcion: 'La infraestructura ha sido reparada' },
];

interface DetalleReporteCiudadanoProps {
  reporte: MiReporte;
  onCerrar: () => void;
}

export function DetalleReporteCiudadano({ reporte, onCerrar }: DetalleReporteCiudadanoProps) {
  // Encontrar índice del estado actual
  const indiceEstadoActual = ESTADOS_TIMELINE.findIndex(e => e.estado === reporte.estado);

  // Formatter para fechas en zona horaria de Perú
  const formatearFecha = (fecha: string | Date) => {
    const date = typeof fecha === 'string' ? new Date(fecha) : fecha;
    return new Intl.DateTimeFormat('es-PE', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Lima',
    }).format(date);
  };

  const mapearTipoInfraestructura = (tipo: string) => {
    const mapeo: Record<string, string> = {
      'VIA': 'Vía / Pista',
      'PUENTE': 'Puente',
      'DRENAJE': 'Drenaje / Alcantarillado',
      'RED_ELECTRICA': 'Red Eléctrica / Poste',
      'AGUA_POTABLE': 'Agua Potable / Tubería',
      'ESTABLECIMIENTO_PUBLICO': 'Establecimiento Público',
    };
    return mapeo[tipo] || tipo;
  };

  return (
    <>
      {/* Modal de Detalle */}
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
        <div className="bg-white rounded-lg max-w-2xl w-full my-8 shadow-lg">
          {/* Encabezado */}
          <div className="bg-azul-acero/5 border-b border-borde px-6 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-tinta">Detalle del Reporte</h2>
              <p className="text-sm text-tinta-secundaria">Expediente: <code className="font-mono">{reporte.codigoExpediente}</code></p>
            </div>
            <button
              onClick={onCerrar}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label="Cerrar"
            >
              <X size={20} className="text-tinta-secundaria" />
            </button>
          </div>

          {/* Contenido scrolleable */}
          <div className="p-6 overflow-y-auto max-h-[calc(100vh-200px)] space-y-6">
            {/* Metadatos básicos */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-tinta-secundaria font-semibold mb-1">Distrito</p>
                <p className="text-sm text-tinta">{reporte.distrito}</p>
              </div>
              <div>
                <p className="text-xs text-tinta-secundaria font-semibold mb-1">Tipo de Infraestructura</p>
                <p className="text-sm text-tinta">{mapearTipoInfraestructura(reporte.tipoInfraestructura)}</p>
              </div>
              <div>
                <p className="text-xs text-tinta-secundaria font-semibold mb-1">Registrado</p>
                <p className="text-sm text-tinta">{formatearFecha(reporte.creadoEn)}</p>
              </div>
              <div>
                <p className="text-xs text-tinta-secundaria font-semibold mb-1">Severidad</p>
                <p className="text-sm text-tinta">{reporte.severidad}/5</p>
              </div>
            </div>

            {/* Título del reporte */}
            {reporte.titulo && (
              <div>
                <p className="text-xs text-tinta-secundaria font-semibold mb-2">Título</p>
                <p className="text-sm text-tinta italic">{reporte.titulo}</p>
              </div>
            )}

            {/* Ubicación */}
            <div className="border-t border-borde pt-4">
              <div className="flex items-start gap-2 mb-2">
                <MapPin size={16} className="text-tinta-secundaria mt-0.5 flex-shrink-0" strokeWidth={1.5} />
                <div>
                  <p className="text-xs text-tinta-secundaria font-semibold">Coordenadas</p>
                  <p className="text-sm font-mono text-tinta">{reporte.gpsLat.toFixed(6)}, {reporte.gpsLon.toFixed(6)}</p>
                </div>
              </div>
              {reporte.direccionReferencia && (
                <p className="text-sm text-tinta-secundaria ml-6">
                  <strong>Ref.:</strong> {reporte.direccionReferencia}
                </p>
              )}
              <a
                href={`https://www.google.com/maps/?q=${reporte.gpsLat},${reporte.gpsLon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-azul-acero hover:text-azul-acero/80 font-semibold flex items-center gap-1 mt-2 ml-6"
              >
                <ExternalLink size={12} />
                Ver en Google Maps
              </a>
            </div>

            {/* Timeline de Estados */}
            <div className="border-t border-borde pt-4">
              <p className="text-xs text-tinta-secundaria font-semibold mb-4">Línea de Tiempo</p>
              <div className="space-y-3">
                {ESTADOS_TIMELINE.map((item, idx) => {
                  const completado = idx <= indiceEstadoActual;
                  const actual = idx === indiceEstadoActual;

                  return (
                    <div key={item.estado} className="flex gap-4">
                      {/* Círculo del timeline */}
                      <div className="flex flex-col items-center pt-1">
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            completado
                              ? actual
                                ? 'bg-azul-acero border-azul-acero'
                                : 'bg-aprobado border-aprobado'
                              : 'bg-white border-borde'
                          }`}
                        >
                          {completado && !actual && (
                            <div className="w-2.5 h-2.5 bg-white rounded-full" />
                          )}
                        </div>
                        {idx < ESTADOS_TIMELINE.length - 1 && (
                          <div
                            className={`w-0.5 h-8 ${
                              completado ? 'bg-aprobado' : 'bg-borde'
                            }`}
                          />
                        )}
                      </div>

                      {/* Contenido del paso */}
                      <div className="pb-3 flex-1 pt-1">
                        <p
                          className={`text-sm font-semibold ${
                            actual
                              ? 'text-azul-acero'
                              : completado
                              ? 'text-aprobado'
                              : 'text-tinta-secundaria'
                          }`}
                        >
                          {item.label}
                        </p>
                        <p className="text-xs text-tinta-secundaria mt-1">
                          {actual ? item.descripcion : completado ? '✓ Completado' : 'Pendiente'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="bg-lienzo border-t border-borde px-6 py-3 flex justify-end">
            <button
              onClick={onCerrar}
              className="px-4 py-2 bg-azul-acero text-white font-semibold rounded-md hover:bg-azul-acero/90 transition-colors text-sm"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
