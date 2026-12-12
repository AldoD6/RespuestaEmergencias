import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, FileText, HardHat, Lock, Save } from 'lucide-react';
import { ApiError, esAbortado, guardarPlan, listarPlanes } from '../api';
import type {
  FiltroDistrito,
  ObraPostergada,
  ObraSeleccionada,
  PlanRecuperacion,
  ResultadoOptimizacion,
} from '../types/dominio';
import {
  ETIQUETA_MOTIVO,
  ETIQUETA_TIPO_INCIDENTE,
  codigoExpediente,
  formatearEntero,
  formatearSoles,
} from '../lib/formato';
import { formatearFechaYHora, etiquetaZonaHoraria } from '../lib/fechas';
import { GROSOR_TRAZO, ICONO_TIPO_INCIDENTE } from '../lib/iconos';
import {
  CUADRILLAS_MAX,
  CUADRILLAS_MIN,
  PRESUPUESTO_MAX,
  PRESUPUESTO_MIN,
  PRESUPUESTO_PASO,
  type useSimulador,
} from '../hooks/useSimulador';
import { InsigniaCriticidad } from './Insignias';

type Simulador = ReturnType<typeof useSimulador>;

interface Props {
  sim: Simulador;
  distrito: FiltroDistrito;
  esCoordinador: boolean;
  seleccionId: string | null;
  onSeleccionar: (id: string) => void;
  onAbrirFicha: (id: string) => void;
  onAbrirLogin: () => void;
  /** Tras guardar un plan, para refrescar incidentes y KPIs. */
  onPlanGuardado: () => void;
}

// ───────── Piezas ─────────

function Control(props: {
  id: string;
  etiqueta: string;
  valorTexto: string;
  min: number;
  max: number;
  paso: number;
  valor: number;
  minTexto: string;
  maxTexto: string;
  onCambio: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={props.id} className="text-sm font-semibold">
          {props.etiqueta}
        </label>
        <output htmlFor={props.id} className="num text-[18px] font-bold">
          {props.valorTexto}
        </output>
      </div>
      <input
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.paso}
        value={props.valor}
        aria-valuetext={props.valorTexto}
        onChange={(e) => props.onCambio(Number(e.target.value))}
      />
      <div className="num flex justify-between text-[11px] text-tinta-2">
        <span>{props.minTexto}</span>
        <span>{props.maxTexto}</span>
      </div>
    </div>
  );
}

function Indicador(props: { etiqueta: string; valor: string; detalle?: string; children?: ReactNode }) {
  return (
    <div className="rounded-md border border-borde bg-superficie p-3">
      <div className="text-[11px] font-semibold uppercase leading-tight tracking-wide text-tinta-2">{props.etiqueta}</div>
      <div className="num mt-1 text-[20px] font-bold leading-tight">{props.valor}</div>
      {props.detalle && <div className="num mt-0.5 text-xs text-tinta-2">{props.detalle}</div>}
      {props.children}
    </div>
  );
}

function FilaObra(props: {
  obra: ObraSeleccionada | ObraPostergada;
  seleccionada: boolean;
  aprobada: boolean;
  onSeleccionar: () => void;
  onAbrirFicha: () => void;
}) {
  const { obra: o } = props;
  const Icono = ICONO_TIPO_INCIDENTE[o.tipoInfraestructura];
  const motivo = 'motivoDescarte' in o ? ETIQUETA_MOTIVO[o.motivoDescarte] : null;

  return (
    <li
      className={`rounded-md border bg-superficie ${props.seleccionada ? 'border-tinta' : 'border-borde'} ${
        props.aprobada ? 'border-l-[3px] border-l-aprobado' : ''
      }`}
    >
      <button type="button" onClick={props.onSeleccionar} className="block w-full p-2.5 text-left hover:bg-lienzo/60">
        <div className="flex items-center justify-between gap-2">
          <span className="num text-xs font-bold">
            {'prioridadEjecucion' in o && <span className="mr-2 text-tinta-2">{String(o.prioridadEjecucion).padStart(2, '0')}</span>}
            {codigoExpediente(o)}
          </span>
          <InsigniaCriticidad indice={o.indiceCriticidad} />
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-tinta-2">
          <Icono size={14} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          {ETIQUETA_TIPO_INCIDENTE[o.tipoInfraestructura]} · {o.distrito}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="num font-bold">{formatearSoles(o.costoEstimadoSoles)}</span>
          <span className="flex items-center gap-1 text-tinta-2">
            <HardHat size={14} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            <span className="num">{o.cuadrillasRequeridas}</span> {o.cuadrillasRequeridas === 1 ? 'cuadrilla' : 'cuadrillas'}
          </span>
          {motivo && <span className="font-semibold text-tinta">{motivo}</span>}
        </div>
      </button>
      <div className="border-t border-borde px-2.5 py-1">
        <button
          type="button"
          onClick={props.onAbrirFicha}
          className="flex h-7 items-center gap-1 text-xs font-semibold text-tinta-2 hover:text-tinta"
        >
          <FileText size={14} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
          Ficha
        </button>
      </div>
    </li>
  );
}

