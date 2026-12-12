import { useCallback, useEffect, useRef, useState } from 'react';
import { EVENTO_COLA, contarPendientes, sincronizarCola, type ResultadoSincronizacion } from '../outbox';

const REINTENTO_MS = 30_000;

/** Estado de red + cola offline. Sincroniza sola al volver la conexión. */
export function useConexion(alSincronizar: (r: ResultadoSincronizacion) => void) {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine);
  const [pendientes, setPendientes] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const callback = useRef(alSincronizar);
  callback.current = alSincronizar;

  const refrescarConteo = useCallback(async () => setPendientes(await contarPendientes()), []);

  const sincronizar = useCallback(async () => {
    if (!navigator.onLine) return;
    if ((await contarPendientes()) === 0) return;
    setSincronizando(true);
    try {
      const resultado = await sincronizarCola();
      setPendientes(resultado.restantes);
      if (resultado.rechazados > 0) {
        setAviso(`${resultado.rechazados} reporte(s) fueron rechazados por el servidor y se descartaron.`);
      } else if (resultado.enviados > 0) {
        setAviso(`${resultado.enviados} reporte(s) sincronizados.`);
      }
      if (resultado.enviados > 0 || resultado.rechazados > 0) callback.current(resultado);
    } finally {
      setSincronizando(false);
    }
  }, []);

  useEffect(() => {
    void refrescarConteo();
    void sincronizar();

    const alConectar = () => {
      setEnLinea(true);
      void sincronizar();
    };
    const alDesconectar = () => setEnLinea(false);

    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);
    window.addEventListener(EVENTO_COLA, refrescarConteo);
    // Si el navegador dice "en línea" pero el servidor no respondió, se reintenta periódicamente.
    const temporizador = window.setInterval(() => void sincronizar(), REINTENTO_MS);

    return () => {
      window.removeEventListener('online', alConectar);
      window.removeEventListener('offline', alDesconectar);
      window.removeEventListener(EVENTO_COLA, refrescarConteo);
      window.clearInterval(temporizador);
    };
  }, [refrescarConteo, sincronizar]);

  // El aviso de resultado se oculta solo.
  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(null), 6000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  return { enLinea, pendientes, sincronizando, aviso, sincronizar };
}
