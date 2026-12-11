import { createApp } from './app.js';
import { initDb } from './db.js';
import { upsertUser } from './auth.js';
import { startOfficialRefresh } from './official.js';

if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET. Ejemplo: $env:JWT_SECRET="una-clave-larga-y-aleatoria"');
  process.exit(1);
}

await initDb();

// Crea o actualiza el primer coordinador desde variables de entorno.
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  await upsertUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, 'Coordinador');
  console.log(`Coordinador listo: ${process.env.ADMIN_EMAIL}`);
}

startOfficialRefresh();

const port = Number(process.env.PORT ?? 3000);
createApp().listen(port, () => console.log(`API en http://localhost:${port}`));
