export type NeedType = 'rescate' | 'agua' | 'comida' | 'medicinas' | 'refugio' | 'otro';
export type NeedStatus = 'pendiente' | 'asignado' | 'atendido' | 'descartado';
export type ResourceKind = 'refugio' | 'acopio' | 'vehiculo' | 'voluntario' | 'suministro';

export interface Need {
  id: number;
  type: NeedType;
  description: string;
  people: number;
  urgency: 1 | 2 | 3;
  lat: number;
  lng: number;
  contact?: string;
  notes?: string;
  status: NeedStatus;
  resource_id: number | null;
  created_at: string;
}
export interface Resource {
  id: number;
  kind: ResourceKind;
  name: string;
  description: string;
  lat: number | null;
  lng: number | null;
  capacity: number | null;
  available: number | null;
  contact: string;
}
export interface Alert {
  id: number;
  title: string;
  body: string;
  zone: string;
  source: string;
  source_url: string;
  kind: 'aviso' | 'rumor_desmentido';
  created_at: string;
}
export interface OfficialItem {
  source: string;
  title: string;
  link: string;
  summary: string;
  published_at: string | null;
}
export interface AppConfig {
  emergencyNumbers: { name: string; number: string }[];
  officialLinks: { name: string; url: string }[];
}
export interface NeedDraft {
  client_id: string;
  type: NeedType;
  description: string;
  people: number;
  urgency: 1 | 2 | 3;
  lat: number;
  lng: number;
  contact: string;
}

const TOKEN_KEY = 'token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (res.status === 401 && token) setToken(null); // sesión vencida
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, data.error ?? 'Error de red');
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
