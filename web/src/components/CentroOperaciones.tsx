// Centro de Operaciones - Coordinadores Municipales
// Mapa + Triaje + Simulador (ruta /coordinador)

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ListChecks, Map as IconoMapa, Loader2 } from 'lucide-react';
import type { FiltroDistrito } from '../types/dominio';
import { GROSOR_TRAZO } from '../lib/iconos';
import { useConexion } from '../hooks/useConexion';
import { useDatos } from '../hooks/useDatos';
import { useSesion } from '../hooks/useSesion';
import { useSimulador } from '../hooks/useSimulador';
import { BarraSuperior } from './BarraSuperior';
import { FichaIncidente } from './FichaIncidente';
import { ModalLogin } from './ModalLogin';
import { ModalReporte } from './ModalReporte';
import { PanelOperativo, type Pestana } from './PanelOperativo';
import { PanelSimulador } from './PanelSimulador';
import { PanelTriaje } from './PanelTriaje';

const MapaOperaciones = lazy(() => import('./MapaOperaciones').then((m) => ({ default: m.MapaOperaciones })));

type VistaMovil = 'mapa' | 'panel';
type Modal = null | 'reporte' | 'login';

/** Contenedor: Guardia de Autenticación */
export function CentroOperaciones() {
  const sesion = useSesion();
  const [validandoToken, setValidandoToken] = useState(true);

  // Validar token al cargar
  useEffect(() => {
    if (!sesion.usuario) {
      setValidandoToken(false);
      return;
    }
    setValidandoToken(false);
  }, [sesion.usuario]);

  // Si no hay usuario o está validando, mostrar login
  if (validandoToken || !sesion.usuario || !sesion.esCoordinador) {
    return (
      <div className="min-h-screen bg-lienzo flex items-center justify-center px-4">
        <div className="max-w-md w-full">
          <div className="bg-superficie border border-borde rounded-lg p-8 text-center">
            <h1 className="text-2xl font-semibold text-tinta mb-2">Centro de Operaciones</h1>
            <p className="text-tinta-secundaria mb-6">Acceso Institucional - Coordinadores Municipales</p>

            {validandoToken && (
              <div className="flex items-center justify-center gap-2 py-4">
                <Loader2 className="animate-spin text-azul-acero" size={20} />
                <span className="text-sm text-tinta-secundaria">Validando acceso...</span>
              </div>
            )}

            {!validandoToken && !sesion.usuario && (
              <ModalLogin onEntrar={sesion.entrar} onCerrar={() => {}} />
            )}
          </div>
        </div>
      </div>
    );
  }

  // Si hay usuario y es coordinador, mostrar panel
  return <PanelCentroOperaciones />;
}

