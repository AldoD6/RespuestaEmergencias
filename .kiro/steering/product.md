# InfraAlerta SysInfo — Especificación de Producto

## Visión General

Plataforma escalable de triaje y recuperación de infraestructura post-desastre. Arquitectura nacional con piloto demostrativo en el corredor Lambayeque: Mochumí, Túcume, Íllimo, Pacora y Jayanca.

## Problema

Tras lluvias e inundaciones del Fenómeno de El Niño, las municipalidades reciben cientos de reportes de daños:
- Pistas socavadas
- Puentes dañados
- Drenajes colapsados
- Postes en riesgo

**Restricciones críticas**: presupuesto limitado, cuadrillas limitadas, priorización manual sin criterio técnico.

**Resultado**: recursos desperdiciados, servicios esenciales sin recuperar, población desatendida.

## Flujo Principal (4 Pasos)

### 1. Reporte en Campo
- Fotografía geolocalizada + GPS
- Soporte **Offline-First**: cola de reportes en IndexedDB
- Sincronización automática cuando hay conectividad
- Metadatos iniciales (reporter, timestamp, ubicación aproximada)

### 2. Triaje Automatizado con IA de Visión
Clasificación inmediata por imagen:
- **Tipo de infraestructura** (pista, puente, drenaje, poste, otro)
- **Severidad** (escala 1–5)
- **Diagnóstico técnico** (descripción concisa)
- **Maquinaria y materiales** recomendados
- **Costo estimado** en soles (S/)
- **Fallback seguro** si no hay conexión a API externa

### 3. Motor Geoespacial y Deduplicación
- **Distancia Haversine**: cálculo contra infraestructura crítica real (hospitales, postas, colegios, puentes, reservorios)
- **Fusión de reportes duplicados**: radio de 50 metros
- **Índice de Criticidad** (0–100): pondera severidad + proximidad a servicios esenciales
- Mapeo visual en tiempo real

### 4. Simulador de Recuperación ("Modo Alcalde")
Optimizador interactivo:
- **Entrada**: presupuesto disponible (S/), número de cuadrillas
- **Motor**: selecciona automáticamente combinación óptima de obras (problema de knapsack)
- **Objetivo**: maximizar servicios esenciales recuperados y población beneficiada
- **Salida**: 
  - Plan priorizado con asignación de cuadrillas
  - **Ficha Técnica de Daños (EDAN)** imprimible
  - Proyección de recuperación (% de población, servicios)

## Requisitos No Funcionales

- **Responsividad**: 100% en móvil, tablet, desktop
- **Offline-First**: funcional sin internet (con degradación elegante)
- **Accesibilidad**: interfaz clara, contraste suficiente, navegación lógica
- **Rendimiento**: mapas interactivos sin lag, cálculos matemáticos <500ms
- **Escalabilidad**: arquitectura lista para múltiples distritos y regiones

