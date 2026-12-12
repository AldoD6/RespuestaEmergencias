import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  EVENTO_SESION_VENCIDA,
  cerrarSesion,
  guardarSesion,
  iniciarSesion,
  obtenerPerfil,
  obtenerToken,
  obtenerUsuarioGuardado,
} from '../api';
import type { Usuario } from '../types/dominio';

export function useSesion() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => (obtenerToken() ? obtenerUsuarioGuardado() : null));

  // Al abrir la app se valida el token guardado. Sin conexión se conserva la sesión local.
  useEffect(() => {
    if (!obtenerToken()) return;
    obtenerPerfil()
      .then(setUsuario)
      .catch((e) => {
        if (e instanceof ApiError && e.status !== 0) setUsuario(null);
      });
  }, []);

  useEffect(() => {
    const alVencer = () => setUsuario(null);
    window.addEventListener(EVENTO_SESION_VENCIDA, alVencer);
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, alVencer);
  }, []);

  const entrar = useCallback(async (email: string, password: string) => {
    const { token, usuario: u } = await iniciarSesion(email, password);
    guardarSesion(token, u);
    setUsuario(u);
    return u;
  }, []);

  const salir = useCallback(() => {
    // Limpieza completa de sesión
    cerrarSesion();
    setUsuario(null);
    // Renderiza inmediatamente el login sin recargar
  }, []);

  return { usuario, esCoordinador: usuario?.rol === 'coordinador', entrar, salir };
}
