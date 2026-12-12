import { useEffect, useId, useRef, type ComponentType, type ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, type LucideProps } from 'lucide-react';
import { GROSOR_TRAZO } from '../lib/iconos';

export type TipoAviso = 'exito' | 'error' | 'advertencia' | 'info';

export interface AccionAviso {
  texto: string;
  onClick: () => void;
  /** `primaria` (azul acero) o `secundaria` (contorno). Por defecto, la última acción es la primaria. */
  variante?: 'primaria' | 'secundaria';
}

interface Props {
  tipo: TipoAviso;
  titulo: string;
  mensaje: ReactNode;
  /**
   * Botones, de izquierda a derecha en escritorio (en móvil la última queda arriba).
   * La última recibe el foco inicial. Si falta, se muestra un único "Entendido" que cierra el aviso.
   */
  acciones?: AccionAviso[];
  /** Esc, clic fuera del cuadro o botón de cierre por defecto. */
  onCerrar: () => void;
}

const ICONO: Record<TipoAviso, ComponentType<LucideProps>> = {
  exito: CheckCircle2,
  error: AlertCircle,
  advertencia: AlertTriangle,
  info: Info,
};

// Clases literales para que Tailwind las detecte.
const COLOR_ICONO: Record<TipoAviso, string> = {
  exito: 'text-aprobado',
  error: 'text-critico',
  advertencia: 'text-medio',
  info: 'text-infra',
};

const FOCALIZABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

/**
 * Aviso modal reutilizable (éxito, error, advertencia, información, confirmación). Sustituye a
 * los diálogos nativos del navegador. Escape y clic fuera lo cierran, el foco queda dentro del cuadro
 * y vuelve al elemento que lo abrió. Se escucha el teclado en la fase de captura para que Escape
 * cierre solo este aviso y no también el diálogo que haya debajo.
 */
export function ModalAviso({ tipo, titulo, mensaje, acciones, onCerrar }: Props) {
  const idTitulo = useId();
  const idMensaje = useId();
  const caja = useRef<HTMLDivElement>(null);
  const alCerrar = useRef(onCerrar);
  alCerrar.current = onCerrar;

  const Icono = ICONO[tipo];
  const botones: AccionAviso[] = acciones?.length ? acciones : [{ texto: 'Entendido', onClick: onCerrar }];

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const el = caja.current;
    el?.querySelector<HTMLElement>('[data-autofocus]')?.focus();

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        alCerrar.current();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCALIZABLES)];
      if (items.length === 0) return;
      const primero = items[0];
      const ultimo = items[items.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === primero || !el.contains(activo))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (activo === ultimo || !el.contains(activo))) {
        e.preventDefault();
        primero.focus();
      }
      e.stopPropagation();
    };
    window.addEventListener('keydown', alTeclear, true);
    return () => {
      window.removeEventListener('keydown', alTeclear, true);
      previo?.focus?.();
    };
  }, []);

  return (
    <div
      className="no-imprimir fixed inset-0 z-[3000] flex items-end justify-center bg-[rgba(15,23,42,0.5)] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        ref={caja}
        role={tipo === 'error' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idMensaje}
        className="max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-lg border border-borde bg-superficie p-6 shadow-[0_4px_12px_rgba(0,0,0,0.1)] sm:rounded-lg"
      >
        <div className="flex items-start gap-3">
          <Icono size={24} strokeWidth={GROSOR_TRAZO} className={`mt-0.5 shrink-0 ${COLOR_ICONO[tipo]}`} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id={idTitulo} className="text-[20px] font-semibold leading-tight">
              {titulo}
            </h2>
            <div id={idMensaje} className="mt-2 break-words text-sm leading-relaxed text-tinta-2">
              {mensaje}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {botones.map((accion, i) => {
            const esUltima = i === botones.length - 1;
            const primaria = (accion.variante ?? (esUltima ? 'primaria' : 'secundaria')) === 'primaria';
            return (
              <button
                key={accion.texto}
                type="button"
                data-autofocus={esUltima ? '' : undefined}
                onClick={accion.onClick}
                className={`h-10 rounded-md px-5 text-sm font-semibold ${
                  primaria
                    ? 'bg-infra text-white hover:brightness-90'
                    : 'border border-borde bg-superficie text-tinta hover:bg-lienzo'
                }`}
              >
                {accion.texto}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
