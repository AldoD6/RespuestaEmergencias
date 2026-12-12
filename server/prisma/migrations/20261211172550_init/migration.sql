-- CreateTable usuarios
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL UNIQUE,
    "password_hash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL DEFAULT '',
    "rol" TEXT NOT NULL DEFAULT 'ciudadano',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable infraestructura_critica
CREATE TABLE "infraestructura_critica" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "gpsLat" DOUBLE PRECISION NOT NULL,
    "gpsLon" DOUBLE PRECISION NOT NULL,
    "poblacionDependiente" INTEGER NOT NULL DEFAULT 0,
    "distrito" TEXT NOT NULL DEFAULT 'Lambayeque',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable planes_recuperacion
CREATE TABLE "planes_recuperacion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "presupuestoSoles" DOUBLE PRECISION NOT NULL,
    "numCuadrillas" INTEGER NOT NULL,
    "fechaGeneracion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "obrasSeleccionadas" JSONB NOT NULL DEFAULT '[]',
    "indiceRecuperacion" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "poblacionBeneficiada" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable incidentes_dano
CREATE TABLE "incidentes_dano" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tipoInfraestructura" TEXT NOT NULL,
    "severidad" INTEGER NOT NULL DEFAULT 1,
    "diagnostico" TEXT NOT NULL DEFAULT '',
    "maquinariaMateriales" JSONB NOT NULL DEFAULT '{}',
    "costoEstimadoSoles" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gpsLat" DOUBLE PRECISION NOT NULL,
    "gpsLon" DOUBLE PRECISION NOT NULL,
    "indiceCriticidad" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "numeroReportes" INTEGER NOT NULL DEFAULT 1,
    "estado" TEXT NOT NULL DEFAULT 'REPORTADO',
    "distrito" TEXT NOT NULL DEFAULT 'Lambayeque',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "cuadrilla_asignada_id" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "incidentes_dano_cuadrilla_asignada_id_fkey" FOREIGN KEY ("cuadrilla_asignada_id") REFERENCES "planes_recuperacion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable reportes_ciudadanos
CREATE TABLE "reportes_ciudadanos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "incidenteId" TEXT NOT NULL,
    "fotoUrl" TEXT NOT NULL DEFAULT '',
    "gpsLat" DOUBLE PRECISION NOT NULL,
    "gpsLon" DOUBLE PRECISION NOT NULL,
    "reporterId" TEXT,
    "clientId" TEXT UNIQUE,
    "estadoSincronizacion" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "metadata_triaje" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reportes_ciudadanos_incidenteId_fkey" FOREIGN KEY ("incidenteId") REFERENCES "incidentes_dano" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "incidentes_dano_estado_idx" ON "incidentes_dano"("estado");

-- CreateIndex
CREATE INDEX "incidentes_dano_indiceCriticidad_idx" ON "incidentes_dano"("indiceCriticidad");

-- CreateIndex
CREATE INDEX "incidentes_dano_gpsLat_gpsLon_idx" ON "incidentes_dano"("gpsLat", "gpsLon");

-- CreateIndex
CREATE INDEX "reportes_ciudadanos_clientId_idx" ON "reportes_ciudadanos"("clientId");

-- CreateIndex
CREATE INDEX "reportes_ciudadanos_incidenteId_idx" ON "reportes_ciudadanos"("incidenteId");