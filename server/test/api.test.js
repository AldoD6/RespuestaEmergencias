import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'test-secret';
process.env.PGLITE_DIR = 'memory';

const { initDb } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const { upsertUser } = await import('../src/auth.js');

let server, base, token;
const api = async (path, { method = 'GET', body, auth } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
};

before(async () => {
  await initDb();
  await upsertUser('coord@test.pe', 'clave-segura', 'Coord');
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}`;
  token = (await api('/api/auth/login', { method: 'POST', body: { email: 'coord@test.pe', password: 'clave-segura' } })).json.token;
});
after(() => server.close());

const need = { type: 'agua', people: 4, urgency: 3, lat: -12.0464, lng: -77.0428, contact: '999111222', description: 'Sin agua' };

test('login incorrecto devuelve 401', async () => {
  const r = await api('/api/auth/login', { method: 'POST', body: { email: 'coord@test.pe', password: 'mala' } });
  assert.equal(r.status, 401);
});

test('reporte público: se crea, es idempotente y oculta datos sensibles', async () => {
  const client_id = crypto.randomUUID();
  const a = await api('/api/needs', { method: 'POST', body: { ...need, client_id } });
  const b = await api('/api/needs', { method: 'POST', body: { ...need, client_id } });
  assert.equal(a.status, 201);
  assert.equal(b.json.duplicate, true);

  const pub = (await api('/api/needs')).json;
  assert.equal(pub.length, 1);
  assert.equal(pub[0].contact, undefined);
  assert.equal(pub[0].lat, -12.046);

  const priv = (await api('/api/needs', { auth: token })).json;
  assert.equal(priv[0].contact, '999111222');
});

test('rechaza ubicaciones fuera de Perú', async () => {
  const r = await api('/api/needs', { method: 'POST', body: { ...need, lat: 40, lng: -3 } });
  assert.equal(r.status, 400);
});

test('solo coordinadores gestionan recursos y asignan necesidades', async () => {
  const body = { kind: 'refugio', name: 'Colegio San Juan', lat: -12.05, lng: -77.04, capacity: 100, available: 80 };
  assert.equal((await api('/api/resources', { method: 'POST', body })).status, 401);
  const res = await api('/api/resources', { method: 'POST', body, auth: token });
  assert.equal(res.status, 201);

  const id = (await api('/api/needs', { auth: token })).json[0].id;
  const upd = await api(`/api/needs/${id}`, { method: 'PATCH', body: { status: 'asignado', resource_id: res.json.id }, auth: token });
  assert.equal(upd.json.status, 'asignado');
  assert.equal((await api(`/api/needs/${id}`, { method: 'PATCH', body: { status: 'atendido' } })).status, 401);
});

test('avisos: solo coordinadores publican, todos leen', async () => {
  const body = { title: 'Evacuar zona baja', zone: 'Chosica', source: 'INDECI', source_url: 'https://www.gob.pe/indeci' };
  assert.equal((await api('/api/alerts', { method: 'POST', body })).status, 401);
  assert.equal((await api('/api/alerts', { method: 'POST', body, auth: token })).status, 201);
  assert.equal((await api('/api/alerts')).json.length, 1);
  const bad = await api('/api/alerts', { method: 'POST', body: { ...body, source_url: 'http://x.com' }, auth: token });
  assert.equal(bad.status, 400);
});
