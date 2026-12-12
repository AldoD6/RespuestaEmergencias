import type { IncidenteDano } from '../types/dominio';
import { TarjetaIncidente } from './TarjetaIncidente';

interface Props {
  /** Ya filtrados por distrito y ordenados por criticidad descendente. */
  incidentes: IncidenteDano[];
  cargando: boolean;
  seleccionId: string | null;
  onSeleccionar: (id: string) => void;
  onAbrirFicha: (id: string) => void;
  onVerEnMapa: (id: string) => void;
}

export function PanelTriaje(p: Props) {
  return (
    <section aria-label="Triaje de daños">
      <p className="mb-3 text-xs text-tinta-2">
        <span className="num font-semibold text-tinta">{p.incidentes.length}</span> incidentes · ordenados por índice de criticidad
      </p>

      {p.cargando && p.incidentes.length === 0 && <p className="py-8 text-center text-sm text-tinta-2">Cargando incidentes…</p>}

      {!p.cargando && p.incidentes.length === 0 && (
        <p className="rounded-md border border-dashed border-borde bg-superficie p-6 text-center text-sm text-tinta-2">
          No hay incidentes activos en este ámbito.
        </p>
      )}

      <ul className="space-y-2.5">
        {p.incidentes.map((i) => (
          <li key={i.id}>
            <TarjetaIncidente
              incidente={i}
              seleccionado={i.id === p.seleccionId}
              onSeleccionar={() => p.onSeleccionar(i.id)}
              onAbrirFicha={() => p.onAbrirFicha(i.id)}
              onVerEnMapa={() => p.onVerEnMapa(i.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
