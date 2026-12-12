/**
 * web/src/components/VisorFotoModal.tsx
 * Visor de fotografía a pantalla completa (lightbox) ampliado con zoom
 */

import { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { formatearFechaYHora, etiquetaZonaHoraria } from '../lib/fechas';
import { GROSOR_TRAZO } from '../lib/iconos';

interface Props {
  fotoUrl: string;
  codigo?: string;
  distrito?: string;
  fecha?: string | Date;
  onCerrar: () => void;
}

export function VisorFotoModal({ fotoUrl, codigo, distrito, fecha, onCerrar }: Props) {
  const [zoom, setZoom] = useState<1 | 2>(1);

  // Cerrar con ESC
  useEffect(() => {
    const manejarTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [onCerrar]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visor de fotografía"
      className="fixed inset-0 z-[9999] bg-slate-950/95 flex flex-col"
      onClick={onCerrar}
    >
      {/* Barra superior con metadata y controles */}
      <header className="shrink-0 flex items-center justify-between gap-4 px-4 py-3 border-b border-white/10" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 flex-1">
          <div className="num text-sm font-semibold text-white">
            {codigo && <span className="mr-3">{codigo}</span>}
            {distrito && <span className="text-white/70">· {distrito}</span>}
          </div>
          {fecha && (
            <div className="num text-xs text-white/60 mt-0.5">
              {formatearFechaYHora(fecha)} <span className="text-white/40">{etiquetaZonaHoraria()}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Botón Zoom */}
          <button
            type="button"
            onClick={() => setZoom(zoom === 1 ? 2 : 1)}
            aria-label={zoom === 1 ? 'Ampliar al 200%' : 'Reducir al 100%'}
            title={zoom === 1 ? 'Ampliar (2x)' : 'Reducir (1x)'}
            className="flex h-10 items-center gap-2 rounded-md bg-white/10 hover:bg-white/20 px-3 text-sm font-semibold text-white transition-colors"
          >
            {zoom === 1 ? (
              <ZoomIn size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            ) : (
              <ZoomOut size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            )}
            <span className="num">{zoom === 1 ? '1x' : '2x'}</span>
          </button>

          {/* Botón Cerrar */}
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar visor"
            title="Cerrar visor (ESC)"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-white/10 hover:bg-white/20 text-white transition-colors"
          >
            <X size={20} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Contenedor de imagen con scroll si está en zoom */}
      <div 
        className="flex-1 flex items-center justify-center p-2 sm:p-4 overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={fotoUrl}
          alt={codigo ? `Fotografía del incidente ${codigo}` : 'Fotografía del incidente'}
          className="rounded-md object-contain transition-transform duration-200"
          style={{
            maxWidth: zoom === 1 ? '96vw' : 'none',
            maxHeight: zoom === 1 ? '86vh' : 'none',
            width: zoom === 1 ? 'auto' : '192vw',
            height: zoom === 1 ? 'auto' : 'auto',
            transform: zoom === 2 ? 'scale(1)' : 'scale(1)',
          }}
        />
      </div>

      {/* Pie con ayuda */}
      <footer className="shrink-0 py-2 text-center">
        <p className="text-xs text-white/50">
          Presiona <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-mono text-[11px]">ESC</kbd> para cerrar
        </p>
      </footer>
    </div>
  );
}
