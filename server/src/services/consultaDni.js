// Servicio de consulta DNI a API externa (ApiPeru)
// Integración con https://api.apiperu.pe/api/dni

/**
 * Consulta el nombre completo asociado a un DNI peruano desde ApiPeru.
 * 
 * @param {string} dni - DNI de 8 dígitos numéricos
 * @returns {Promise<{nombres: string, apellidoPaterno: string, apellidoMaterno: string, nombreCompleto: string} | null>}
 * @throws {Error} Si hay error de red o timeout
 */
export async function consultarDniReniec(dni) {
  const apiUrl = process.env.DNI_API_URL;
  const apiKey = process.env.DNI_API_KEY;

  if (!apiUrl || !apiKey) {
    console.warn("⚠️  DNI_API_URL o DNI_API_KEY no configurados. Usando verificación manual.");
    return null;
  }

  // Timeout de 10 segundos para evitar bloqueos largos
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(`${apiUrl}/${dni}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Accept": "application/json"
      },
      signal: controller.signal
    });

    if (res.status === 401) {
      console.warn(`⚠️  Error 401 consultando ApiPeru: Autorización inválida. DNI no procesado.`);
      return null;
    }

    if (res.status === 404) {
      console.warn(`⚠️  Error 404 consultando ApiPeru: DNI ${dni} no encontrado en registros.`);
      return null;
    }

    if (!res.ok) {
      console.warn(`⚠️  Error ${res.status} consultando ApiPeru para DNI ${dni}.`);
      return null;
    }

    const json = await res.json();

    // Validar estructura de respuesta
    if (!json.success || !json.data) {
      console.warn(`⚠️  Respuesta inválida de ApiPeru: success=${json.success}, data disponible=${!!json.data}`);
      return null;
    }

    const { data } = json;

    // Extraer datos con fallback flexible
    const nombres = data.nombres || "";
    const apellidoPaterno = data.apellido_paterno || "";
    const apellidoMaterno = data.apellido_materno || "";
    const nombreCompleto = data.nombre_completo || formatearNombreCompleto({ nombres, apellidoPaterno, apellidoMaterno });

    if (!nombreCompleto || nombreCompleto.trim().length === 0) {
      console.warn(`⚠️  Nombre completo vacío en respuesta de ApiPeru para DNI ${dni}.`);
      return null;
    }

    return {
      nombres,
      apellidoPaterno,
      apellidoMaterno,
      nombreCompleto
    };
  } catch (error) {
    if (error.name === "AbortError") {
      console.warn(`⚠️  Timeout (10s) consultando ApiPeru para DNI ${dni}.`);
    } else {
      console.warn(`⚠️  Error consultando ApiPeru para DNI ${dni}: ${error.message}`);
    }
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Formatea los datos de persona en nombre completo
 * @param {{nombres?: string, apellidoPaterno?: string, apellidoMaterno?: string}} datos
 * @returns {string}
 */
export function formatearNombreCompleto(datos) {
  const partes = [
    datos.apellidoPaterno?.trim() || "",
    datos.apellidoMaterno?.trim() || "",
    datos.nombres?.trim() || ""
  ].filter(Boolean);
  
  return partes.join(" ");
}
