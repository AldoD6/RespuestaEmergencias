import { useCallback, useEffect, useRef, useState } from 'react';
import { listarIncidentes, listarInfraestructura, obtenerResumen } from '../api';
import type { IncidenteDano, InfraestructuraCritica, Resumen } from '../types/dominio';

const INTERVALO_MS = 60_000;

/** Carga y mantiene al día resumen, incidentes e infraestructura crítica. */
export function useDatos() {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [incidentes, setIncidentes] = useState<IncidenteDano[]>([]);
  const [infraestructura, setInfraestructura] = useState<InfraestructuraCritica[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Sube cada vez que llegan incidentes nuevos; el simulador lo usa para recalcular. */
  const [version, setVersion] = useState(0);
  const enCurso = useRef(false);

  const recargar = useCallback(async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    const [r, i, f] = await Promise.allSettled([obtenerResumen(), listarIncidentes(), listarInfraestructura()]);
    if (r.status === 'fulfilled') setResumen(r.value);
    if (i.status === 'fulfilled') {
      setIncidentes(i.value);
      setVersion((v) => v + 1);
    }
    if (f.status === 'fulfilled') setInfraestructura(f.value);
    const fallo = [r, i, f].find((x) => x.status === 'rejected');
    setError(fallo ? 'No se pudieron actualizar los datos. Se muestra la última información disponible.' : null);
    setCargando(false);
    enCurso.current = false;
  }, []);

  useEffect(() => {
    void recargar();
    const refrescar = () => {
      if (document.visibilityState === 'visible') void recargar();
    };
    const temporizador = window.setInterval(refrescar, INTERVALO_MS);
    window.addEventListener('online', refrescar);
    document.addEventListener('visibilitychange', refrescar);
    return () => {
      window.clearInterval(temporizador);
      window.removeEventListener('online', refrescar);
      document.removeEventListener('visibilitychange', refrescar);
    };
  }, [recargar]);

  return { resumen, incidentes, infraestructura, cargando, error, version, recargar };
}
