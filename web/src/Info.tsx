import type { Data } from './App';

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export function Info({ data }: { data: Data }) {
  return (
    <div className="panel">
      <h2>Fuentes oficiales</h2>
      <ul>
        {data.config?.officialLinks.map((l) => (
          <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.name}</a></li>
        ))}
      </ul>

      <h2>Publicaciones oficiales recientes</h2>
      {data.official.length === 0 && <p className="muted">Sin publicaciones automáticas. Consulte los enlaces de arriba.</p>}
      {data.official.map((o) => (
        <article key={o.link}>
          <small>{o.source} · {fmt(o.published_at)}</small>
          <h3><a href={o.link} target="_blank" rel="noopener noreferrer">{o.title}</a></h3>
          {o.summary && <p>{o.summary}</p>}
        </article>
      ))}

      <h2>Avisos de la comunidad</h2>
      <p className="muted">Publicados por coordinadores verificados, con su fuente.</p>
      {data.alerts.length === 0 && <p className="muted">No hay avisos.</p>}
      {data.alerts.map((a) => (
        <article key={a.id} className={a.kind === 'rumor_desmentido' ? 'rumor' : ''}>
          <small>
            {a.kind === 'rumor_desmentido' ? 'RUMOR DESMENTIDO' : 'AVISO'} · {fmt(a.created_at)}
            {a.zone && ` · ${a.zone}`}
          </small>
          <h3>{a.title}</h3>
          {a.body && <p>{a.body}</p>}
          {a.source && (
            <small>
              Fuente: {a.source_url ? <a href={a.source_url} target="_blank" rel="noopener noreferrer">{a.source}</a> : a.source}
            </small>
          )}
        </article>
      ))}
    </div>
  );
}
