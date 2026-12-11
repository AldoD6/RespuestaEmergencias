# Respuesta ante Emergencias (Perú)

App web (PWA) para coordinar ayuda durante inundaciones y otras emergencias. Operada por una comunidad.

- **Ciudadanos:** mapa público, reporte de necesidades (funciona sin conexión), avisos y fuentes oficiales.
- **Coordinadores (con login):** ven contacto y ubicación exacta, asignan recursos, cierran casos, publican avisos.
- **Información oficial:** enlaces y teléfonos de INDECI, SENAMHI, COEN, ANA, más lectura automática de feeds RSS/Atom configurables.

## Desarrollo

Requiere Node 20+. No necesita PostgreSQL: sin `DATABASE_URL` usa una base PostgreSQL embebida en `server/data/`.

```powershell
# Terminal 1: API
cd server
npm install
$env:JWT_SECRET="cambie-esto-por-una-clave-larga"
$env:ADMIN_EMAIL="coordinador@ejemplo.pe"
$env:ADMIN_PASSWORD="una-clave-segura"
npm run dev

# Terminal 2: web (http://localhost:5173)
cd web
npm install
npm run dev
```

Pruebas de la API: `cd server; npm test`.

## Producción

```powershell
cd web; npm run build
cd ../server
$env:DATABASE_URL="postgres://usuario:clave@host:5432/emergencias"
$env:JWT_SECRET="..."
$env:STATIC_DIR="../web/dist"
npm start
```

Sirva la app detrás de HTTPS (la geolocalización y el modo offline lo exigen).

## Feeds oficiales

Defina `OFFICIAL_FEEDS` con una lista JSON de feeds RSS/Atom `https://` que usted haya verificado:

```powershell
$env:OFFICIAL_FEEDS='[{"name":"Fuente","url":"https://ejemplo.gob.pe/feed.rss"}]'
```

Se leen cada 15 minutos y cada publicación muestra su fuente. No se incluyen URLs por defecto porque no pude confirmar que INDECI o SENAMHI publiquen un feed estable.

## Privacidad

- El mapa público redondea las coordenadas a ~100 m y oculta el teléfono. Solo coordinadores ven ambos.
- El contacto de voluntarios y vehículos solo lo ven coordinadores.
- Los coordinadores se crean con `ADMIN_EMAIL`/`ADMIN_PASSWORD` (aún no hay pantalla para agregar más).

## Pendiente

Notificaciones push y SMS, panel para crear coordinadores, mapa de zonas inundadas (polígonos), moderación de reportes falsos, alertas desde datos de ríos (ANA).
