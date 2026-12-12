/**
 * Servicio de triaje con IA de visión para análisis de infraestructura
 * Usa Gemini Vision API con fallback a motor heurístico cuando falla la API
 */

const TIMEOUT_GEMINI_MS = 10000;
const MODELOS_GEMINI = ["gemini-2.5-flash"];

/**
 * Analiza una imagen de infraestructura usando Gemini Vision con fallback heurístico
 * @param {Object} params
 * @param {string} params.imagenBase64 - Imagen en base64
 * @param {string} params.mimeType - MIME type (ej: "image/jpeg")
 * @param {string} params.descripcionOpcional - Descripción textual adicional
 * @param {string} params.distrito - Distrito donde se tomó (ej: "Túcume")
 * @returns {Object} Análisis técnico estructurado
 */
export async function analizarImagenInfraestructura({
  imagenBase64,
  mimeType = "image/jpeg",
  descripcionOpcional = "",
  distrito = "Lambayeque"
}) {
  const apiKey = process.env.GEMINI_API_KEY;

  // Intentar usar Gemini Vision
  if (apiKey && imagenBase64) {
    try {
      const resultado = await consultarGeminiVision({
        imagenBase64,
        mimeType,
        descripcionOpcional,
        distrito,
        apiKey
      });
      return resultado;
    } catch (error) {
      console.log(`Fallo Gemini Vision: ${error.message}. Usando fallback heurístico.`);
    }
  }

  // Fallback: motor heurístico
  return motorHeuristicoRespaldo({
    descripcionOpcional,
    distrito
  });
}

/**
 * Consulta Gemini Vision API con timeout
 */
async function consultarGeminiVision({
  imagenBase64,
  mimeType,
  descripcionOpcional,
  distrito,
  apiKey
}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODELOS_GEMINI[0]}:generateContent?key=${apiKey}`;

const prompt = `Eres un ingeniero civil peruano especializado en infraestructura post-desastres naturales.

TAREA: Analiza esta imagen de infraestructura en ${distrito}, Lambayeque y devuelve un diagnóstico técnico en JSON ESTRICTO.

CONTEXTO ADICIONAL (si existe):
${descripcionOpcional || "No proporcionado"}

INSTRUCCIONES:
1. Primero, determina si la imagen es infraestructura válida:
   - SÍ: calles, pistas, puentes, agua, drenaje, postes, colegios, viviendas/infraestructura pública afectada, contexto de lluvia/inundación
   - NO: selfie, meme, mascota, pantalla, foto ajena, contenido irrelevante
2. Si NO es válida, establece esInfraestructuraValida=false y proporciona un motivoRechazo claro
3. Si es válida, procede con:
   - Identifica el tipo de infraestructura (vía, puente, drenaje, red eléctrica, establecimiento público, agua potable)
   - Evalúa severidad (1-5): 1=negligible, 5=colapso inminente
   - Describe diagnóstico en 2-3 líneas técnicas claras
   - Estima riesgo de colapso
   - Sugiere maquinaria y materiales específicos
   - Calcula costo estimado en soles peruanos
   - Estima cuadrillas requeridas (1-3)
   - Estima población afectada
   - Asigna nivel de confianza (0-100)

