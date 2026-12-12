// Mapa base claro del Centro de Operaciones.
//
// CARTO Positron es la opción de diseño, pero CARTO exige desde 2026 una clave gratuita
// (https://carto.com/basemaps/apikey/); sin ella todas las teselas llevan la marca de agua
// "API KEY REQUIRED". La clave la solicita una persona por correo, así que aquí se lee de
// VITE_CARTO_KEY. Mientras no exista, se usa Esri World Light Gray, también gris claro y
// sin clave, para que el mapa sea legible.

interface MapaBase {
  nombre: string;
  url: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom: number;
}

const claveCarto = (import.meta.env.VITE_CARTO_KEY as string | undefined)?.trim();

const CARTO_POSITRON: MapaBase = {
  nombre: 'CARTO Positron',
  url: `https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=${claveCarto ?? ''}`,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
  maxZoom: 19,
  maxNativeZoom: 19,
};

const ESRI_LIGHT_GRAY: MapaBase = {
  nombre: 'Esri World Light Gray',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
  maxZoom: 18,
  maxNativeZoom: 16,
};

export const MAPA_BASE: MapaBase = claveCarto ? CARTO_POSITRON : ESRI_LIGHT_GRAY;
