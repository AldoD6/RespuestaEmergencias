import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken, type Alert, type AppConfig, type Need, type OfficialItem, type Resource } from './api';
import { flushOutbox, pendingCount } from './outbox';
import { MapView } from './MapView';
import { ReportForm } from './ReportForm';
import { Info } from './Info';
import { Coordination } from './Coordination';
import { Login } from './Login';

type Tab = 'mapa' | 'ayuda' | 'avisos' | 'coord';

export interface Data {
  needs: Need[];
  resources: Resource[];
  alerts: Alert[];
  official: OfficialItem[];
  config: AppConfig | null;
}

const empty: Data = { needs: [], resources: [], alerts: [], official: [], config: null };

export function App() {
  const [tab, setTab] = useState<Tab>('mapa');
  const [data, setData] = useState<Data>(empty);
  const [authed, setAuthed] = useState(!!getToken());
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);

  const refresh = useCallback(async () => {
    const [needs, resources, alerts, official, config] = await Promise.allSettled([
      api<Need[]>('/needs'),
      api<Resource[]>('/resources'),
      api<Alert[]>('/alerts'),
      api<OfficialItem[]>('/official'),
      api<AppConfig>('/config'),
    ]);
    // Si una petición falla (sin red) se conserva lo último que se tenía.
    setData((d) => ({
      needs: needs.status === 'fulfilled' ? needs.value : d.needs,
      resources: resources.status === 'fulfilled' ? resources.value : d.resources,
      alerts: alerts.status === 'fulfilled' ? alerts.value : d.alerts,
      official: official.status === 'fulfilled' ? official.value : d.official,
      config: config.status === 'fulfilled' ? config.value : d.config,
    }));
    setAuthed(!!getToken());
  }, []);

  const sync = useCallback(async () => {
    if (await flushOutbox()) await refresh();
    setPending(await pendingCount());
  }, [refresh]);

  useEffect(() => {
    refresh();
    sync();
    const timer = setInterval(() => {
      refresh();
      sync();
    }, 30_000);
    const on = () => {
      setOnline(true);
      sync();
    };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [refresh, sync]);

  const logout = () => {
    setToken(null);
    setAuthed(false);
    setTab('mapa');
    refresh();
  };

  return (
    <div className="app">
      <header>
        <h1>Respuesta ante Emergencias</h1>
        {data.config && (
          <div className="numbers">
            {data.config.emergencyNumbers.map((n) => (
              <a key={n.number} href={`tel:${n.number}`}>
                {n.name}: <b>{n.number}</b>
              </a>
            ))}
          </div>
        )}
        {!online && <div className="banner">Sin conexión. Los reportes se guardan y se envían al volver la red.</div>}
        {pending > 0 && <div className="banner">{pending} reporte(s) pendiente(s) de envío.</div>}
      </header>

      <main>
        {tab === 'mapa' && <MapView data={data} authed={authed} />}
        {tab === 'ayuda' && <ReportForm onDone={() => { sync(); refresh(); }} />}
        {tab === 'avisos' && <Info data={data} />}
        {tab === 'coord' &&
          (authed ? <Coordination data={data} refresh={refresh} onLogout={logout} /> : <Login onDone={() => { setAuthed(true); refresh(); }} />)}
      </main>

      <nav>
        <button className={tab === 'mapa' ? 'on' : ''} onClick={() => setTab('mapa')}>Mapa</button>
        <button className={tab === 'ayuda' ? 'on sos' : 'sos'} onClick={() => setTab('ayuda')}>Pedir ayuda</button>
        <button className={tab === 'avisos' ? 'on' : ''} onClick={() => setTab('avisos')}>Avisos</button>
        <button className={tab === 'coord' ? 'on' : ''} onClick={() => setTab('coord')}>Coordinación</button>
      </nav>
    </div>
  );
}
