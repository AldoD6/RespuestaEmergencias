import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { divIcon, latLngBounds, type DivIcon } from 'leaflet';
import { Circle, MapContainer, Marker, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import { AlertTriangle, Building2, ExternalLink, type LucideProps } from 'lucide-react';
import {
  DISTRITOS,
  type FiltroDistrito,
  type IncidenteDano,
  type InfraestructuraCritica,
} from '../types/dominio';
import {
  COLOR_NIVEL,
  ETIQUETA_TIPO_INCIDENTE,
  ETIQUETA_TIPO_INFRA,
  codigoExpediente,
  formatearEntero,
  formatearPuntaje,
  nivelCriticidad,
} from '../lib/formato';
import { GROSOR_TRAZO, ICONO_TIPO_INFRA } from '../lib/iconos';
import { MAPAS_DISPONIBLES, MAPA_BASE_DEFECTO } from '../lib/mapaBase';

const CENTRO: [number, number] = [-6.56, -79.87];
const ZOOM_INICIAL = 11;
const RADIO_IMPACTO_M = 500;
const COLOR_APROBADO = '#059669';

// ───────── Íconos de marcador (cacheados: Leaflet solo repinta si cambia la instancia) ─────────

const cacheIncidentes = new Map<string, DivIcon>();

function iconoIncidente(i: IncidenteDano, aprobado: boolean, atenuado: boolean, seleccionado: boolean): DivIcon {
  const color = COLOR_NIVEL[nivelCriticidad(i.indiceCriticidad)];
  const puntaje = Math.round(i.indiceCriticidad);
  const clave = `${color}|${puntaje}|${aprobado}|${atenuado}|${seleccionado}`;
  let icono = cacheIncidentes.get(clave);
  if (!icono) {
    const clases = ['mk-incidente', aprobado && 'aprobado', atenuado && 'atenuado', seleccionado && 'seleccionado']
      .filter(Boolean)
      .join(' ');
    icono = divIcon({
      className: '',
      html: `<div class="${clases}" style="--c:${color}">${puntaje}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    cacheIncidentes.set(clave, icono);
  }
  return icono;
}

const cacheInfra = new Map<string, DivIcon>();

function iconoInfra(tipo: InfraestructuraCritica['tipo'], cercana: boolean): DivIcon {
  const clave = `${tipo}|${cercana}`;
  let icono = cacheInfra.get(clave);
  if (!icono) {
    const Icono: ComponentType<LucideProps> = ICONO_TIPO_INFRA[tipo] ?? Building2;
    const svg = renderToStaticMarkup(<Icono size={14} strokeWidth={GROSOR_TRAZO} color="#FFFFFF" aria-hidden="true" />);
    icono = divIcon({
      className: '',
      html: `<div class="mk-infra${cercana ? ' cercana' : ''}">${svg}</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    cacheInfra.set(clave, icono);
  }
  return icono;
}

// ───────── Ayudantes dentro del mapa ─────────

/** Leaflet no detecta cambios de tamaño del contenedor (p. ej. al cambiar de pestaña en móvil). */
function AjustarTamano() {
  const mapa = useMap();
  useEffect(() => {
    const observador = new ResizeObserver(() => mapa.invalidateSize());
    observador.observe(mapa.getContainer());
    return () => observador.disconnect();
  }, [mapa]);
  return null;
}

const reducirMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** En móvil el mapa está oculto (tamaño 0) cuando se elige un incidente desde el panel; flyTo/fitBounds darían NaN. */
const mapaVisible = (m: { getSize: () => { x: number; y: number } }) => {
  const { x, y } = m.getSize();
  return x > 0 && y > 0;
};

/** Al cambiar de distrito, encuadra sus puntos (o vuelve a la vista del corredor). */
function AjustarVista({ distrito, puntos }: { distrito: FiltroDistrito; puntos: [number, number][] }) {
  const mapa = useMap();
  const ultimos = useRef(puntos);
  ultimos.current = puntos;
  const primera = useRef(true);

  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (!mapaVisible(mapa)) return;
    const animate = !reducirMovimiento();
    if (distrito === 'Todos' || ultimos.current.length === 0) {
      mapa.setView(CENTRO, ZOOM_INICIAL, { animate });
    } else {
      mapa.fitBounds(latLngBounds(ultimos.current), { padding: [48, 48], maxZoom: 14, animate });
    }
  }, [distrito, mapa]);
  return null;
}

/** Un clic en el mapa vacío quita la selección (los marcadores no propagan el clic). */
function AlHacerClic({ onClic }: { onClic: () => void }) {
  useMapEvents({ click: onClic });
  return null;
}

/** Centra el mapa en el incidente seleccionado. */
function SeguirSeleccion({ incidente }: { incidente: IncidenteDano | null }) {
  const mapa = useMap();
  const id = incidente?.id;
  const lat = incidente?.gpsLat;
  const lon = incidente?.gpsLon;
  useEffect(() => {
    if (id === undefined || lat === undefined || lon === undefined) return;
    const zoom = Math.max(mapa.getZoom(), 14);
    // Oculto: solo se fija el centro; al mostrarse, invalidateSize() conserva ese centro.
    if (reducirMovimiento() || !mapaVisible(mapa)) mapa.setView([lat, lon], zoom, { animate: false });
    else mapa.flyTo([lat, lon], zoom, { duration: 0.6 });
  }, [id, lat, lon, mapa]);
  return null;
}

// ───────── Controles flotantes ─────────

function BotonCapa(props: { activo: boolean; onClick: () => void; texto: string; Icono: ComponentType<LucideProps> }) {
  const { activo, onClick, texto, Icono } = props;
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold ${
        activo ? 'border-tinta bg-tinta text-white' : 'border-borde bg-superficie text-tinta-2 hover:bg-lienzo'
      }`}
    >
      <Icono size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
      {texto}
    </button>
  );
}

function Leyenda() {
  const filas = [
    { color: COLOR_NIVEL.critico, texto: 'Crítico ≥75' },
    { color: COLOR_NIVEL.medio, texto: 'Medio 50–74' },
    { color: COLOR_NIVEL.moderado, texto: 'Moderado <50' },
  ];
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] hidden rounded-lg border border-borde bg-superficie px-3 py-2 text-xs text-tinta-2 sm:block">
      <ul className="space-y-1">
        {filas.map((f) => (
          <li key={f.texto} className="flex items-center gap-2">
            <span className="size-3 rounded-full border-2 bg-white" style={{ borderColor: f.color }} aria-hidden="true" />
            {f.texto}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-full border-[3px] bg-white" style={{ borderColor: COLOR_APROBADO }} aria-hidden="true" />
          Aprobado en el plan
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-infra" aria-hidden="true" />
          Infraestructura crítica
        </li>
      </ul>
    </div>
  );
}

// ───────── Componente principal ─────────

interface Props {
  incidentes: IncidenteDano[];
  infraestructura: InfraestructuraCritica[];
  distrito: FiltroDistrito;
  onDistrito: (d: FiltroDistrito) => void;
  seleccionId: string | null;
  onSeleccionar: (id: string) => void;
  onDeseleccionar: () => void;
  /** Con el simulador activo: ids aprobados en el plan óptimo. `null` = simulador inactivo. */
  aprobadosIds: Set<string> | null;
}

export function MapaOperaciones(p: Props) {
  const [capas, setCapas] = useState({ incidentes: true, infraestructura: true });
  const [mapaActivo, setMapaActivo] = useState(MAPA_BASE_DEFECTO.id);

  const mapaSeleccionado = useMemo(
    () => MAPAS_DISPONIBLES.find((m) => m.id === mapaActivo) ?? MAPA_BASE_DEFECTO,
    [mapaActivo],
  );

  const seleccion = useMemo(
    () => p.incidentes.find((i) => i.id === p.seleccionId) ?? null,
    [p.incidentes, p.seleccionId],
  );

  const idsCercanos = useMemo(
    () => new Set((seleccion?.metadata.infraestructura_cercana_500m ?? []).map((c) => c.id)),
    [seleccion],
  );

  const puntosDistrito = useMemo<[number, number][]>(
    () => [
      ...p.incidentes.map((i) => [i.gpsLat, i.gpsLon] as [number, number]),
      ...p.infraestructura.map((f) => [f.gpsLat, f.gpsLon] as [number, number]),
    ],
    [p.incidentes, p.infraestructura],
  );

  return (
    <div className="relative h-full w-full">
      <MapContainer center={CENTRO} zoom={ZOOM_INICIAL} zoomControl={false} className="h-full w-full">
        <TileLayer
          url={mapaSeleccionado.url}
          attribution={mapaSeleccionado.attribution}
          maxZoom={mapaSeleccionado.maxZoom}
          maxNativeZoom={mapaSeleccionado.maxNativeZoom}
        />
        <ZoomControl position="bottomright" />
        <AjustarTamano />
        <AlHacerClic onClic={p.onDeseleccionar} />
        <AjustarVista distrito={p.distrito} puntos={puntosDistrito} />
        <SeguirSeleccion incidente={seleccion} />

        {capas.infraestructura &&
          p.infraestructura.map((f) => (
            <Marker
              key={f.id}
              position={[f.gpsLat, f.gpsLon]}
              icon={iconoInfra(f.tipo, idsCercanos.has(f.id))}
              title={`${f.nombre} (${ETIQUETA_TIPO_INFRA[f.tipo] ?? f.tipo})`}
              zIndexOffset={-500}
            >
              <Tooltip direction="top" offset={[0, -10]}>
                <div className="text-xs font-semibold">{f.nombre}</div>
                <div className="text-xs text-tinta-2">
                  {ETIQUETA_TIPO_INFRA[f.tipo] ?? f.tipo} · <span className="num">{formatearEntero(f.poblacionDependiente)}</span> hab.
                </div>
              </Tooltip>
            </Marker>
          ))}

        {seleccion && (
          <Circle
            center={[seleccion.gpsLat, seleccion.gpsLon]}
            radius={RADIO_IMPACTO_M}
            interactive={false}
            pathOptions={{
              color: COLOR_NIVEL[nivelCriticidad(seleccion.indiceCriticidad)],
              weight: 1.5,
              dashArray: '6 6',
              fillOpacity: 0.05,
            }}
          />
        )}

        {capas.incidentes &&
          p.incidentes.map((i) => {
            const aprobado = p.aprobadosIds?.has(i.id) ?? false;
            const atenuado = p.aprobadosIds !== null && !aprobado;
            const seleccionado = i.id === p.seleccionId;
            return (
              <Marker
                key={i.id}
                position={[i.gpsLat, i.gpsLon]}
                icon={iconoIncidente(i, aprobado, atenuado, seleccionado)}
                title={`${codigoExpediente(i)} · ${formatearPuntaje(i.indiceCriticidad)}`}
                zIndexOffset={seleccionado ? 2000 : aprobado ? 1000 : Math.round(i.indiceCriticidad)}
                eventHandlers={{ click: () => p.onSeleccionar(i.id) }}
              >
                <Tooltip direction="top" offset={[0, -14]}>
                  <div className="num text-xs font-bold">{codigoExpediente(i)}</div>
                  <div className="text-xs">{i.metadata.titulo ?? ETIQUETA_TIPO_INCIDENTE[i.tipoInfraestructura]}</div>
                </Tooltip>
              </Marker>
            );
          })}
      </MapContainer>

      {/* Filtros flotantes */}
      <div className="absolute left-3 top-3 z-[1000] flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-lg border border-borde bg-superficie p-2">
        <label htmlFor="filtro-distrito" className="sr-only">
          Distrito
        </label>
        <select
          id="filtro-distrito"
          value={p.distrito}
          onChange={(e) => p.onDistrito(e.target.value as FiltroDistrito)}
          className="h-8 rounded-md border border-borde bg-superficie px-2 text-xs font-semibold"
        >
          <option value="Todos">Todos los distritos</option>
          {DISTRITOS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <div role="group" aria-label="Capas del mapa" className="flex flex-wrap gap-1.5">
          <BotonCapa
            activo={capas.incidentes}
            onClick={() => setCapas((c) => ({ ...c, incidentes: !c.incidentes }))}
            texto="Incidentes de Daño"
            Icono={AlertTriangle}
          />
          <BotonCapa
            activo={capas.infraestructura}
            onClick={() => setCapas((c) => ({ ...c, infraestructura: !c.infraestructura }))}
            texto="Infraestructura Crítica"
            Icono={Building2}
          />
        </div>

        {/* Selector de capas de mapas */}
        <div role="group" aria-label="Capas de mapas base" className="flex flex-wrap gap-1.5">
          {MAPAS_DISPONIBLES.map((mapa) => (
            <button
              key={mapa.id}
              type="button"
              aria-pressed={mapaActivo === mapa.id}
              onClick={() => setMapaActivo(mapa.id)}
              className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold ${
                mapaActivo === mapa.id
                  ? 'border-tinta bg-tinta text-white'
                  : 'border-borde bg-superficie text-tinta-2 hover:bg-lienzo'
              }`}
            >
              {mapa.nombre}
            </button>
          ))}
        </div>

        {/* Botón Google Maps */}
        {seleccion && (
          <a
            href={`https://www.google.com/maps/?q=${seleccion.gpsLat},${seleccion.gpsLon}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-8 items-center gap-1.5 rounded-md border border-borde bg-superficie px-2.5 text-xs font-semibold text-tinta-2 hover:bg-lienzo"
            title="Abrir en Google Maps"
          >
            <ExternalLink size={15} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            Google Maps
          </a>
        )}
      </div>

      {p.aprobadosIds && (
        <div
          role="status"
          className="absolute right-3 top-3 z-[1000] flex items-center gap-2 rounded-lg border border-borde bg-superficie px-3 py-2 text-xs font-semibold"
        >
          <span className="size-2.5 rounded-full bg-aprobado" aria-hidden="true" />
          Simulación: <span className="num">{p.aprobadosIds.size}</span> obras aprobadas
        </div>
      )}

      {/* Panel de infraestructura cercana (si hay selección) */}
      {seleccion && (seleccion.metadata.infraestructura_cercana_500m ?? []).length > 0 && (
        <div className="absolute bottom-3 right-3 z-[1000] max-w-xs rounded-lg border border-borde bg-superficie p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-tinta-2">
            Infraestructura dentro de 500 m
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(seleccion.metadata.infraestructura_cercana_500m ?? []).map((infra) => (
              <div
                key={infra.id}
                className="flex items-center gap-1.5 rounded-md border border-tinta-2 bg-lienzo px-2 py-1 text-xs"
              >
                <span className="font-semibold">{infra.nombre}</span>
                <span className="text-tinta-2">
                  {ETIQUETA_TIPO_INFRA[infra.tipo] ?? infra.tipo} · <span className="num">{infra.distanciaMetros} m</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Leyenda />
    </div>
  );
}
