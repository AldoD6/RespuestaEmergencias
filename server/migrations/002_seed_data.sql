-- Seed data for InfraAlerta SysInfo - Lambayeque corridor
-- 18 critical infrastructure points as required:
-- 2 hospitals, 4 health posts, 6 schools, 4 bridges, 2 reservoirs

-- Hospitals (2)
INSERT INTO infraestructura_critica (nombre, tipo, gps_lat, gps_lon, poblacion_dependiente) VALUES
  ("Hospital Regional Lambayeque", "hospital", -6.7032, -79.9065, 25000),
  ("Hospital Belén de Lambayeque", "hospital", -6.7051, -79.9083, 15000);

-- Health posts (4)
INSERT INTO infraestructura_critica (nombre, tipo, gps_lat, gps_lon, poblacion_dependiente) VALUES
  ("Posta de Salud Mochumí", "posta", -6.5460, -79.8620, 5000),
  ("Posta de Salud Túcume", "posta", -6.5120, -79.8570, 7000),
  ("Posta de Salud Íllimo", "posta", -6.5080, -79.7380, 6000),
  ("Posta de Salud Mórrope", "posta", -6.5430, -79.9700, 4000);

-- Schools (6)
INSERT INTO infraestructura_critica (nombre, tipo, gps_lat, gps_lon, poblacion_dependiente) VALUES
  ("Colegio Juan XXIII Túcume", "colegio", -6.5115, -79.8568, 800),
  ("Colegio Santa Rosa Lambayeque", "colegio", -6.7025, -79.9058, 1200),
  ("Colegio San José Mochumí", "colegio", -6.5455, -79.8615, 600),
  ("Colegio Nuestra Señora de las Mercedes Íllimo", "colegio", -6.5078, -79.7375, 900),
  ("Colegio Divino Niño Jesús Mórrope", "colegio", -6.5425, -79.9695, 500),
  ("Colegio Fe y Alegría 22", "colegio", -6.7040, -79.9070, 1000);

-- Bridges (4)
INSERT INTO infraestructura_critica (nombre, tipo, gps_lat, gps_lon, poblacion_dependiente) VALUES
  ("Puente Mochumí-Túcume", "puente", -6.5300, -79.8600, 15000),
  ("Puente Río La Leche", "puente", -6.5200, -79.8500, 12000),
  ("Puente Íllimo", "puente", -6.5100, -79.7400, 8000),
  ("Puente Mórrope", "puente", -6.5450, -79.9710, 6000);

-- Reservoirs (2)
INSERT INTO infraestructura_critica (nombre, tipo, gps_lat, gps_lon, poblacion_dependiente) VALUES
  ("Reservorio Túcume", "reservorio", -6.5150, -79.8590, 20000),
  ("Reservorio Mochumí", "reservorio", -6.5480, -79.8630, 18000);
-- 10 initial realistic damage incidents with varied severities
-- 3 eroded roads, 2 damaged bridges, 2 collapsed drains, 2 at-risk posts, 1 collapsed retaining wall

-- Eroded roads (3)
INSERT INTO incidentes_dano (tipo_infraestructura, severidad, diagnostico, maquinaria_materiales, costo_estimado_soles, gps_lat, gps_lon) VALUES
  ("carretera", 3, "Erosión severa en 200m de vía Mochumí-Túcume", "[""retroexcavadora"", ""camión volquete"", ""compactadora""]", 85000.00, -6.5310, -79.8610),
  ("carretera", 2, "Deslizamiento leve en camino a Íllimo", "[""minicargador"", ""camión volquete""]", 35000.00, -6.5090, -79.7390),
  ("carretera", 4, "Hundimiento de 50m en vía Mórrope", "[""retroexcavadora"", ""compactadora"", ""mezcladora""]", 120000.00, -6.5440, -79.9705);

-- Damaged bridges (2)
INSERT INTO incidentes_dano (tipo_infraestructura, severidad, diagnostico, maquinaria_materiales, costo_estimado_soles, gps_lat, gps_lon) VALUES
  ("puente", 5, "Columna central fracturada en puente Mochumí-Túcume", "[""grúa"", ""hormigonera"", ""andamios"", ""acero estructural""]", 250000.00, -6.5305, -79.8605),
  ("puente", 3, "Barandas deterioradas en puente Río La Leche", "[""soldadora"", ""andamios"", ""acero""]", 75000.00, -6.5205, -79.8505);

-- Collapsed drains (2)
INSERT INTO incidentes_dano (tipo_infraestructura, severidad, diagnostico, maquinaria_materiales, costo_estimado_soles, gps_lat, gps_lon) VALUES
  ("drenaje", 2, "Colapso parcial de alcantarilla en Túcume", "[""minicargador"", ""tuberías PVC 60cm""]", 28000.00, -6.5125, -79.8575),
  ("drenaje", 3, "Obstrucción total de dren principal Mochumí", "[""retroexcavadora"", ""camión volquete"", ""tuberías hormigón 80cm""]", 65000.00, -6.5470, -79.8625);

