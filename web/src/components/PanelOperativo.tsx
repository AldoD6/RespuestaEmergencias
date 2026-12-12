import type { KeyboardEvent, ReactNode } from 'react';
import { ClipboardList, SlidersHorizontal } from 'lucide-react';
import { GROSOR_TRAZO } from '../lib/iconos';

export type Pestana = 'triaje' | 'simulador';

interface Props {
  pestana: Pestana;
  onPestana: (p: Pestana) => void;
  totalIncidentes: number;
  children: ReactNode;
}

const PESTANAS: { id: Pestana; texto: string; corta?: string; Icono: typeof ClipboardList }[] = [
  { id: 'triaje', texto: 'Triaje de Daños', Icono: ClipboardList },
  { id: 'simulador', texto: 'Simulador de Recuperación', corta: 'Simulador', Icono: SlidersHorizontal },
];

export function PanelOperativo({ pestana, onPestana, totalIncidentes, children }: Props) {
  // Flechas izquierda/derecha cambian de pestaña (patrón WAI-ARIA de tabs).
  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const actual = PESTANAS.findIndex((t) => t.id === pestana);
    const siguiente = (actual + (e.key === 'ArrowRight' ? 1 : -1) + PESTANAS.length) % PESTANAS.length;
    onPestana(PESTANAS[siguiente].id);
    document.getElementById(`pestana-${PESTANAS[siguiente].id}`)?.focus();
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-lienzo">
      <div role="tablist" aria-label="Panel operativo" onKeyDown={alTeclear} className="flex shrink-0 border-b border-borde bg-superficie">
        {PESTANAS.map(({ id, texto, corta, Icono }) => {
          const activa = id === pestana;
          return (
            <button
              key={id}
              id={`pestana-${id}`}
              role="tab"
              type="button"
              aria-selected={activa}
              aria-controls="panel-operativo"
              tabIndex={activa ? 0 : -1}
              onClick={() => onPestana(id)}
              className={`flex h-11 flex-1 items-center justify-center gap-2 border-b-2 px-2 text-[13px] font-semibold ${
                activa ? 'border-tinta text-tinta' : 'border-transparent text-tinta-2 hover:bg-lienzo'
              }`}
            >
              <Icono size={17} strokeWidth={GROSOR_TRAZO} aria-hidden="true" className="shrink-0" />
              {corta ? (
                <>
                  <span className="truncate sm:hidden lg:inline xl:hidden">{corta}</span>
                  <span className="hidden truncate sm:inline lg:hidden xl:inline">{texto}</span>
                </>
              ) : (
                <span className="truncate">{texto}</span>
              )}
              {id === 'triaje' && <span className="num rounded-md border border-borde px-1.5 text-[11px]">{totalIncidentes}</span>}
            </button>
          );
        })}
      </div>
      <div id="panel-operativo" role="tabpanel" aria-labelledby={`pestana-${pestana}`} className="min-h-0 flex-1 overflow-y-auto p-3">
        {children}
      </div>
    </div>
  );
}
