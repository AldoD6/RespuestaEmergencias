import type { EstadoIncidente } from '../types/dominio';
import { ETIQUETA_ESTADO, ETIQUETA_NIVEL, formatearPuntaje, nivelCriticidad, type NivelCriticidad } from '../lib/formato';

// Clases literales para que Tailwind las detecte. El color semántico va en el borde y el
// punto; el texto queda en tinta para mantener contraste AA (el ámbar sobre blanco no lo cumple).
const BORDE_NIVEL: Record<NivelCriticidad, string> = {
  critico: 'border-critico',
  medio: 'border-medio',
  moderado: 'border-moderado',
};
const PUNTO_NIVEL: Record<NivelCriticidad, string> = {
  critico: 'bg-critico',
  medio: 'bg-medio',
  moderado: 'bg-moderado',
};

export function InsigniaCriticidad({ indice, conEtiqueta = false }: { indice: number; conEtiqueta?: boolean }) {
  const nivel = nivelCriticidad(indice);
  return (
    <span
      className={`num inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border bg-superficie px-2 text-xs font-bold ${BORDE_NIVEL[nivel]}`}
      title={`Criticidad ${ETIQUETA_NIVEL[nivel].toLowerCase()}`}
    >
      <span className={`size-2 rounded-full ${PUNTO_NIVEL[nivel]}`} aria-hidden="true" />
      {formatearPuntaje(indice)}
      {conEtiqueta && <span className="font-sans font-semibold">· {ETIQUETA_NIVEL[nivel]}</span>}
    </span>
  );
}

export function InsigniaEstado({ estado }: { estado: EstadoIncidente }) {
  const verde = estado === 'APROBADO_PLAN' || estado === 'RECUPERADO';
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-borde bg-superficie px-2 text-xs font-semibold text-tinta-2">
      <span className={`size-2 rounded-full ${verde ? 'bg-aprobado' : 'bg-inhabilitado'}`} aria-hidden="true" />
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}
