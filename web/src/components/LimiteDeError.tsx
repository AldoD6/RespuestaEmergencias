import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { GROSOR_TRAZO } from '../lib/iconos';

interface Props {
  children: ReactNode;
}

/** Si un componente falla al renderizar, se muestra un aviso en lugar de una pantalla en blanco. */
export class LimiteDeError extends Component<Props, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Error de interfaz:', error, info.componentStack);
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className="grid h-dvh place-items-center bg-lienzo p-6">
        <div className="max-w-sm rounded-lg border border-borde bg-superficie p-6 text-center">
          <AlertTriangle size={28} strokeWidth={GROSOR_TRAZO} className="mx-auto text-critico" aria-hidden="true" />
          <h1 className="mt-3 text-[20px] font-semibold">Ocurrió un error inesperado</h1>
          <p className="mt-1.5 text-sm text-tinta-2">
            Los reportes pendientes siguen guardados en este dispositivo. Recargue la página para continuar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 h-10 rounded-md bg-tinta px-4 text-sm font-semibold text-white hover:bg-[#1e293b]"
          >
            Recargar
          </button>
        </div>
      </div>
    );
  }
}
