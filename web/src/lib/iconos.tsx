// Íconos lucide por tipo de incidente / infraestructura. Trazo 1.5 en toda la interfaz.

import type { ComponentType } from 'react';
import {
  Bridge,
  Building2,
  Droplet,
  Droplets,
  GraduationCap,
  HeartPulse,
  Hospital,
  Route,
  Waves,
  Zap,
  type LucideProps,
} from 'lucide-react';
import type { TipoIncidente, TipoInfraestructuraCritica } from '../types/dominio';

export const GROSOR_TRAZO = 1.5;

type Icono = ComponentType<LucideProps>;

export const ICONO_TIPO_INCIDENTE: Record<TipoIncidente, Icono> = {
  VIA: Route,
  PUENTE: Bridge,
  DRENAJE: Waves,
  RED_ELECTRICA: Zap,
  ESTABLECIMIENTO_PUBLICO: Building2,
  AGUA_POTABLE: Droplet,
};

export const ICONO_TIPO_INFRA: Record<TipoInfraestructuraCritica, Icono> = {
  hospital: Hospital,
  posta: HeartPulse,
  colegio: GraduationCap,
  puente: Bridge,
  reservorio: Droplets,
  via: Route,
  red_electrica: Zap,
  drenaje: Waves,
  agua_potable: Droplet,
};
