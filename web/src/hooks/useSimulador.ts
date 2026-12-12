import { useEffect, useState } from 'react';
import { ApiError, esAbortado, optimizarPlan } from '../api';
import type { FiltroDistrito, ResultadoOptimizacion } from '../types/dominio';

export const PRESUPUESTO_MIN = 30_000;
export const PRESUPUESTO_MAX = 600_000;
export const PRESUPUESTO_PASO = 10_000;
export const CUADRILLAS_MIN = 1;
export const CUADRILLAS_MAX = 12;
const DEBOUNCE_MS = 200;

/**
 * Parámetros del Modo Alcalde y su resultado. Recalcula con debounce de 200 ms al mover
 * un control, al cambiar el distrito o cuando llegan incidentes nuevos. Mientras la
 * pestaña no está activa no hace ninguna llamada.
 */
export function useSimulador(activo: boolean, distrito: FiltroDistrito, versionDatos: number) {
  const [presupuesto, setPresupuesto] = useState(200_000);
  const [cuadrillas, setCuadrillas] = useState(4);
  const [resultado, setResultado] = useState<ResultadoOptimizacion | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activo) return;
    const controlador = new AbortController();
    setCalculando(true);

    const temporizador = window.setTimeout(async () => {
      try {
        const r = await optimizarPlan(
          {
            presupuestoSoles: presupuesto,
            maxCuadrillas: cuadrillas,
            ...(distrito !== 'Todos' ? { distrito } : {}),
          },
          controlador.signal,
        );
        setResultado(r);
        setError(null);
      } catch (e) {
        if (esAbortado(e)) return;
        setError(
          e instanceof ApiError && e.status === 0
            ? 'Sin conexión: el simulador necesita el servidor.'
            : 'No se pudo calcular el plan.',
        );
      } finally {
        if (!controlador.signal.aborted) setCalculando(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [activo, presupuesto, cuadrillas, distrito, versionDatos]);

  return {
    presupuesto,
    setPresupuesto,
    cuadrillas,
    setCuadrillas,
    resultado,
    calculando: calculando && activo,
    error,
  };
}
