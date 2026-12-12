# InfraAlerta SysInfo — Especificación de Diseño

## Estética: Civic-Tech / Ingeniería Cartográfica

### Modo
- **MODO CLARO únicamente**
- Prohibido: modo oscuro, gradientes neón/púrpura, sombras difusas pesadas
- Prohibido: emojis en interfaz, pantallas de marketing, textos tipo "Potenciado por IA"

## Paleta de Colores

### Colores Base
| Nombre | Uso | Hex |
|--------|-----|-----|
| Lienzo | Fondo primario | `#F4F5F7` |
| Superficie | Paneles, tarjetas | `#FFFFFF` |
| Borde | Divisiones nítidas (1px solid) | `#E2E8F0` |
| Texto Primario | Encabezados, etiquetas | `#0F172A` (azul pizarra) |
| Texto Secundario | Descripciones, metadata | `#475569` |

### Colores Semánticos (SOLO para datos e indicadores)
| Significado | Uso | Hex |
|-------------|-----|-----|
| Criticidad Alta / Riesgo Colapso | Severidad 4–5, daño inminente | `#DC2626` (rojo ladrillo) |
| Prioridad Media | Severidad 2–3, daño moderado | `#D97706` (ámbar) |
| Obra Aprobada / Recuperada | Plan confirmado, obra completada | `#059669` (verde esmeralda) |
| Infraestructura Crítica | Hospitales, postas, colegios, puentes | `#1D4ED8` (azul acero) |

## Tipografía

### Fuentes
- **Plus Jakarta Sans**: interfaz general (títulos, labels, cuerpo)
- **JetBrains Mono**: OBLIGATORIA para:
  - Coordenadas GPS: `12.3456, -78.9012`
  - Montos en soles: `S/ 145,000`
  - Puntajes e índices: `88/100`, `Criticidad: 76`
  - Códigos de expediente: `EXP-TUC-004`
  - Timestamps técnicos: `2026-12-11T14:32Z`

### Escala
- **Título Primario**: 28px, 700 (Plus Jakarta Sans)
- **Título Secundario**: 20px, 600 (Plus Jakarta Sans)
- **Etiqueta / Label**: 14px, 600 (Plus Jakarta Sans)
- **Cuerpo Regular**: 14px, 400 (Plus Jakarta Sans)
- **Código / Técnico**: 12px, 400 (JetBrains Mono)

## Layout Principal: "Mapa Primero"

```
┌─────────────────────────────────────────────────────────────────┐
│  Barra Superior Delgada (40px)                                  │
│  Logo | KPIs Técnicos | Usuario | Menú                          │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Mapa (CartoDB Positron)      │  Panel Lateral (Tabs)            │
│  ~65% en desktop              │  ~35%                            │
│                               │  - Triaje de Daños              │
│                               │  - Simulador de Recuperación    │
│                               │  - [+] Reporte en Campo         │
│                               │                                  │
└───────────────────────────────────────────────────────────────────┘

MÓVIL (100% responsivo):
┌─────────────────────────────┐
│  Barra Superior             │
├─────────────────────────────┤
│  Mapa (Full Width)          │
│  [+] Reporte               │
├─────────────────────────────┤
│  Panel Swipeable (tabs)     │
│  - Triaje / Simulador       │
└─────────────────────────────┘
```

### Barra Superior
- Alto: 40px
- Fondo: `#FFFFFF`, borde inferior 1px `#E2E8F0`
- Logo + nombre plataforma (izquierda)
- KPIs técnicos (centro): reportes recibidos, obras priorizadas, población beneficiada
- Avatar usuario + menú (derecha)

### Mapa
- Tiles: **CartoDB Positron** (minimalista, vectores nítidos)
- Marcadores: líneas 1.5px, colores semánticos (crítico = rojo, etc.)
- Zoom por defecto: 11 (vista regional Lambayeque)
- Interactividad: click en marcador → abre card lateral de triaje
- **Sin** controles geométricos pesados (mantener limpio)

