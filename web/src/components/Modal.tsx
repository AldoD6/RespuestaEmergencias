import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { GROSOR_TRAZO } from '../lib/iconos';

interface Props {
  titulo: string;
  onCerrar: () => void;
  /** `amplio` (720 px) para contenido extenso, como el seguimiento de un reporte. */
  ancho?: 'normal' | 'amplio';
  children: ReactNode;
}

const FOCALIZABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Diálogo modal: Escape cierra, Tab queda dentro del diálogo y el foco vuelve al disparador. */
export function Modal({ titulo, onCerrar, ancho = 'normal', children }: Props) {
  const idTitulo = useId();
  const caja = useRef<HTMLDivElement>(null);
  const alCerrar = useRef(onCerrar);
  alCerrar.current = onCerrar;

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const el = caja.current;
    // focus() devuelve undefined: hay que elegir el destino antes, no encadenar con `??`.
    (el?.querySelector<HTMLElement>('[data-autofocus]') ?? el)?.focus();

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        alCerrar.current();
        return;
      }
      if (e.key !== 'Tab' || !el) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCALIZABLES)];
      if (items.length === 0) return;
      const primero = items[0];
      const ultimo = items[items.length - 1];
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      previo?.focus();
    };
  }, []);

  return (
    <div
      className="no-imprimir fixed inset-0 z-[2000] flex items-end justify-center bg-[rgba(15,23,42,0.5)] p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={`flex max-h-[92dvh] w-full flex-col rounded-t-lg border border-borde bg-superficie sm:rounded-lg ${
          ancho === 'amplio' ? 'max-w-[720px]' : 'max-w-[480px]'
        }`}
      >
        <div className="flex items-center justify-between border-b border-borde px-6 py-4">
          <h2 id={idTitulo} className="text-[20px] font-semibold leading-tight">
            {titulo}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="-mr-2 grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-lienzo"
          >
            <X size={20} strokeWidth={GROSOR_TRAZO} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
