import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { query } from './db.js';
import { attachUser, login, requireCoordinator } from './auth.js';
import { EMERGENCY_NUMBERS, OFFICIAL_LINKS } from './official.js';

const lat = z.number().min(-18.5).max(0.1); // PerÃº
const lng = z.number().min(-81.5).max(-68.5);
const text = (max) => z.string().trim().max(max);

const needCreate = z.object({
  client_id: z.string().uuid().optional(),
  type: z.enum(['rescate', 'agua', 'comida', 'medicinas', 'refugio', 'otro']),
  description: text(500).default(''),
  people: z.number().int().min(1).max(1000).default(1),
  urgency: z.number().int().min(1).max(3).default(2),
  lat,
  lng,
  contact: text(60).default(''),
});

const needPatch = z
  .object({
    status: z.enum(['pendiente', 'asignado', 'atendido', 'descartado']),
    resource_id: z.number().int().nullable(),
    notes: text(500),
    urgency: z.number().int().min(1).max(3),
  })
  .partial();

const resourceBase = z.object({
  kind: z.enum(['refugio', 'acopio', 'vehiculo', 'voluntario', 'suministro']),
  name: text(120).min(1),
  description: text(500).default(''),
  lat: lat.nullable().default(null),
  lng: lng.nullable().default(null),
  capacity: z.number().int().min(0).nullable().default(null),
  available: z.number().int().min(0).nullable().default(null),
  contact: text(60).default(''),
  active: z.boolean().default(true),
});

const alertCreate = z.object({
  title: text(160).min(1),
  body: text(2000).default(''),
  zone: text(120).default(''),
  source: text(160).default(''),
  source_url: z.string().url().startsWith('https://').max(500).or(z.literal('')).default(''),
  kind: z.enum(['aviso', 'rumor_desmentido']).default('aviso'),
});

