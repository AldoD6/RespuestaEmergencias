import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  // Backend en el puerto 3001 (server/.env define PORT=3001). Se puede cambiar con VITE_API_URL.
  const apiUrl = loadEnv(mode, '.', '').VITE_API_URL || 'http://localhost:3001';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'DagCol',
          short_name: 'DagCol',
          description: 'Triaje y recuperación de infraestructura post-desastre. Corredor Lambayeque – Jayanca.',
          lang: 'es',
          theme_color: '#FFFFFF',
          background_color: '#F4F5F7',
          display: 'standalone',
          icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
        },
        workbox: {
          runtimeCaching: [
            {
              // Datos de la API (solo GET): red primero, copia local si no hay conexión.
              // Quedan fuera auth y /api/ciudadano (cuota y "Mis Reportes" cambian con cada envío:
              // una copia vieja serviría un historial desactualizado o vacío).
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/api/auth') &&
                !url.pathname.startsWith('/api/ciudadano'),
              handler: 'NetworkFirst',
              options: { cacheName: 'api', networkTimeoutSeconds: 5 },
            },
            {
              // Mosaicos del mapa base (CARTO Positron con clave, o Esri Light Gray).
              urlPattern: ({ url }) => url.hostname.endsWith('basemaps.cartocdn.com') || url.hostname === 'server.arcgisonline.com',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'mosaicos',
                expiration: { maxEntries: 500 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Tipografías de Google Fonts.
              urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'tipografias', cacheableResponse: { statuses: [0, 200] } },
            },
          ],
        },
      }),
    ],
    server: { proxy: { '/api': apiUrl } },
  };
});
