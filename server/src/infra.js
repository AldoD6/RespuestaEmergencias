// server/src/infra.js - Adaptadores entre filas de Prisma y los servicios puros

// La tabla guarda el tipo en minusculas ("hospital"); el servicio de criticidad
// pondera por tipo con nombres en mayusculas.
const TIPO_PARA_SERVICIO = {
  hospital: "HOSPITAL",
  posta: "POSTA_MEDICA",
  colegio: "COLEGIO",
  puente: "PUENTE",
  via: "VIA_PRINCIPAL",
  reservorio: "RESERVORIO_AGUA",
  agua_potable: "RESERVORIO_AGUA",
  red_electrica: "SUBESTACION_ELECTRICA",
  drenaje: "DRENAJE"
};

/** Fila InfraestructuraCritica -> objeto que esperan geoespacial.js y criticidad.js */
export function infraestructuraParaServicio(fila) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    tipoOriginal: fila.tipo,
    tipo: TIPO_PARA_SERVICIO[fila.tipo] ?? String(fila.tipo).toUpperCase(),
    lat: fila.gpsLat,
    lng: fila.gpsLon,
    pesoCriticidad: 5,
    poblacionServida: fila.poblacionDependiente || 0,
    activo: true
  };
}

/** Fila IncidenteDano -> objeto que espera buscarIncidenteDuplicado */
export function incidenteParaServicio(fila) {
  return { ...fila, lat: fila.gpsLat, lng: fila.gpsLon };
}

/** Resultado de buscarInfraestructuraCercana -> lista compacta para guardar en metadata */
export function resumirCercanas(cercana, zona = "ZONA_CRITICA") {
  return cercana.resultados
    .filter((r) => r.zona === zona)
    .map((r) => ({
      id: r.id,
      nombre: r.nombre,
      tipo: r.tipoOriginal,
      distanciaMetros: r.distanciaMetros,
      zona: r.zona
    }));
}

/** "Tucume" -> "TUC", "Illimo" -> "ILL" (sin tildes) */
export function prefijoDistrito(distrito) {
  return String(distrito || "XXX")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z]/g, "")
    .substring(0, 3)
    .toUpperCase()
    .padEnd(3, "X");
}

export function formatearExpediente(distrito, numero) {
  return `EXP-${prefijoDistrito(distrito)}-${String(numero).padStart(3, "0")}`;
}

/**
 * Formatea una fecha al huso horario de Perú (America/Lima) con locale es-PE
 * @param {Date} fecha
 * @returns {string} Ej: "11 de diciembre de 2026, 14:32"
 */
export function formatearFechaPeru(fecha) {
  if (!fecha) return "";
  const opciones = {
    timeZone: "America/Lima",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  };
  const formateador = new Intl.DateTimeFormat("es-PE", opciones);
  return formateador.format(fecha);
}
