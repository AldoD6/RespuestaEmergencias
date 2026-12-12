# InfraAlerta SysInfo — Especificación Técnica

## Stack Validado (Mantener)

### Frontend (`web/`)
- **React 19** + **TypeScript** (strict mode)
- **Vite** (bundler y dev server PWA)
- **Leaflet** + `react-leaflet` (mapas)
- **IndexedDB** (`idb` package) + `outbox.ts` (sincronización offline)
- Tiles: **CartoDB Positron** (minimalista claro)

### Nuevo en Frontend
- **Tailwind CSS** (utilidades, estilos responsivos)
- **lucide-react** (iconografía lineal, trazo 1.5px)

### Backend (`server/`)
- **Node.js** + **Express.js**
- **Prisma ORM** conectado a **Neon PostgreSQL** (configurado vía `DATABASE_URL` en `.env`)
- **JWT** + **bcryptjs** (autenticación)
- **Zod** (validación de esquemas)
- **Helmet** (seguridad HTTP)

### Testing
- Pruebas unitarias en `server/test/api.test.js`
- Mantener cobertura para funciones matemáticas y IA

## Convenciones Estrictas

### Lenguaje
- **Español único** en:
  - Nombres de tablas SQL con `@@map` en schema Prisma
  - Rutas de API (`/api/reportes-daños`, `/api/triaje`, `/api/simulador`)
  - Variables de dominio (`severidad`, `tipoInfraestructura`, `índiceCriticidad`)
  - Tipos TypeScript y interfaces
  - Textos de interfaz de usuario

### Estructura de Código

#### Backend: `server/src/services/`
Módulos separados por responsabilidad:

```
server/src/services/
├── haversine.ts           # Cálculo de distancia pura
├── deduplicación.ts       # Fusión de reportes por proximidad
├── índiceCriticidad.ts    # Scoring (severidad + proximidad)
├── optimizador.ts         # Knapsack para planes de recuperación
└── clienteVisión.ts       # Cliente de IA de visión (con fallback)
```

Cada módulo:
- Función pura sin efectos secundarios
- Testeables unitariamente
- Tipos Zod + TypeScript explícitos
- Documentación de inputs/outputs

#### Frontend: Modularidad
- `src/api.ts`: cliente HTTP + sincronización offline
- `src/componentes/`: componentes por feature (Reporte, Triaje, Simulador, Mapa)
- `src/servicios/`: lógica de cliente (cálculos matemáticos, estado local)
- `src/tipos.ts`: tipos compartidos (alineados con backend)

## Dependencias Permitidas

### Prohibidas (NO agregar)
- Librerías pesadas de PDF (usar `@media print` nativa)
- Dependencias de UI de terceros (construir con Tailwind)
- Iconografía rasterizada o librerías de iconos complejas

### Permitidas (si es necesario)
- `date-fns` (manipulación de fechas, si es crítico)
- `numeral` o similar (formateo de moneda S/)
- `turfjs` (si Haversine nativo es insuficiente)

## Seguridad

- JWT con expiración (tokens de corta duración)
- CORS restringido a orígenes autorizados
- Input validation con Zod en todas las rutas
- Protección CSRF en formularios (si aplica)
- Hashing de contraseñas con bcryptjs (salt rounds: 10)

## Base de Datos con Prisma + Neon PostgreSQL

### Configuración Prisma
```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}
```

### Tablas Principales (con @@map en español)

#### `Usuario` → `usuarios`
```prisma
model Usuario {
  id          String   @id @default(uuid())
  correo      String   @unique
  passwordHash String
  nombre      String   @default("")
  rol         Rol
  creadoEn    DateTime @default(now())

  @@map("usuarios")
}

enum Rol {
  COORDINADOR
  BRIGADISTA
}
```

#### `InfraestructuraCritica` → `infraestructura_critica`
```prisma
model InfraestructuraCritica {
  id               String     @id @default(uuid())
  codigo           String     @unique
  nombre           String
  tipo             TipoInfraestructura
  distrito         String
  latitud          Float
  longitud         Float
  poblacionServida Int
  pesoCriticidad   Int        @default(5)
  activo           Boolean    @default(true)
  creadoEn         DateTime   @default(now())

  @@map("infraestructura_critica")
}

enum TipoInfraestructura {
  HOSPITAL
  POSTA_MEDICA
  COLEGIO
  PUENTE
  VIA_PRINCIPAL
  RESERVORIO_AGUA
  SUBESTACION_ELECTRICA
}
```

#### `IncidenteDano` → `incidentes_dano`
```prisma
model IncidenteDano {
  id                   String         @id @default(uuid())
  codigoExpediente     String         @unique
  titulo               String
  descripcion          String
  distrito             String
  tipoInfraestructura  TipoDano
  severidad            Int            @range(1, 5)
  indiceCriticidad     Int            @default(0) @range(0, 100)
  desgloseCriticidad   Json
  estado               EstadoIncidente @default(REPORTADO)
  latitud              Float
  longitud             Float
  direccionReferencia  String
  fotoUrl              String?
  diagnosticoIa        String
  maquinariaSugerida   String[]
  materialesSugeridos  String[]
  costoEstimadoSoles   Int
  cuadrillasRequeridas Int
  poblacionAfectada    Int
  cantidadReportes     Int            @default(1)
  infraestructurasCercanas Json
  creadoEn             DateTime       @default(now())
  actualizadoEn        DateTime       @updatedAt
  reportes             ReporteCiudadano[]

  @@map("incidentes_dano")
}

enum TipoDano {
  VIA
  PUENTE
  DRENAJE
  RED_ELECTRICA
  ESTABLECIMIENTO_PUBLICO
  AGUA_POTABLE
}

enum EstadoIncidente {
  REPORTADO
  EN_EVALUACION
  APROBADO_PLAN
  EN_REPARACION
  RECUPERADO
}
```

#### `ReporteCiudadano` → `reportes_ciudadanos`
```prisma
model ReporteCiudadano {
  id           String         @id @default(uuid())
  clientId     String         @unique
  incidenteId  String
  descripcion  String
  fotoUrl      String?
  latitud      Float
  longitud     Float
  reportadoPor String
  origenOffline Boolean       @default(false)
  creadoEn     DateTime       @default(now())
  incidente    IncidenteDano  @relation(fields: [incidenteId], references: [id], onDelete: Cascade)

  @@map("reportes_ciudadanos")
}
```

#### `PlanRecuperacion` → `planes_recuperacion`
```prisma
model PlanRecuperacion {
  id                     String         @id @default(uuid())
  nombre                 String
  presupuestoTotalSoles  Int
  cuadrillasDisponibles  Int
  incidentesSeleccionados Json
  poblacionRecuperada    Int            @default(0)
  serviciosProtegidos    Int            @default(0)
  creadoPorId            String?
  creadoEn               DateTime       @default(now())

  @@map("planes_recuperacion")
}
```

## Deployment y Escalabilidad

- Contenedores Docker (opcional, alineado con municipalidades)
- Variables de entorno: `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`
- Migraciones Prisma versionadas en `server/prisma/migrations/`
- Script de seed idempotente para datos iniciales