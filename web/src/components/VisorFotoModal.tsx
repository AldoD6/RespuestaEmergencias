/**
 * web/src/components/VisorFotoModal.tsx
 * Visor de fotografía a pantalla completa (lightbox)
 */

import { useEffect } from 'react';
import { X } from 'lucide-react';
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
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onCerrar}
    >
      {/* Contenedor de imagen */}
      <div className="relative flex flex-col gap-2 p-4" onClick={(e) => e.stopPropagation()}>
        {/* Botón cerrar */}
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar visor"
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
        >
          <X size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
        </button>

        {/* Imagen */}
        <img
          src={fotoUrl}
          alt={codigo ? `Fotografía del incidente ${codigo}` : 'Fotografía del incidente'}
          className="max-h-[88vh] max-w-[90vw] rounded-md object-contain"
        />

        {/* Pie con metadata en zona horaria Perú */}
        {(codigo || distrito || fecha) && (
          <div className="rounded-md bg-black/50 px-3 py-2 text-xs text-white">
            <div className="font-mono space-y-1">
              {codigo && <div>{codigo}</div>}
              {distrito && <div>{distrito}</div>}
              {fecha && (
                <div>
                  {formatearFechaYHora(fecha)} <span className="text-tinta-2">{etiquetaZonaHoraria()}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Ayuda: ESC para cerrar */}
        <div className="text-center text-xs text-white/60">Presiona ESC para cerrar</div>
      </div>
    </div>
  );
}
