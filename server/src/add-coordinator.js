import { initDb } from './db.js';
import { upsertUser } from './auth.js';

const [email, password, ...nameParts] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Uso: npm run add-coordinator -- correo@ejemplo.pe "clave-de-8+-caracteres" "Nombre opcional"');
  process.exit(1);
}

// Importante: detenga la API antes de ejecutar esto si usa la base embebida (solo admite un proceso).
await initDb();
await upsertUser(email, password, nameParts.join(' '));
console.log(`Coordinador creado/actualizado: ${email}`);
process.exit(0);
