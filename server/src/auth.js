import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from './db.js';

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET no está definido');
  return s;
}

export async function login(email, password) {
  const [user] = await query('SELECT id, email, name, password_hash FROM users WHERE email = $1', [
    email.toLowerCase(),
  ]);
  // Compara siempre para no revelar si el correo existe.
  const hash = user?.password_hash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali';
  const ok = await bcrypt.compare(password, hash);
  if (!user || !ok) return null;
  const token = jwt.sign({ sub: user.id, email: user.email }, secret(), { expiresIn: '12h' });
  return { token, user: { id: user.id, email: user.email, name: user.name } };
}

export function readUser(req) {
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), secret());
  } catch {
    return null;
  }
}

export function attachUser(req, _res, next) {
  req.user = readUser(req);
  next();
}

export function requireCoordinator(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'No autorizado' });
  next();
}

export async function upsertUser(email, password, name = '') {
  const hash = await bcrypt.hash(password, 10);
  await query(
    `INSERT INTO users (email, password_hash, name) VALUES ($1,$2,$3)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, name = EXCLUDED.name`,
    [email.toLowerCase(), hash, name],
  );
}
