import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { IncidenteDano } from '../types/dominio';
import { GROSOR_TRAZO } from '../lib/iconos';
import { TarjetaIncidente } from './TarjetaIncidente';

type OrdenTriaje = 'criticidad' | 'recientes';

interface Props {
  /** Ya filtrados por distrito y ordenados por criticidad descendente. */
  incidentes: IncidenteDano[];
  cargando: boolean;
  seleccionId: string | null;
  onSeleccionar: (id: string) => void;
  onAbrirFicha: (id: string) => void;
  onVerEnMapa: (id: string) => void;
  onActualizar: () => void;
}

export function PanelTriaje(p: Props) {
  const [orden, setOrden] = useState<OrdenTriaje>('criticidad');

  const incidentesOrdenados = useMemo(() => {
    if (orden === 'recientes') {
      return [...p.incidentes].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return p.incidentes; // Ya vienen ordenados por criticidad desde el hook
  }, [p.incidentes, orden]);

  return (
    <section aria-label="Triaje de daños">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs text-tinta-2">
          <span className="num font-semibold text-tinta">{p.incidentes.length}</span> incidentes
        </p>

        <div className="flex items-center gap-2">
          <label htmlFor="orden-triaje" className="sr-only">
            Ordenar por
          </label>
          <select
            id="orden-triaje"
            value={orden}
            onChange={(e) => setOrden(e.target.value as OrdenTriaje)}
            className="h-8 rounded-md border border-borde bg-superficie px-2 text-xs font-semibold hover:bg-lienzo"
          >
            <option value="criticidad">Mayor criticidad</option>
            <option value="recientes">Más recientes</option>
          </select>

          <button
            type="button"
            onClick={p.onActualizar}
            disabled={p.cargando}
            aria-label="Actualizar lista"
            title="Actualizar lista"
            className="grid size-8 place-items-center rounded-md border border-borde hover:bg-lienzo disabled:opacity-50"
          >
            <RefreshCw size={16} strokeWidth={GROSOR_TRAZO} className={p.cargando ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {p.cargando && p.incidentes.length === 0 && <p className="py-8 text-center text-sm text-tinta-2">Cargando incidentes…</p>}

      {!p.cargando && p.incidentes.length === 0 && (
        <p className="rounded-md border border-dashed border-borde bg-superficie p-6 text-center text-sm text-tinta-2">
          No hay incidentes activos en este ámbito.
        </p>
      )}

      <ul className="space-y-2.5">
        {incidentesOrdenados.map((i) => (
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