DEVUELVE SOLO JSON VÁLIDO, sin markdown, sin explicaciones:
{
  "esInfraestructuraValida": true|false,
  "motivoRechazo": null|"descripción del motivo si es inválida",
  "tipoInfraestructura": "VIA|PUENTE|DRENAJE|RED_ELECTRICA|ESTABLECIMIENTO_PUBLICO|AGUA_POTABLE|null",
  "severidad": número_entero_1_a_5|null,
  "tituloSugerido": "título conciso"|null,
  "diagnosticoTecnico": "descripción 2-3 líneas"|null,
  "riesgoColapso": "BAJO|MODERADO|ALTO|INMINENTE"|null,
  "maquinariaSugerida": ["item1", "item2"]|null,
  "materialesSugeridos": ["item1", "item2"]|null,
  "costoEstimadoSoles": número|null,
  "cuadrillasRequeridas": número_1_a_3|null,
  "poblacionAfectadaEstimada": número|null,
  "confianza": número_0_a_100|null,
  "modoAnalisis": "GEMINI_VISION"
}`;

  const requestBody = {
    contents: [
      {
        parts: [
          {
            text: prompt
          },
          {
            inlineData: {
              mimeType,
              data: imagenBase64
            }
          }
        ]
      }
    ]
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_GEMINI_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`Gemini API error ${response.status}: ${errorData}`);
    }

    const data = await response.json();
    
    // Extraer texto JSON de la respuesta
    const contenido = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!contenido) {
      throw new Error("Respuesta vacía de Gemini");
    }

    // Parse JSON (eliminar markdown si existe)
    const jsonStr = contenido.replace(/```json\n?|\n?```/g, "").trim();
    const analisis = JSON.parse(jsonStr);

    // Validar estructura
    validarEstructuraAnalisis(analisis);
    return analisis;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

/**
 * Motor heurístico de respaldo cuando Gemini no está disponible
 */
function motorHeuristicoRespaldo({ descripcionOpcional, distrito }) {
  const descripcion = (descripcionOpcional || "").toLowerCase();
  
  // Heurística para detectar si es infraestructura válida
  const textoNoValido = ["selfie", "meme", "mascota", "gato", "perro", "pantalla", "mano", "cara", "persona"];
  const esNoValido = textoNoValido.some(t => descripcion.includes(t));

  if (esNoValido) {
    return {
      esInfraestructuraValida: false,
      motivoRechazo: "La imagen no corresponde a infraestructura dañada. Se detectó contenido no relevante.",
      tipoInfraestructura: null,
      severidad: null,
      tituloSugerido: null,
      diagnosticoTecnico: null,
      riesgoColapso: null,
      maquinariaSugerida: null,
      materialesSugeridos: null,
      costoEstimadoSoles: null,
      cuadrillasRequeridas: null,
      poblacionAfectadaEstimada: null,
      confianza: null,
      modoAnalisis: "MOTOR_HEURISTICO_RESPALDO"
    };
  }

  // Es infraestructura válida: continuar con análisis
  
  // Heurística para detectar tipo
  let tipoInfraestructura = "ESTABLECIMIENTO_PUBLICO";
  if (descripcion.includes("puente")) tipoInfraestructura = "PUENTE";
  else if (descripcion.includes("vía") || descripcion.includes("carretera") || descripcion.includes("camino")) tipoInfraestructura = "VIA";
  else if (descripcion.includes("dren") || descripcion.includes("agua") || descripcion.includes("tubo")) tipoInfraestructura = "DRENAJE";
  else if (descripcion.includes("electric") || descripcion.includes("poste") || descripcion.includes("línea")) tipoInfraestructura = "RED_ELECTRICA";
  else if (descripcion.includes("potable") || descripcion.includes("suministro")) tipoInfraestructura = "AGUA_POTABLE";

  // Heurística para severidad - búsqueda más exhaustiva
  let severidad = 2;
  if (descripcion.includes("colapso") || descripcion.includes("colapsad") || descripcion.includes("caído") || 
      descripcion.includes("cae") || descripcion.includes("destruid") || descripcion.includes("total")) {
    severidad = 5;
  } else if (descripcion.includes("grieta") || descripcion.includes("fractura") || 
             descripcion.includes("erosion") || descripcion.includes("severa") || descripcion.includes("grave")) {
    severidad = 4;
  } else if (descripcion.includes("daño") || descripcion.includes("afectad") || descripcion.includes("agrietad")) {
    severidad = 3;
  }

  // Riesgo de colapso
  let riesgoColapso = "BAJO";
  if (severidad >= 5) riesgoColapso = "INMINENTE";
  else if (severidad >= 4) riesgoColapso = "ALTO";
  else if (severidad >= 3) riesgoColapso = "MODERADO";

  // Maquinaria y materiales sugeridos por tipo
  const catalogoMaquinaria = {
    VIA: ["retroexcavadora", "compactadora", "niveladora"],
    PUENTE: ["grúa", "andamios", "hormigonera"],
    DRENAJE: ["minicargador", "tuberías", "hormigonera"],
    RED_ELECTRICA: ["línea de vida", "escalera", "herramientas eléctricas"],
    AGUA_POTABLE: ["bomba", "tuberías", "válvulas"],
    ESTABLECIMIENTO_PUBLICO: ["andamios", "herramientas", "cemento"]
  };

  const catalogoMateriales = {
    VIA: ["asfalto", "grava", "cemento"],
    PUENTE: ["acero estructural", "hormigón", "pernos"],
    DRENAJE: ["tuberías PVC", "hormigón", "sellador"],
    RED_ELECTRICA: ["cable", "aisladores", "transformadores"],
    AGUA_POTABLE: ["tuberías cobre", "válvulas", "filtros"],
    ESTABLECIMIENTO_PUBLICO: ["láminas zinc", "madera", "pintura"]
  };

  // Costo estimado heurístico
  const costoBase = {
    VIA: 50000,
    PUENTE: 150000,
    DRENAJE: 35000,
    RED_ELECTRICA: 20000,
    AGUA_POTABLE: 40000,
    ESTABLECIMIENTO_PUBLICO: 60000
  };

  const costoEstimadoSoles = Math.round(costoBase[tipoInfraestructura] * (severidad / 3));

  // Población afectada heurística
  const poblacionBase = {
    VIA: 8000,
    PUENTE: 12000,
    DRENAJE: 5000,
    RED_ELECTRICA: 3000,
    AGUA_POTABLE: 10000,
    ESTABLECIMIENTO_PUBLICO: 2000
  };

  const poblacionAfectadaEstimada = Math.round(poblacionBase[tipoInfraestructura] * (severidad / 4));

  // Cuadrillas requeridas
  const cuadrillasRequeridas = Math.min(3, Math.ceil(severidad / 2));

  return {
    esInfraestructuraValida: true,
    motivoRechazo: null,
    tipoInfraestructura,
    severidad,
    tituloSugerido: `${tipoInfraestructura.replace(/_/g, " ")} dañada en ${distrito}`,
    diagnosticoTecnico: `Infraestructura tipo ${tipoInfraestructura.toLowerCase()} con severidad ${severidad}/5. Requiere evaluación técnica in-situ. Riesgo de colapso: ${riesgoColapso}.`,
    riesgoColapso,
    maquinariaSugerida: catalogoMaquinaria[tipoInfraestructura] || ["herramientas básicas"],
    materialesSugeridos: catalogoMateriales[tipoInfraestructura] || ["materiales generales"],
    costoEstimadoSoles,
    cuadrillasRequeridas,
    poblacionAfectadaEstimada,
    confianza: 45,
    modoAnalisis: "MOTOR_HEURISTICO_RESPALDO"
  };
}

/**
 * Valida que la respuesta de Gemini tenga la estructura correcta
 */
function validarEstructuraAnalisis(analisis) {
  const camposRequeridos = [
    "esInfraestructuraValida",
    "motivoRechazo",
    "tipoInfraestructura",
    "severidad",
    "tituloSugerido",
    "diagnosticoTecnico",
    "riesgoColapso",
    "maquinariaSugerida",
    "materialesSugeridos",
    "costoEstimadoSoles",
    "cuadrillasRequeridas",
    "poblacionAfectadaEstimada",
    "confianza"
  ];

  for (const campo of camposRequeridos) {
    if (!(campo in analisis)) {
      throw new Error(`Campo requerido faltante: ${campo}`);
    }
  }

  // Si la imagen no es válida, basta con tener esInfraestructuraValida=false y motivoRechazo
  if (analisis.esInfraestructuraValida === false) {
    if (!analisis.motivoRechazo || typeof analisis.motivoRechazo !== "string") {
      throw new Error("motivoRechazo requerido cuando esInfraestructuraValida=false");
    }
    return; // El resto pueden ser null
  }

  // Si es válida, validar el resto
  if (analisis.esInfraestructuraValida !== true) {
    throw new Error("esInfraestructuraValida debe ser true o false");
  }

  // Validar enumeraciones
  const tiposValidos = ["VIA", "PUENTE", "DRENAJE", "RED_ELECTRICA", "ESTABLECIMIENTO_PUBLICO", "AGUA_POTABLE"];
  if (!tiposValidos.includes(analisis.tipoInfraestructura)) {
    throw new Error(`tipoInfraestructura inválido: ${analisis.tipoInfraestructura}`);
  }

  if (analisis.severidad < 1 || analisis.severidad > 5) {
    throw new Error("severidad debe estar entre 1 y 5");
  }

  const riesgosValidos = ["BAJO", "MODERADO", "ALTO", "INMINENTE"];
  if (!riesgosValidos.includes(analisis.riesgoColapso)) {
    throw new Error(`riesgoColapso inválido: ${analisis.riesgoColapso}`);
  }

  if (!Array.isArray(analisis.maquinariaSugerida) || !Array.isArray(analisis.materialesSugeridos)) {
    throw new Error("maquinariaSugerida y materialesSugeridos deben ser arrays");
  }

  if (typeof analisis.costoEstimadoSoles !== "number" || analisis.costoEstimadoSoles < 0) {
    throw new Error("costoEstimadoSoles debe ser un número no negativo");
  }

  if (analisis.cuadrillasRequeridas < 1 || analisis.cuadrillasRequeridas > 3) {
    throw new Error("cuadrillasRequeridas debe estar entre 1 y 3");
  }

  if (typeof analisis.poblacionAfectadaEstimada !== "number" || analisis.poblacionAfectadaEstimada < 0) {
    throw new Error("poblacionAfectadaEstimada debe ser un número no negativo");
  }

  if (typeof analisis.confianza !== "number" || analisis.confianza < 0 || analisis.confianza > 100) {
    throw new Error("confianza debe estar entre 0 y 100");
  }
}