const parse = (schema, body, res) => {
  const r = schema.safeParse(body);
  if (!r.success) {
    res.status(400).json({ error: 'Datos invÃ¡lidos', details: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
    return null;
  }
  return r.data;
};

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// Los datos pÃºblicos no exponen contacto ni ubicaciÃ³n exacta de quien pide ayuda.
function publicNeed(n) {
  const { contact, notes, client_id, ...rest } = n;
  return { ...rest, lat: Math.round(n.lat * 1000) / 1000, lng: Math.round(n.lng * 1000) / 1000 };
}

function updateSql(table, data, id) {
  const keys = Object.keys(data);
  const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
  return [`UPDATE ${table} SET ${sets}, updated_at = now() WHERE id = $${keys.length + 1} RETURNING *`, [...keys.map((k) => data[k]), id]];
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true }));
  app.use(express.json({ limit: '50kb' }));
  app.use(attachUser);
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 300 }));

  const reportLimit = rateLimit({ windowMs: 60_000, limit: 10, message: { error: 'Demasiados reportes, espere un minuto' } });
  const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 20, message: { error: 'Demasiados intentos' } });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.get('/api/config', (_req, res) => res.json({ emergencyNumbers: EMERGENCY_NUMBERS, officialLinks: OFFICIAL_LINKS }));

  app.post('/api/auth/login', loginLimit, wrap(async (req, res) => {
    const d = parse(z.object({ email: z.string().email(), password: z.string().min(1).max(200) }), req.body, res);
    if (!d) return;
    const out = await login(d.email, d.password);
    if (!out) return res.status(401).json({ error: 'Credenciales incorrectas' });
    res.json(out);
  }));

  // ---- Necesidades ----
  app.get('/api/needs', wrap(async (req, res) => {
    const rows = await query(
      `SELECT * FROM needs WHERE status IN ('pendiente','asignado')
       ORDER BY urgency DESC, created_at ASC LIMIT 500`,
    );
    res.json(req.user ? rows : rows.map(publicNeed));
  }));

  app.get('/api/needs/all', requireCoordinator, wrap(async (_req, res) => {
    res.json(await query('SELECT * FROM needs ORDER BY created_at DESC LIMIT 1000'));
  }));

  app.post('/api/needs', reportLimit, wrap(async (req, res) => {
    const d = parse(needCreate, req.body, res);
    if (!d) return;
    const rows = await query(
      `INSERT INTO needs (client_id, type, description, people, urgency, lat, lng, contact)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (client_id) DO NOTHING RETURNING id`,
      [d.client_id ?? null, d.type, d.description, d.people, d.urgency, d.lat, d.lng, d.contact],
    );
    // Reintento de sincronizaciÃ³n offline: ya existÃ­a, se responde igual.
    res.status(rows.length ? 201 : 200).json({ id: rows[0]?.id ?? null, duplicate: rows.length === 0 });
  }));

  app.patch('/api/needs/:id', requireCoordinator, wrap(async (req, res) => {
    const d = parse(needPatch, req.body, res);
    if (!d || Object.keys(d).length === 0) return d && res.status(400).json({ error: 'Nada que actualizar' });
    const [sql, params] = updateSql('needs', d, Number(req.params.id));
    const rows = await query(sql, params);
    rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'No encontrado' });
  }));

  // ---- Recursos ----
  app.get('/api/resources', wrap(async (req, res) => {
    const rows = await query('SELECT * FROM resources WHERE active ORDER BY kind, name');
    // Voluntarios y vehÃ­culos: el contacto solo lo ve el personal coordinador.
    res.json(req.user ? rows : rows.map((r) => (['voluntario', 'vehiculo'].includes(r.kind) ? { ...r, contact: '' } : r)));
  }));

  app.post('/api/resources', requireCoordinator, wrap(async (req, res) => {
    const d = parse(resourceBase, req.body, res);
    if (!d) return;
    const rows = await query(
      `INSERT INTO resources (kind,name,description,lat,lng,capacity,available,contact,active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [d.kind, d.name, d.description, d.lat, d.lng, d.capacity, d.available, d.contact, d.active],
    );
    res.status(201).json(rows[0]);
  }));

  app.patch('/api/resources/:id', requireCoordinator, wrap(async (req, res) => {
    const d = parse(resourceBase.partial().strict(), req.body, res);
    if (!d || Object.keys(d).length === 0) return d && res.status(400).json({ error: 'Nada que actualizar' });
    const [sql, params] = updateSql('resources', d, Number(req.params.id));
    const rows = await query(sql, params);
    rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'No encontrado' });
  }));

  // ---- Avisos de la comunidad (publicados por coordinadores) ----
  app.get('/api/alerts', wrap(async (_req, res) => {
    res.json(await query('SELECT id,title,body,zone,source,source_url,kind,created_at FROM alerts ORDER BY created_at DESC LIMIT 100'));
  }));

  app.post('/api/alerts', requireCoordinator, wrap(async (req, res) => {
    const d = parse(alertCreate, req.body, res);
    if (!d) return;
    const rows = await query(
      `INSERT INTO alerts (title,body,zone,source,source_url,kind,author_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [d.title, d.body, d.zone, d.source, d.source_url, d.kind, req.user.sub],
    );
    res.status(201).json(rows[0]);
  }));

  app.delete('/api/alerts/:id', requireCoordinator, wrap(async (req, res) => {
    await query('DELETE FROM alerts WHERE id = $1', [Number(req.params.id)]);
    res.status(204).end();
  }));

  // ---- InformaciÃ³n oficial (feeds) ----
  app.get('/api/official', wrap(async (_req, res) => {
    res.json(await query('SELECT source,title,link,summary,published_at FROM official_items ORDER BY COALESCE(published_at, fetched_at) DESC LIMIT 50'));
  }));

  // Producción: sirve la PWA compilada (carpeta web/dist) desde el mismo servidor.
  if (process.env.STATIC_DIR) {
    app.use(express.static(process.env.STATIC_DIR));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile('index.html', { root: process.env.STATIC_DIR }));
  }

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Error interno' });
  });

  return app;
}
