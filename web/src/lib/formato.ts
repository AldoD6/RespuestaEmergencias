// Formateo de cifras. Los valores técnicos se muestran en JetBrains Mono (clase `font-mono`).

import type {
  EstadoIncidente,
  MotivoDescarte,
  TipoIncidente,
  TipoInfraestructuraCritica,
} from '../types/dominio';

const entero = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 145000 -> "S/ 145,000" */
export const formatearSoles = (n: number) => `S/ ${entero.format(Math.round(n))}`;

/** 48000 -> "48,000" */
export const formatearEntero = (n: number) => entero.format(Math.round(n));

/** 88 -> "88/100" */
export const formatearPuntaje = (n: number) => `${Math.round(n)}/100`;

/** -6.50921, -79.86083 -> "-6.5092, -79.8608" */
export const formatearCoordenadas = (lat: number, lon: number, decimales = 4) =>
  `${lat.toFixed(decimales)}, ${lon.toFixed(decimales)}`;

/** ISO -> "2026-12-11T14:32Z" */
export const formatearFechaTecnica = (iso: string) => `${new Date(iso).toISOString().slice(0, 16)}Z`;

export const formatearDistancia = (metros: number) =>
  metros >= 1000 ? `${(metros / 1000).toFixed(1)} km` : `${Math.round(metros)} m`;

export type NivelCriticidad = 'critico' | 'medio' | 'moderado';

export const nivelCriticidad = (indice: number): NivelCriticidad =>
  indice >= 75 ? 'critico' : indice >= 50 ? 'medio' : 'moderado';

export const COLOR_NIVEL: Record<NivelCriticidad, string> = {
  critico: '#DC2626',
  medio: '#D97706',
  moderado: '#64748B',
};

export const ETIQUETA_NIVEL: Record<NivelCriticidad, string> = {
  critico: 'Crítico',
  medio: 'Medio',
  moderado: 'Moderado',
};

export const ETIQUETA_TIPO_INCIDENTE: Record<TipoIncidente, string> = {
  VIA: 'Vía',
  PUENTE: 'Puente',
  DRENAJE: 'Drenaje',
  RED_ELECTRICA: 'Red eléctrica',
  ESTABLECIMIENTO_PUBLICO: 'Establecimiento público',
  AGUA_POTABLE: 'Agua potable',
};

export const ETIQUETA_ESTADO: Record<EstadoIncidente, string> = {
  REPORTADO: 'Reportado',
  EN_EVALUACION: 'En evaluación',
  APROBADO_PLAN: 'Aprobado en plan',
  EN_REPARACION: 'En reparación',
  RECUPERADO: 'Recuperado',
};

export const ETIQUETA_TIPO_INFRA: Record<TipoInfraestructuraCritica, string> = {
  hospital: 'Hospital',
  posta: 'Posta médica',
  colegio: 'Colegio',
  puente: 'Puente',
  reservorio: 'Reservorio',
  via: 'Vía principal',
  red_electrica: 'Red eléctrica',
  drenaje: 'Drenaje',
  agua_potable: 'Agua potable',
};

export const ETIQUETA_MOTIVO: Record<MotivoDescarte, string> = {
  PRESUPUESTO_INSUFICIENTE: 'Presupuesto insuficiente',
  CUADRILLAS_INSUFICIENTES: 'Cuadrillas insuficientes',
  VALOR_RELATIVO_BAJO: 'Menor prioridad frente a otras obras',
};

/** Código de expediente, o uno provisional corto si el incidente no lo trae. */
export const codigoExpediente = (i: { id: string; metadata: { codigo_expediente?: string } }) =>
  i.metadata.codigo_expediente ?? `EXP-${i.id.slice(-6).toUpperCase()}`;
