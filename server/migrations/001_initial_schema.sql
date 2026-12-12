CREATE TABLE IF NOT EXISTS usuarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  rol TEXT NOT NULL DEFAULT 'ciudadano' CHECK (rol IN ('ciudadano', 'coordinador')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS infraestructura_critica (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(255) NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('hospital', 'posta', 'colegio', 'puente', 'reservorio', 'otro')),
  gps_lat DECIMAL(10,8) NOT NULL,
  gps_lon DECIMAL(11,8) NOT NULL,
  poblacion_dependiente INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS planes_recuperacion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  presupuesto_soles DECIMAL(12,2) NOT NULL,
  num_cuadrillas INTEGER NOT NULL CHECK (num_cuadrillas > 0),
  fecha_generacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  obras_seleccionadas JSONB NOT NULL,
  indice_recuperacion DECIMAL(5,2) NOT NULL DEFAULT 0,
  poblacion_beneficiada INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS incidentes_dano (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_infraestructura VARCHAR(50) NOT NULL,
  severidad INTEGER NOT NULL CHECK (severidad BETWEEN 1 AND 5),
  diagnostico TEXT NOT NULL DEFAULT '',
  maquinaria_materiales JSONB NOT NULL DEFAULT '[]'::jsonb,
  costo_estimado_soles DECIMAL(12,2) NOT NULL DEFAULT 0,
  gps_lat DECIMAL(10,8) NOT NULL,
  gps_lon DECIMAL(11,8) NOT NULL,
  indice_criticidad DECIMAL(5,2) NOT NULL DEFAULT 0,
  numero_reportes INTEGER NOT NULL DEFAULT 1,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_revision', 'aprobado', 'descartado')),
  cuadrilla_asignada_id UUID REFERENCES planes_recuperacion(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reportes_ciudadanos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incidente_id UUID NOT NULL REFERENCES incidentes_dano(id) ON DELETE CASCADE,
  foto_url TEXT NOT NULL,
  gps_lat DECIMAL(10,8) NOT NULL,
  gps_lon DECIMAL(11,8) NOT NULL,
  reporter_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  client_id TEXT UNIQUE,
  estado_sincronizacion TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado_sincronizacion IN ('pendiente', 'sincronizado')),
  metadata_triaje JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_infra_tipo ON infraestructura_critica(tipo);
CREATE INDEX IF NOT EXISTS idx_infra_gps ON infraestructura_critica(gps_lat, gps_lon);
CREATE INDEX IF NOT EXISTS idx_incidentes_estado ON incidentes_dano(estado);
CREATE INDEX IF NOT EXISTS idx_incidentes_criticidad ON incidentes_dano(indice_criticidad DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidentes_gps ON incidentes_dano(gps_lat, gps_lon);
CREATE INDEX IF NOT EXISTS idx_reportes_sincronizacion ON reportes_ciudadanos(estado_sincronizacion, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reportes_incidente ON reportes_ciudadanos(incidente_id);
