import { FileText, Layers, Map as IconoMapa } from 'lucide-react';
import type { IncidenteDano } from '../types/dominio';
import { ETIQUETA_TIPO_INCIDENTE, codigoExpediente, formatearSoles } from '../lib/formato';
import { GROSOR_TRAZO, ICONO_TIPO_INCIDENTE } from '../lib/iconos';
import { InsigniaCriticidad, InsigniaEstado } from './Insignias';

interface Props {
  incidente: IncidenteDano;
  seleccionado: boolean;
  onSeleccionar: () => void;
  onAbrirFicha: () => void;
  /** Solo móvil: pasar a la vista de mapa con este incidente seleccionado. */
  onVerEnMapa: () => void;
}

export function TarjetaIncidente({ incidente: i, seleccionado, onSeleccionar, onAbrirFicha, onVerEnMapa }: Props) {
  const Icono = ICONO_TIPO_INCIDENTE[i.tipoInfraestructura];
  const titulo = i.metadata.titulo ?? ETIQUETA_TIPO_INCIDENTE[i.tipoInfraestructura];

  return (
    <article
      className={`rounded-md border bg-superficie ${seleccionado ? 'border-tinta' : 'border-borde'}`}
      aria-label={`Incidente ${codigoExpediente(i)}`}
    >
      <button
        type="button"
        onClick={onSeleccionar}
        aria-pressed={seleccionado}
        className="block w-full rounded-t-md p-3 text-left hover:bg-lienzo/60"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="num text-[13px] font-bold">{codigoExpediente(i)}</span>
          <InsigniaCriticidad indice={i.indiceCriticidad} />
        </div>
        <h3 className="mt-1.5 text-sm font-semibold leading-snug">{titulo}</h3>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-tinta-2">
          <Icono size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          {ETIQUETA_TIPO_INCIDENTE[i.tipoInfraestructura]} · {i.distrito}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="num text-[13px] font-bold">{formatearSoles(i.costoEstimadoSoles)}</span>
          {i.numeroReportes > 1 && (
            <span className="flex items-center gap-1 text-xs text-tinta-2">
              <Layers size={14} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
              <span className="num">{i.numeroReportes}</span> reportes fusionados
            </span>
          )}
          <InsigniaEstado estado={i.estado} />
        </div>
      </button>

      <div className="flex items-center gap-2 border-t border-borde px-3 py-2">
        <button
          type="button"
          onClick={onAbrirFicha}
          className="flex h-8 items-center gap-1.5 rounded-md border border-borde px-2.5 text-xs font-semibold hover:bg-lienzo"
        >
          <FileText size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          Abrir ficha EDAN
        </button>
        <button
          type="button"
          onClick={onVerEnMapa}
          className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-tinta-2 hover:bg-lienzo lg:hidden"
        >
          <IconoMapa size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          Ver en mapa
        </button>
      </div>
    </article>
  );
}
