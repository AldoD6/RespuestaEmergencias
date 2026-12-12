// Mini-mapa para marcar la ubicación exacta del daño (Portal del Reportante).
// Un clic en el mapa o arrastrar el marcador fija las coordenadas; si las coordenadas cambian
// desde fuera (botón GPS) el mapa se recentra en ellas.

import { useEffect, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { divIcon, type Marker as MarcadorLeaflet } from 'leaflet';
import { MapContainer, Marker, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import { MapPin } from 'lucide-react';
import { GROSOR_TRAZO } from '../lib/iconos';
import { MAPA_BASE_DEFECTO } from '../lib/mapaBase';

/** Corredor Lambayeque – Jayanca (mismo encuadre inicial que el Centro de Operaciones). */
const CENTRO_CORREDOR: [number, number] = [-6.56, -79.87];
const ZOOM_CORREDOR = 11;
const ZOOM_PUNTO = 16;
const ZOOM_DISTRITO = 14;

const iconoUbicacion = divIcon({
  className: '',
  html: `<div class="mk-ubicacion">${renderToStaticMarkup(
    <MapPin size={18} strokeWidth={GROSOR_TRAZO} color="#DC2626" aria-hidden="true" />,
  )}</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

const clave = (lat: number, lon: number) => `${lat.toFixed(7)},${lon.toFixed(7)}`;

/**
 * Leaflet no detecta por sí solo que su contenedor cambió de tamaño o que apareció tras estar
 * oculto (cambio de pestaña, diseño que aún no termina de acomodarse): sin esto queda gris.
 */
function AjustarTamano({ claveVisibilidad }: { claveVisibilidad?: string }) {
  const mapa = useMap();
  useEffect(() => {
    const ajustar = () => mapa.invalidateSize();
    ajustar();
    const cuadro = window.requestAnimationFrame(ajustar);
    const tardio = window.setTimeout(ajustar, 300);
    const observador = new ResizeObserver(ajustar);
    observador.observe(mapa.getContainer());
    return () => {
      window.cancelAnimationFrame(cuadro);
      window.clearTimeout(tardio);
      observador.disconnect();
    };
  }, [mapa, claveVisibilidad]);
  return null;
}

/** Recentra el mapa cuando las coordenadas cambian desde fuera (no cuando las movió el propio mapa). */
function SeguirCoordenadas(p: { lat: number | null; lon: number | null; propias: { current: string | null } }) {
  const mapa = useMap();
  const { lat, lon, propias } = p;
  useEffect(() => {
    if (lat === null || lon === null) return;
    if (clave(lat, lon) === propias.current) return;
    mapa.setView([lat, lon], Math.max(mapa.getZoom(), ZOOM_PUNTO), { animate: false });
  }, [lat, lon, mapa, propias]);
  return null;
}

/** Sin marcador todavía: el mapa sigue al centro sugerido (p. ej. el distrito elegido). */
function SeguirCentro(p: { centro: [number, number] | null; activo: boolean }) {
  const mapa = useMap();
  const [clat, clon] = p.centro ?? [0, 0];
  const { activo, centro } = p;
  useEffect(() => {
    if (!activo || !centro) return;
    mapa.setView([clat, clon], ZOOM_DISTRITO, { animate: false });
  }, [clat, clon, activo, centro, mapa]);
  return null;
}

function AlHacerClic({ onClic }: { onClic: (lat: number, lon: number) => void }) {
  useMapEvents({ click: (e) => onClic(e.latlng.lat, e.latlng.lng) });
  return null;
}

interface Props {
  lat: number | null;
  lon: number | null;
  onCambiar: (lat: number, lon: number) => void;
  /** Cambia cuando la vista que contiene el mapa vuelve a mostrarse; fuerza `invalidateSize()`. */
  claveVisibilidad?: string;
  /** Mientras no haya coordenadas, el mapa se centra aquí. */
  centroSugerido?: [number, number] | null;
  deshabilitado?: boolean;
}

export function MiniMapaUbicacion({ lat, lon, onCambiar, claveVisibilidad, centroSugerido = null, deshabilitado = false }: Props) {
  const hayPunto = lat !== null && lon !== null;
  // Coordenadas que el propio mapa acaba de fijar: no hace falta recentrar en ellas.
  const propias = useRef<string | null>(null);

  const fijar = (nuevaLat: number, nuevaLon: number) => {
    if (deshabilitado) return;
    propias.current = clave(nuevaLat, nuevaLon);
    onCambiar(nuevaLat, nuevaLon);
  };

  // Solo el encuadre inicial; después el mapa se mueve con los ayudantes de arriba.
  const [encuadreInicial] = useState(() => ({
    centro: (hayPunto ? [lat, lon] : (centroSugerido ?? CENTRO_CORREDOR)) as [number, number],
    zoom: hayPunto ? ZOOM_PUNTO : centroSugerido ? ZOOM_DISTRITO : ZOOM_CORREDOR,
  }));

  return (
    <div className="relative h-64 w-full rounded-lg border border-slate-200 overflow-hidden z-0">
      <MapContainer
        center={encuadreInicial.centro}
        zoom={encuadreInicial.zoom}
        zoomControl={false}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          url={MAPA_BASE_DEFECTO.url}
          attribution={MAPA_BASE_DEFECTO.attribution}
          maxZoom={MAPA_BASE_DEFECTO.maxZoom}
          maxNativeZoom={MAPA_BASE_DEFECTO.maxNativeZoom}
        />
        <ZoomControl position="bottomright" />
        <AjustarTamano claveVisibilidad={claveVisibilidad} />
        <AlHacerClic onClic={fijar} />
        <SeguirCoordenadas lat={lat} lon={lon} propias={propias} />
        <SeguirCentro centro={centroSugerido} activo={!hayPunto} />
        {hayPunto && (
          <Marker
            position={[lat, lon]}
            icon={iconoUbicacion}
            draggable={!deshabilitado}
            title="Ubicación del daño. Arrastra para ajustarla."
            eventHandlers={{
              dragend: (e) => {
                const punto = (e.target as MarcadorLeaflet).getLatLng();
                fijar(punto.lat, punto.lng);
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
