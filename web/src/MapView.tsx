import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import type { Data } from './App';

export const URGENCY = { 1: 'Baja', 2: 'Media', 3: 'Alta' } as const;
const URGENCY_COLOR = { 1: '#ca8a04', 2: '#ea580c', 3: '#b91c1c' } as const;
const KIND_COLOR: Record<string, string> = {
  refugio: '#15803d',
  acopio: '#1d4ed8',
  vehiculo: '#6b21a8',
  voluntario: '#0e7490',
  suministro: '#4b5563',
};

export function MapView({ data, authed }: { data: Data; authed: boolean }) {
  return (
    <>
      <MapContainer center={[-12.05, -75.5]} zoom={6} className="map">
        <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {data.needs.map((n) => (
          <CircleMarker key={`n${n.id}`} center={[n.lat, n.lng]} radius={9} pathOptions={{ color: URGENCY_COLOR[n.urgency], fillOpacity: n.status === 'asignado' ? 0.25 : 0.8 }}>
            <Popup>
              <b>{n.type}</b> · {n.people} persona(s)
              <br />
              Urgencia: {URGENCY[n.urgency]} · {n.status}
              {n.description && <p>{n.description}</p>}
              {authed && n.contact && <p>Contacto: {n.contact}</p>}
            </Popup>
          </CircleMarker>
        ))}
        {data.resources
          .filter((r) => r.lat != null && r.lng != null)
          .map((r) => (
            <CircleMarker key={`r${r.id}`} center={[r.lat!, r.lng!]} radius={7} pathOptions={{ color: KIND_COLOR[r.kind], fillOpacity: 1 }}>
              <Popup>
                <b>{r.name}</b> ({r.kind})
                {r.capacity != null && <div>Cupos libres: {r.available ?? '?'} de {r.capacity}</div>}
                {r.description && <p>{r.description}</p>}
                {r.contact && <p>Contacto: {r.contact}</p>}
              </Popup>
            </CircleMarker>
          ))}
      </MapContainer>
      <div className="legend">
        <span style={{ color: URGENCY_COLOR[3] }}>● Necesidad urgente</span>
        <span style={{ color: URGENCY_COLOR[1] }}>● Necesidad baja</span>
        <span style={{ color: KIND_COLOR.refugio }}>● Refugio</span>
        <span style={{ color: KIND_COLOR.acopio }}>● Acopio</span>
      </div>
    </>
  );
}
