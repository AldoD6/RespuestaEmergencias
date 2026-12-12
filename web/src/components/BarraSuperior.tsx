import { Camera, LogIn, LogOut, Map as IconoMapa, UserRound } from 'lucide-react';
import type { Resumen, Usuario } from '../types/dominio';
import { formatearEntero } from '../lib/formato';
import { GROSOR_TRAZO } from '../lib/iconos';
import { IndicadorConexion } from './IndicadorConexion';

interface Props {
  resumen: Resumen | null;
  usuario: Usuario | null;
  enLinea: boolean;
  pendientes: number;
  sincronizando: boolean;
  onSincronizar: () => void;
  onReportar: () => void;
  onAbrirLogin: () => void;
  onSalir: () => void;
}

function Kpi({ etiqueta, corta, valor, titulo }: { etiqueta: string; corta?: string; valor: string; titulo?: string }) {
  return (
    <div className="min-w-0 px-3 text-left" title={titulo ?? etiqueta}>
      <div className="truncate text-[11px] font-semibold uppercase tracking-wide text-tinta-2">
        {corta ? (
          <>
            <span className="sm:hidden">{corta}</span>
            <span className="hidden sm:inline">{etiqueta}</span>
          </>
        ) : (
          etiqueta
        )}
      </div>
      <div className="num truncate text-[15px] font-bold leading-tight">{valor}</div>
    </div>
  );
}

export function BarraSuperior(p: Props) {
  const r = p.resumen;
  const kpis = [
    { etiqueta: 'Incidentes activos', corta: 'Activos', valor: r ? formatearEntero(r.totalIncidentesActivos) : '—' },
    { etiqueta: 'Críticos ≥75', corta: 'Críticos', valor: r ? formatearEntero(r.incidentesCriticos) : '—' },
    { etiqueta: 'Población afectada', corta: 'Población', valor: r ? formatearEntero(r.poblacionTotalAfectada) : '—' },
    {
      etiqueta: 'Brecha S/',
      // La etiqueta ya lleva el símbolo: se muestra solo la cifra ("Brecha S/  943,000").
      valor: r ? formatearEntero(r.presupuestoTotalRequerido) : '—',
      titulo: 'Presupuesto total requerido para las obras activas',
    },
  ];

  return (
    <header className="no-imprimir shrink-0 border-b border-borde bg-superficie">
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
        {/* Marca */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid size-8 shrink-0 place-items-center rounded-md bg-tinta text-white" aria-hidden="true">
            <IconoMapa size={18} strokeWidth={GROSOR_TRAZO} />
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-[15px] font-bold">InfraAlerta SysInfo</h1>
            <p className="hidden truncate text-xs text-tinta-2 sm:block">Corredor Lambayeque – Jayanca</p>
          </div>
        </div>

        {/* KPIs (escritorio) */}
        <div role="group" className="hidden min-w-0 flex-1 items-center justify-center divide-x divide-borde lg:flex" aria-label="Indicadores del corredor">
          {kpis.map((k) => (
            <Kpi key={k.etiqueta} {...k} />
          ))}
        </div>

        {/* Acciones */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <IndicadorConexion
            enLinea={p.enLinea}
            pendientes={p.pendientes}
            sincronizando={p.sincronizando}
            onSincronizar={p.onSincronizar}
          />

          <button
            type="button"
            onClick={p.onReportar}
            className="flex h-10 items-center gap-2 rounded-md bg-tinta px-3 text-sm font-semibold text-white hover:bg-[#1e293b] sm:px-4"
            aria-label="Reportar daño"
          >
            <Camera size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            <span className="hidden sm:inline">Reportar Daño</span>
          </button>

          {p.usuario ? (
            <div className="flex items-center gap-1">
              <span
                className="hidden h-9 items-center gap-1.5 rounded-md border border-borde px-2 text-xs font-semibold text-tinta-2 md:flex"
                title={p.usuario.email}
              >
                <UserRound size={16} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                {p.usuario.rol === 'coordinador' ? 'Coordinador' : p.usuario.nombre || p.usuario.email}
              </span>
              <button
                type="button"
                onClick={p.onSalir}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-lienzo"
              >
                <LogOut size={18} strokeWidth={GROSOR_TRAZO} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={p.onAbrirLogin}
              aria-label="Acceso coordinador"
              title="Acceso coordinador"
              className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-tinta-2 hover:bg-lienzo"
            >
              <LogIn size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
              <span className="hidden md:inline">Coordinador</span>
            </button>
          )}
        </div>
      </div>

      {/* KPIs (móvil y tablet): franja bajo la barra */}
      <div role="group" className="grid grid-cols-4 divide-x divide-borde border-t border-borde py-1.5 lg:hidden" aria-label="Indicadores del corredor">
        {kpis.map((k) => (
          <Kpi key={k.etiqueta} {...k} />
        ))}
      </div>
    </header>
  );
}