### Panel Lateral Derecho (Desktop)
- Ancho: ~35% de viewport (mín. 300px, máx. 420px)
- Tabs: "Triaje de Daños" | "Simulador de Recuperación"
- Card individual con:
  - Encabezado: foto del daño (mini thumbnail)
  - Metadata: severidad (badge color), tipo, ubicación (GPS con monoespaciado)
  - Acciones: editar, descartar, marcar aprobado
  - Footer: timestamp y reporter

### Botón de Acceso Rápido: Reporte en Campo
- Flotante (bottom-right), alto contraste
- Ícono: plus + cámara (lucide-react)
- Color: azul acero `#1D4ED8`
- Disparador: modal con formulario de captura (foto, geolocalización)

## Componentes UI

### Tarjeta / Card
```
┌─ Borde 1px #E2E8F0 ─────┐
│ Fondo: #FFFFFF          │
│ Padding: 16px           │
│ Bordes redondeados: 6px  │
└─────────────────────────┘
```

### Badge / Chip
- Altura: 24px
- Padding: 6px 10px
- Tipografía: 12px, 600
- Colores: semánticos según contexto
- Ejemplo: `Criticidad 85/100` (ámbar)

### Botón Primario
- Fondo: azul acero `#1D4ED8`
- Texto: blanco
- Padding: 10px 20px
- Tipografía: 14px, 600
- Hover: oscuridad leve 10%
- Estado deshabilitado: gris `#CBD5E1`

### Formulario / Input
- Borde: 1px `#E2E8F0`
- Fondo: `#FFFFFF`
- Focus: borde azul acero `#1D4ED8` + shadow leve
- Padding: 10px 12px
- Tipografía: 14px, 400
- Label obligatorio: asterisco rojo `#DC2626`

### Modal / Dialog
- Overlay: rgba(15, 23, 42, 0.5)
- Fondo: `#FFFFFF`
- Ancho máximo: 480px (responsive)
- Bordes redondeados: 8px
- Padding interior: 24px
- Shadow: 0 4px 12px rgba(0, 0, 0, 0.1)

## Iconografía

- **Librería**: `lucide-react` exclusivamente
- **Trazo**: 1.5px
- **Tamaño estándar**: 20px × 20px
- **Colores**: heredar de contexto (texto primario, semánticos)
- **Ejemplos**: 
  - Mapa: `Map`
  - Reporte: `AlertTriangle`
  - Éxito: `CheckCircle2`
  - Error: `AlertCircle`
  - Configuración: `Settings`

## Responsividad

### Breakpoints (Tailwind)
- `sm` (640px): tablets pequeñas
- `md` (768px): tablets
- `lg` (1024px): desktop
- `xl` (1280px): desktop grande

### Reglas Móvil (< 768px)
- Mapa: 100% ancho (sin panel lateral)
- Panel lateral: swipeable overlay o tabs abajo
- Botón flotante: ícono solamente, tooltip en hover/long-press
- Tipografía: escala reducida 2–4px si necesario

## Accesibilidad

- **Contraste**: WCAG AA mínimo en todos los textos
- **Navegación**: teclado completo (Tab, Enter, Escape, Flechas)
- **ARIA labels**: botones, iconos, tablas
- **Focus visible**: 2px outline azul acero
- **Descripciones**: texto descriptivo en imágenes críticas

## Print Styles (@media print)

- Fondo blanco limpio, sin colores de UI distractivos
- Escondida: barra superior, panel lateral, botones navegación
- Visible: mapa imprimible (reducido), tabla EDAN, resumen
- Tipografía: escala 11–12pt para legibilidad en papel
- Márgenes: 2cm estándar

## Prohibiciones Estrictas

❌ Modo oscuro  
❌ Gradientes neón/púrpura  
❌ Sombras difusas pesadas  
❌ Emojis en interfaz  
❌ Pantallas de marketing  
❌ Textos "Potenciado por IA", "Revolucionario", etc.  
❌ Animaciones innecesarias o distractivas  
❌ Colores fuera de la paleta definida  
❌ Tipografías adicionales (solo Plus Jakarta Sans + JetBrains Mono)  