/** Panel Operativo: Mapa + Triaje + Simulador (SOLO con usuario autenticado) */
function PanelCentroOperaciones() {
  // Todos los hooks declarados al inicio, ANTES de cualquier return
  const datos = useDatos();
  const sesion = useSesion();
  const { recargar } = datos;
  const conexion = useConexion(useCallback(() => void recargar(), [recargar]));

  const [distrito, setDistrito] = useState<FiltroDistrito>('Todos');
  const [pestana, setPestana] = useState<Pestana>('triaje');
  const [vistaMovil, setVistaMovil] = useState<VistaMovil>('mapa');
  const [seleccionId, setSeleccionId] = useState<string | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);

  const simulandoActivo = pestana === 'simulador';
  const sim = useSimulador(simulandoActivo, distrito, datos.version);

  const incidentesVisibles = useMemo(
    () =>
      datos.incidentes
        .filter((i) => i.estado !== 'RECUPERADO' && (distrito === 'Todos' || i.distrito === distrito))
        .sort((a, b) => b.indiceCriticidad - a.indiceCriticidad),
    [datos.incidentes, distrito],
  );

  const infraestructuraVisible = useMemo(
    () => datos.infraestructura.filter((f) => distrito === 'Todos' || f.distrito === distrito),
    [datos.infraestructura, distrito],
  );

  const aprobadosIds = useMemo(
    () => (simulandoActivo && sim.resultado ? new Set(sim.resultado.seleccionados.map((o) => o.id)) : null),
    [simulandoActivo, sim.resultado],
  );

  const fichaBase = useMemo(
    () => (fichaId ? (datos.incidentes.find((i) => i.id === fichaId) ?? null) : null),
    [fichaId, datos.incidentes],
  );

  useEffect(() => {
    if (fichaId && !datos.cargando && !fichaBase) setFichaId(null);
  }, [fichaId, fichaBase, datos.cargando]);

  const cambiarDistrito = (d: FiltroDistrito) => {
    setDistrito(d);
    const sel = datos.incidentes.find((i) => i.id === seleccionId);
    if (sel && d !== 'Todos' && sel.distrito !== d) {
      setSeleccionId(null);
      setFichaId(null);
    }
  };

  const abrirFicha = (id: string) => {
    setSeleccionId(id);
    setFichaId(id);
    setPestana('triaje');
  };

  const alClicMarcador = (id: string) => {
    abrirFicha(id);
    setVistaMovil('panel');
  };

  const verEnMapa = (id: string) => {
    setSeleccionId(id);
    setVistaMovil('mapa');
  };

  const deseleccionar = () => {
    setSeleccionId(null);
    setFichaId(null);
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-[#F4F5F7]">
      <BarraSuperior
        resumen={datos.resumen}
        usuario={sesion.usuario}
        enLinea={conexion.enLinea}
        pendientes={conexion.pendientes}
        sincronizando={conexion.sincronizando}
        onSincronizar={() => void conexion.sincronizar()}
        onReportar={() => setModal('reporte')}
        onAbrirLogin={() => setModal('login')}
        onSalir={sesion.salir}
      />

      {(datos.error || conexion.aviso) && (
        <div role="status" className="no-imprimir shrink-0 border-b border-borde bg-superficie px-4 py-1.5 text-xs text-tinta-2">
          {conexion.aviso ?? datos.error}
        </div>
      )}

      <main className="no-imprimir flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Mapa: 100% alto y ancho en desktop, pantalla completa en móvil cuando activo */}
        <section 
          aria-label="Mapa de operaciones" 
          className={`${vistaMovil === 'mapa' ? 'flex' : 'hidden'} lg:flex flex-1 h-full min-w-0 relative`}
        >
          <Suspense fallback={<div className="grid h-full w-full place-items-center text-sm text-tinta-2">Cargando mapa…</div>}>
            <MapaOperaciones
              incidentes={incidentesVisibles}
              infraestructura={infraestructuraVisible}
              distrito={distrito}
              onDistrito={cambiarDistrito}
              seleccionId={seleccionId}
              onSeleccionar={alClicMarcador}
              onDeseleccionar={deseleccionar}
              aprobadosIds={aprobadosIds}
            />
          </Suspense>
        </section>

        {/* Panel lateral: ancho fijo en desktop, scroll interno, pantalla completa en móvil cuando activo */}
        <aside
          aria-label="Panel operativo"
          className={`${vistaMovil === 'panel' ? 'flex' : 'hidden'} lg:flex w-full lg:w-[420px] xl:w-[460px] h-full shrink-0 border-l border-slate-200 bg-white flex-col overflow-hidden`}
        >
          <PanelOperativo pestana={pestana} onPestana={setPestana} totalIncidentes={incidentesVisibles.length}>
            {pestana === 'triaje' ? (
              fichaBase ? (
                <FichaIncidente
                  base={fichaBase}
                  esCoordinador={sesion.esCoordinador}
                  onVolver={() => setFichaId(null)}
                  onVerEnMapa={() => verEnMapa(fichaBase.id)}
                  onEstadoCambiado={() => void recargar()}
                />
              ) : (
                <PanelTriaje
                  incidentes={incidentesVisibles}
                  cargando={datos.cargando}
                  seleccionId={seleccionId}
                  onSeleccionar={setSeleccionId}
                  onAbrirFicha={abrirFicha}
                  onVerEnMapa={verEnMapa}
                  onActualizar={() => void recargar()}
                />
              )
            ) : (
              <PanelSimulador
                sim={sim}
                distrito={distrito}
                esCoordinador={sesion.esCoordinador}
                seleccionId={seleccionId}
                onSeleccionar={setSeleccionId}
                onAbrirFicha={abrirFicha}
                onAbrirLogin={() => setModal('login')}
                onPlanGuardado={() => void recargar()}
              />
            )}
          </PanelOperativo>
        </aside>
      </main>

      {/* Navegación móvil: fija abajo */}
      <nav aria-label="Vista" className="no-imprimir flex shrink-0 border-t border-borde bg-superficie pb-[env(safe-area-inset-bottom)] lg:hidden">
        {(
          [
            ['mapa', 'Mapa', IconoMapa],
            ['panel', 'Panel', ListChecks],
          ] as const
        ).map(([id, texto, Icono]) => (
          <button
            key={id}
            type="button"
            aria-current={vistaMovil === id ? 'page' : undefined}
            onClick={() => setVistaMovil(id)}
            className={`flex h-12 flex-1 items-center justify-center gap-2 border-t-2 text-sm font-semibold ${
              vistaMovil === id ? 'border-tinta text-tinta' : 'border-transparent text-tinta-2'
            }`}
          >
            <Icono size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            {texto}
          </button>
        ))}
      </nav>

      {modal === 'reporte' && (
        <ModalReporte
          distritoInicial={distrito}
          enLinea={conexion.enLinea}
          onCerrar={() => setModal(null)}
          onRegistrado={() => void recargar()}
        />
      )}
      {modal === 'login' && <ModalLogin onEntrar={sesion.entrar} onCerrar={() => setModal(null)} />}
    </div>
  );
}