-- At-risk posts (2)
INSERT INTO incidentes_dano (tipo_infraestructura, severidad, diagnostico, maquinaria_materiales, costo_estimado_soles, gps_lat, gps_lon) VALUES
  ("posta", 4, "Estructura con riesgo de colapso en Posta Íllimo", "[""andamios"", ""madera"", ""láminas zinc""]", 95000.00, -6.5085, -79.7385),
  ("posta", 2, "Filtraciones en techo Posta Mórrope", "[""láminas zinc"", ""sellador"", ""escalera""]", 22000.00, -6.5435, -79.9715);

-- Collapsed retaining wall (1)
INSERT INTO incidentes_dano (tipo_infraestructura, severidad, diagnostico, maquinaria_materiales, costo_estimado_soles, gps_lat, gps_lon) VALUES
  ("muro", 5, "Colapso total de muro de contención en Lambayeque", "[""retroexcavadora"", ""hormigonera"", ""acero"", ""encofrado""]", 180000.00, -6.7045, -79.9075);

-- Link each incident to at least 1 simulated citizen report with reference photo URL
-- We''ll link reports to incidents (using incident IDs that will be generated)
-- First, let''s create a temporary table to store incident IDs
CREATE TEMP TABLE temp_incident_ids AS
SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) as incident_num FROM incidentes_dano;

-- Citizen reports linked to incidents
INSERT INTO reportes_ciudadanos (incidente_id, foto_url, gps_lat, gps_lon, estado_sincronizacion)
SELECT 
  ti.id,
  CASE ti.incident_num
    WHEN 1 THEN "https://infraalerta.peru/fotos/erosion-mochumi-001.jpg"
    WHEN 2 THEN "https://infraalerta.peru/fotos/deslizamiento-illimo-002.jpg"
    WHEN 3 THEN "https://infraalerta.peru/fotos/hundimiento-morrope-003.jpg"
    WHEN 4 THEN "https://infraalerta.peru/fotos/puente-fracturado-004.jpg"
    WHEN 5 THEN "https://infraalerta.peru/fotos/puente-barandas-005.jpg"
    WHEN 6 THEN "https://infraalerta.peru/fotos/alcantarilla-tucume-006.jpg"
    WHEN 7 THEN "https://infraalerta.peru/fotos/dren-mochumi-007.jpg"
    WHEN 8 THEN "https://infraalerta.peru/fotos/posta-riesgo-illimo-008.jpg"
    WHEN 9 THEN "https://infraalerta.peru/fotos/posta-filtraciones-009.jpg"
    WHEN 10 THEN "https://infraalerta.peru/fotos/muro-colapsado-010.jpg"
  END as foto_url,
  CASE ti.incident_num
    WHEN 1 THEN -6.5310 WHEN 2 THEN -6.5090 WHEN 3 THEN -6.5440
    WHEN 4 THEN -6.5305 WHEN 5 THEN -6.5205 WHEN 6 THEN -6.5125
    WHEN 7 THEN -6.5470 WHEN 8 THEN -6.5085 WHEN 9 THEN -6.5435
    WHEN 10 THEN -6.7045
  END as gps_lat,
  CASE ti.incident_num
    WHEN 1 THEN -79.8610 WHEN 2 THEN -79.7390 WHEN 3 THEN -79.9705
    WHEN 4 THEN -79.8605 WHEN 5 THEN -79.8505 WHEN 6 THEN -79.8575
    WHEN 7 THEN -79.8625 WHEN 8 THEN -79.7385 WHEN 9 THEN -79.9715
    WHEN 10 THEN -79.9075
  END as gps_lon,
  "sincronizado" as estado_sincronizacion
FROM temp_incident_ids ti;

-- Drop temporary table
DROP TABLE temp_incident_ids;

-- Automatic trigger to calculate indice_criticidad for each initial damage upon load
-- Create a function to calculate criticality index
CREATE OR REPLACE FUNCTION calcular_indice_criticidad_trigger()
RETURNS TRIGGER AS $$
BEGIN
  -- Calculate criticality index based on severity, cost, and report count
  -- Formula: (severity * 20) + (LOG10(costo_estimado_soles + 1) * 10) + (numero_reportes * 5)
  -- Range: 0-100
  NEW.indice_criticidad := 
    (NEW.severidad * 20) + 
    (LOG(10, GREATEST(NEW.costo_estimado_soles, 1)) * 10) + 
    (NEW.numero_reportes * 5);
  
  -- Cap at 100
  IF NEW.indice_criticidad > 100 THEN
    NEW.indice_criticidad := 100;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for new incidents
DROP TRIGGER IF EXISTS trigger_calcular_indice_criticidad ON incidentes_dano;
CREATE TRIGGER trigger_calcular_indice_criticidad
BEFORE INSERT OR UPDATE ON incidentes_dano
FOR EACH ROW
EXECUTE FUNCTION calcular_indice_criticidad_trigger();

-- Update existing incidents with calculated criticality index
UPDATE incidentes_dano SET severidad = severidad;
