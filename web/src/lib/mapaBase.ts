// Mapas base para el Centro de Operaciones - 3 opciones sin clave de API
//
// Todas son gratuitas y funcionan sin autenticación. Esri y OpenStreetMap permiten
// el uso sin restricción para aplicaciones no comerciales y de emergencia.

export interface MapaBase {
  id: string;
  nombre: string;
  url: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom: number;
}

// Calles (Esri World Street Map): excelente para navigation urbana, visibilidad de rótulos y avenidas
const ESRI_STREETS: MapaBase = {
  id: 'calles',
  nombre: 'Calles',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
  maxZoom: 18,
  maxNativeZoom: 16,
};

// Técnico (Esri Light Gray): fondo minimalista gris, ideal para enfoque en datos
const ESRI_LIGHT_GRAY: MapaBase = {
  id: 'tecnico',
  nombre: 'Técnico',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
  maxZoom: 18,
  maxNativeZoom: 16,
};

// Satélite (Esri World Imagery): fotografía aérea, ideal para detectar inundaciones, erosión y geometría real
const ESRI_SATELLITE: MapaBase = {
  id: 'satelite',
  nombre: 'Satélite',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Tiles &copy; Esri &mdash; Esri, DigitalGlobe, Earthstar Geographics',
  maxZoom: 18,
  maxNativeZoom: 17,
};

// Catálogo de mapas disponibles
export const MAPAS_DISPONIBLES: MapaBase[] = [ESRI_STREETS, ESRI_LIGHT_GRAY, ESRI_SATELLITE];

// Mapa predeterminado: Calles
export const MAPA_BASE_DEFECTO: MapaBase = ESRI_STREETS;
