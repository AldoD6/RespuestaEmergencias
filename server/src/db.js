import { mkdirSync } from 'node:fs';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS resources (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('refugio','acopio','vehiculo','voluntario','suministro')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  capacity INTEGER,
  available INTEGER,
  contact TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS needs (
  id SERIAL PRIMARY KEY,
  client_id TEXT UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('rescate','agua','comida','medicinas','refugio','otro')),
  description TEXT NOT NULL DEFAULT '',
  people INTEGER NOT NULL DEFAULT 1,
  urgency INTEGER NOT NULL DEFAULT 2 CHECK (urgency BETWEEN 1 AND 3),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','asignado','atendido','descartado')),
  resource_id INTEGER REFERENCES resources(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS needs_status_idx ON needs (status, urgency DESC, created_at);

CREATE TABLE IF NOT EXISTS alerts (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  zone TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'aviso' CHECK (kind IN ('aviso','rumor_desmentido')),
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS official_items (
  id SERIAL PRIMARY KEY,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  link TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  published_at TIMESTAMPTZ,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source, link)
);
`;

let impl;

export async function initDb() {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    impl = (text, params) => pool.query(text, params).then((r) => r.rows);
    await pool.query(SCHEMA);
  } else {
    // Modo desarrollo: PostgreSQL embebido, sin instalar nada.
    const dir = process.env.PGLITE_DIR ?? './data/pglite';
    if (dir !== 'memory') mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir === 'memory' ? undefined : dir);
    impl = (text, params) => db.query(text, params).then((r) => r.rows);
    await db.exec(SCHEMA);
  }
}

export const query = (text, params = []) => impl(text, params);
