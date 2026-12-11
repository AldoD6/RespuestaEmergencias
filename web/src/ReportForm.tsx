import { useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import type { NeedDraft, NeedType } from './api';
import { submitNeed } from './outbox';

const TYPES: { value: NeedType; label: string }[] = [
  { value: 'rescate', label: 'Rescate / evacuación' },
  { value: 'agua', label: 'Agua potable' },
  { value: 'comida', label: 'Alimentos' },
  { value: 'medicinas', label: 'Medicinas / atención médica' },
  { value: 'refugio', label: 'Refugio' },
  { value: 'otro', label: 'Otro' },
];

type Pos = { lat: number; lng: number };

function Picker({ onPick }: { onPick: (p: Pos) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export function ReportForm({ onDone }: { onDone: () => void }) {
  const [type, setType] = useState<NeedType>('agua');
  const [urgency, setUrgency] = useState<1 | 2 | 3>(2);
  const [people, setPeople] = useState(1);
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [pos, setPos] = useState<Pos | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const locate = () => {
    setMsg('Obteniendo ubicación…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setMsg('');
      },
      () => setMsg('No se pudo obtener la ubicación. Toque el mapa para marcarla.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pos) return setMsg('Indique su ubicación.');
    setBusy(true);
    const draft: NeedDraft = { client_id: crypto.randomUUID(), type, urgency, people, description, contact, ...pos };
    try {
      const r = await submitNeed(draft);
      setMsg(r === 'sent' ? 'Reporte enviado. Gracias.' : 'Sin conexión: el reporte se enviará automáticamente al volver la red.');
      setDescription('');
      onDone();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo enviar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={send}>
      <p className="warn">Si hay peligro de vida, llame primero al <a href="tel:115">115</a> (INDECI), <a href="tel:116">116</a> (Bomberos) o <a href="tel:106">106</a> (SAMU).</p>

      <label>
        ¿Qué necesita?
        <select value={type} onChange={(e) => setType(e.target.value as NeedType)}>
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>
      <label>
        Urgencia
        <select value={urgency} onChange={(e) => setUrgency(Number(e.target.value) as 1 | 2 | 3)}>
          <option value={3}>Alta (riesgo para la vida)</option>
          <option value={2}>Media</option>
          <option value={1}>Baja</option>
        </select>
      </label>
      <label>
        Personas afectadas
        <input type="number" min={1} max={1000} value={people} onChange={(e) => setPeople(Math.max(1, Number(e.target.value) || 1))} />
      </label>
      <label>
        Detalle (opcional)
        <textarea maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label>
        Teléfono de contacto (solo lo ve el equipo coordinador)
        <input type="tel" maxLength={60} value={contact} onChange={(e) => setContact(e.target.value)} />
      </label>

      <button type="button" onClick={locate}>Usar mi ubicación</button>
      <MapContainer center={pos ? [pos.lat, pos.lng] : [-12.05, -75.5]} zoom={pos ? 15 : 5} className="map small" key={pos ? `${pos.lat}${pos.lng}` : 'none'}>
        <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Picker onPick={setPos} />
        {pos && <CircleMarker center={[pos.lat, pos.lng]} radius={10} pathOptions={{ color: '#b91c1c' }} />}
      </MapContainer>
      <small>Toque el mapa para ajustar el punto. En el mapa público la ubicación se muestra aproximada.</small>

      <button className="primary" disabled={busy}>Enviar reporte</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  );
}
