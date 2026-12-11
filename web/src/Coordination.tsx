import { useState } from 'react';
import { api, type NeedStatus, type ResourceKind } from './api';
import type { Data } from './App';
import { URGENCY } from './MapView';

interface Props {
  data: Data;
  refresh: () => Promise<void>;
  onLogout: () => void;
}

const KINDS: ResourceKind[] = ['refugio', 'acopio', 'vehiculo', 'voluntario', 'suministro'];

export function Coordination({ data, refresh, onLogout }: Props) {
  const [err, setErr] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    try {
      setErr('');
      await fn();
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error');
    }
  };

  const patchNeed = (id: number, body: object) => run(() => api(`/needs/${id}`, { method: 'PATCH', body }));

  const addResource = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const num = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
    const form = e.currentTarget;
    run(async () => {
      await api('/resources', {
        method: 'POST',
        body: {
          kind: f.get('kind'),
          name: f.get('name'),
          description: f.get('description') ?? '',
          contact: f.get('contact') ?? '',
          lat: num('lat'),
          lng: num('lng'),
          capacity: num('capacity'),
          available: num('available'),
        },
      });
      form.reset();
    });
  };

  const addAlert = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const form = e.currentTarget;
    run(async () => {
      await api('/alerts', { method: 'POST', body: Object.fromEntries(f) });
      form.reset();
    });
  };

  const open = data.needs.filter((n) => n.status === 'pendiente' || n.status === 'asignado');

  return (
    <div className="panel">
      <button onClick={onLogout}>Cerrar sesión</button>
      {err && <p role="alert">{err}</p>}

      <h2>Necesidades abiertas ({open.length})</h2>
      {open.map((n) => (
        <article key={n.id} className={`urg${n.urgency}`}>
          <b>{n.type}</b> · {n.people} persona(s) · urgencia {URGENCY[n.urgency]} · <i>{n.status}</i>
          {n.description && <p>{n.description}</p>}
          {n.contact && <p>Contacto: <a href={`tel:${n.contact}`}>{n.contact}</a></p>}
          <small>
            <a href={`https://www.openstreetmap.org/?mlat=${n.lat}&mlon=${n.lng}#map=17/${n.lat}/${n.lng}`} target="_blank" rel="noopener noreferrer">Ver ubicación exacta</a>
          </small>
          <div className="row">
            <select value={n.resource_id ?? ''} onChange={(e) => patchNeed(n.id, e.target.value ? { resource_id: Number(e.target.value), status: 'asignado' as NeedStatus } : { resource_id: null, status: 'pendiente' as NeedStatus })}>
              <option value="">Sin recurso asignado</option>
              {data.resources.map((r) => <option key={r.id} value={r.id}>{r.kind}: {r.name}</option>)}
            </select>
            <button onClick={() => patchNeed(n.id, { status: 'atendido' })}>Atendido</button>
            <button onClick={() => patchNeed(n.id, { status: 'descartado' })}>Descartar</button>
          </div>
        </article>
      ))}

      <h2>Recursos ({data.resources.length})</h2>
      {data.resources.map((r) => (
        <article key={r.id}>
          <b>{r.name}</b> ({r.kind}) {r.capacity != null && <>· cupos {r.available ?? '?'}/{r.capacity}</>}
          {r.contact && <> · {r.contact}</>}
          <div className="row">
            {r.capacity != null && (
              <button onClick={() => run(() => api(`/resources/${r.id}`, { method: 'PATCH', body: { available: Math.max(0, (r.available ?? 0) - 1) } }))}>-1 cupo</button>
            )}
            <button onClick={() => run(() => api(`/resources/${r.id}`, { method: 'PATCH', body: { active: false } }))}>Desactivar</button>
          </div>
        </article>
      ))}

      <form onSubmit={addResource}>
        <h3>Agregar recurso</h3>
        <select name="kind">{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        <input name="name" placeholder="Nombre" required maxLength={120} />
        <input name="description" placeholder="Descripción" maxLength={500} />
        <input name="contact" placeholder="Contacto" maxLength={60} />
        <div className="row">
          <input name="lat" type="number" step="any" placeholder="Latitud" />
          <input name="lng" type="number" step="any" placeholder="Longitud" />
        </div>
        <div className="row">
          <input name="capacity" type="number" min={0} placeholder="Capacidad" />
          <input name="available" type="number" min={0} placeholder="Disponible" />
        </div>
        <button className="primary">Agregar</button>
      </form>

      <h2>Publicar aviso</h2>
      <p className="muted">Cite siempre la fuente. Use "rumor desmentido" solo con respaldo oficial.</p>
      <form onSubmit={addAlert}>
        <select name="kind">
          <option value="aviso">Aviso</option>
          <option value="rumor_desmentido">Rumor desmentido</option>
        </select>
        <input name="title" placeholder="Título" required maxLength={160} />
        <textarea name="body" placeholder="Detalle" maxLength={2000} />
        <input name="zone" placeholder="Zona (distrito, sector)" maxLength={120} />
        <input name="source" placeholder="Fuente (ej. INDECI, SENAMHI)" maxLength={160} />
        <input name="source_url" type="url" placeholder="https:// enlace a la fuente" />
        <button className="primary">Publicar</button>
      </form>
      {data.alerts.map((a) => (
        <article key={a.id}>
          {a.title} <button onClick={() => run(() => api(`/alerts/${a.id}`, { method: 'DELETE' }))}>Eliminar</button>
        </article>
      ))}
    </div>
  );
}