function ListaObras(props: {
  titulo: string;
  vacio: string;
  obras: (ObraSeleccionada | ObraPostergada)[];
  aprobadas: boolean;
  seleccionId: string | null;
  onSeleccionar: (id: string) => void;
  onAbrirFicha: (id: string) => void;
}) {
  return (
    <section aria-label={props.titulo}>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {props.aprobadas && <span className="size-2.5 rounded-full bg-aprobado" aria-hidden="true" />}
        {props.titulo} <span className="num text-tinta-2">({props.obras.length})</span>
      </h3>
      {props.obras.length === 0 ? (
        <p className="rounded-md border border-dashed border-borde bg-superficie p-3 text-xs text-tinta-2">{props.vacio}</p>
      ) : (
        <ul className="space-y-2">
          {props.obras.map((o) => (
            <FilaObra
              key={o.id}
              obra={o}
              aprobada={props.aprobadas}
              seleccionada={o.id === props.seleccionId}
              onSeleccionar={() => props.onSeleccionar(o.id)}
              onAbrirFicha={() => props.onAbrirFicha(o.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// ───────── Panel ─────────

export function PanelSimulador(p: Props) {
  const { sim } = p;
  const r: ResultadoOptimizacion | null = sim.resultado;
  const [planes, setPlanes] = useState<PlanRecuperacion[]>([]);
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  const cargarPlanes = useCallback((signal?: AbortSignal) => {
    listarPlanes(signal)
      .then(setPlanes)
      .catch((e) => {
        if (!esAbortado(e)) setPlanes([]);
      });
  }, []);

  useEffect(() => {
    const c = new AbortController();
    cargarPlanes(c.signal);
    return () => c.abort();
  }, [cargarPlanes]);

  // Si cambian los controles, la confirmación pendiente deja de ser válida.
  useEffect(() => {
    setConfirmando(false);
  }, [sim.presupuesto, sim.cuadrillas, r]);

  const seleccionadas = r?.seleccionados ?? [];
  const postergadas = r?.descartados ?? [];
  const totalElegibles = seleccionadas.length + postergadas.length;
  const porcentajePresupuesto = r ? Math.min(100, (r.resumen.presupuestoUsadoSoles / sim.presupuesto) * 100) : 0;
  const porcentajeCuadrillas = r ? Math.min(100, (r.resumen.cuadrillasUsadas / sim.cuadrillas) * 100) : 0;

  async function guardar() {
    if (!r || seleccionadas.length === 0) return;
    setGuardando(true);
    setMensaje(null);
    try {
      const plan = await guardarPlan({
        presupuestoSoles: sim.presupuesto,
        numCuadrillas: sim.cuadrillas,
        obrasSeleccionadas: seleccionadas.map((o) => o.id),
      });
      setMensaje({ ok: true, texto: `Plan oficial guardado con ${plan.obrasSeleccionadas.length} obras.` });
      setConfirmando(false);
      cargarPlanes();
      p.onPlanGuardado();
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof ApiError ? e.message : 'No se pudo guardar el plan.' });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section aria-label="Simulador de recuperación" className="space-y-4">
      <div>
        <h2 className="text-[17px] font-semibold leading-tight">Modo Alcalde</h2>
        <p className="mt-0.5 text-xs text-tinta-2">
          Ámbito: <span className="font-semibold text-tinta">{p.distrito === 'Todos' ? 'Corredor completo' : p.distrito}</span>. Las obras aprobadas se resaltan en el mapa.
        </p>
      </div>

      <div className="space-y-4 rounded-md border border-borde bg-superficie p-4">
        <Control
          id="control-presupuesto"
          etiqueta="Presupuesto disponible"
          valorTexto={formatearSoles(sim.presupuesto)}
          min={PRESUPUESTO_MIN}
          max={PRESUPUESTO_MAX}
          paso={PRESUPUESTO_PASO}
          valor={sim.presupuesto}
          minTexto={formatearSoles(PRESUPUESTO_MIN)}
          maxTexto={formatearSoles(PRESUPUESTO_MAX)}
          onCambio={sim.setPresupuesto}
        />
        <Control
          id="control-cuadrillas"
          etiqueta="Cuadrillas operativas"
          valorTexto={String(sim.cuadrillas)}
          min={CUADRILLAS_MIN}
          max={CUADRILLAS_MAX}
          paso={1}
          valor={sim.cuadrillas}
          minTexto={String(CUADRILLAS_MIN)}
          maxTexto={String(CUADRILLAS_MAX)}
          onCambio={sim.setCuadrillas}
        />
      </div>

      {sim.error && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-borde bg-superficie p-3 text-xs">
          <AlertCircle size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-critico" aria-hidden="true" />
          {sim.error}
        </p>
      )}

      {!r && !sim.error && <p className="py-4 text-center text-sm text-tinta-2">Calculando plan óptimo…</p>}

      {r && (
        <>
          <div
            className={`grid grid-cols-2 gap-2.5 transition-opacity ${sim.calculando ? 'opacity-60' : ''}`}
            aria-busy={sim.calculando}
            aria-live="polite"
          >
            <Indicador
              etiqueta="Obras aprobadas"
              valor={String(r.resumen.totalObrasAprobadas)}
              detalle={`de ${totalElegibles} candidatas`}
            />
            <Indicador etiqueta="Población recuperada" valor={formatearEntero(r.resumen.poblacionRecuperada)} detalle="habitantes" />
            <Indicador
              etiqueta="Servicios esenciales protegidos"
              valor={String(r.resumen.serviciosEsencialesProtegidos)}
              detalle="tipos de infraestructura"
            />
            <Indicador
              etiqueta="Presupuesto utilizado"
              valor={formatearSoles(r.resumen.presupuestoUsadoSoles)}
              detalle={`de ${formatearSoles(sim.presupuesto)}`}
            >
              <div className="mt-2 h-1.5 rounded-full bg-lienzo" role="presentation">
                <div className="h-full rounded-full bg-aprobado" style={{ width: `${porcentajePresupuesto}%` }} />
              </div>
            </Indicador>
          </div>

          <p className="num flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-tinta-2">
            <span>
              Cuadrillas: {r.resumen.cuadrillasUsadas}/{sim.cuadrillas} ({Math.round(porcentajeCuadrillas)}%)
            </span>
            <span>Impacto cubierto: {r.resumen.porcentajeImpactoCubierto}%</span>
          </p>

          <ListaObras
            titulo="Seleccionadas para ejecución"
            vacio="Con estos recursos no alcanza para ninguna obra. Aumente el presupuesto o las cuadrillas."
            obras={seleccionadas}
            aprobadas
            seleccionId={p.seleccionId}
            onSeleccionar={p.onSeleccionar}
            onAbrirFicha={p.onAbrirFicha}
          />

          <ListaObras
            titulo="Postergadas por restricción"
            vacio="Todas las obras candidatas caben en el plan."
            obras={postergadas}
            aprobadas={false}
            seleccionId={p.seleccionId}
            onSeleccionar={p.onSeleccionar}
            onAbrirFicha={p.onAbrirFicha}
          />

          {/* Plan oficial */}
          <section className="space-y-2 border-t border-borde pt-4" aria-label="Plan oficial">
            {!confirmando ? (
              <button
                type="button"
                disabled={seleccionadas.length === 0 || guardando}
                onClick={() => (p.esCoordinador ? setConfirmando(true) : p.onAbrirLogin())}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-tinta text-sm font-semibold text-white hover:bg-[#1e293b] disabled:bg-inhabilitado"
              >
                {p.esCoordinador ? (
                  <Save size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                ) : (
                  <Lock size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                )}
                Guardar plan oficial
              </button>
            ) : (
              <div className="rounded-md border border-tinta p-3">
                <p className="text-sm">
                  Se marcarán <span className="num font-bold">{seleccionadas.length}</span> obras como{' '}
                  <span className="font-semibold">Aprobado en plan</span> por{' '}
                  <span className="num font-bold">{formatearSoles(r.resumen.presupuestoUsadoSoles)}</span>.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={guardar}
                    disabled={guardando}
                    className="h-9 flex-1 rounded-md bg-tinta text-sm font-semibold text-white hover:bg-[#1e293b] disabled:bg-inhabilitado"
                  >
                    {guardando ? 'Guardando…' : 'Confirmar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    disabled={guardando}
                    className="h-9 rounded-md border border-borde px-3 text-sm font-semibold hover:bg-lienzo"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            {!p.esCoordinador && (
              <p className="text-xs text-tinta-2">Solo un coordinador puede guardar el plan. Inicie sesión para continuar.</p>
            )}
            {mensaje && (
              <p role="status" className="flex items-start gap-2 text-xs font-semibold">
                {mensaje.ok ? (
                  <CheckCircle2 size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-aprobado" aria-hidden="true" />
                ) : (
                  <AlertCircle size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-critico" aria-hidden="true" />
                )}
                {mensaje.texto}
              </p>
            )}
          </section>
        </>
      )}

      {planes.length > 0 && (
        <section aria-label="Planes guardados" className="border-t border-borde pt-4">
          <h3 className="mb-2 text-sm font-semibold">
            Planes guardados <span className="num text-tinta-2">({planes.length})</span>
          </h3>
          <ul className="space-y-1.5">
            {planes.slice(0, 4).map((pl) => (
              <li key={pl.id} className="rounded-md border border-borde bg-superficie px-3 py-2 text-xs">
                <div className="num font-bold">{formatearFechaYHora(pl.fechaGeneracion)} {etiquetaZonaHoraria()}</div>
                <div className="num mt-0.5 text-tinta-2">
                  {formatearSoles(pl.presupuestoSoles)} · {pl.obrasSeleccionadas.length} obras · {formatearEntero(pl.poblacionBeneficiada)} hab.
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
