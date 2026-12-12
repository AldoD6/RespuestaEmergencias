// Servicio de consulta DNI a API externa (simulado con timeout y formato flexible)
// En producción real, integrar con API oficial RENIEC

/**
 * Consulta el nombre completo asociado a un DNI peruano.
 * 
 * @param {string} dni - DNI de 8 dígitos numéricos
 * @returns {Promise<{nombres: string, apellidoPaterno: string, apellidoMaterno: string} | null>}
 * @throws {Error} Si hay error de red o timeout
 */
export async function consultarDniReniec(dni) {
  // Timeout de 6 segundos para evitar bloqueos largos
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    // En producción: reemplazar con API oficial
    // const respuesta = await fetch(`https://api.reniec.gob.pe/v1/dni/${dni}`, {
    //   headers: { 'Authorization': `Bearer ${process.env.RENIEC_API_KEY}` },
    //   signal: controller.signal
    // });

    // SIMULACIÓN: Devolver null para indicar que no hay servicio externo configurado
    // En desarrollo local, el frontend usará verificación manual
    return null;

    // Si la API estuviera configurada:
    // if (!respuesta.ok) {
    //   if (respuesta.status === 404) return null;
    //   throw new Error(`Error API RENIEC: ${respuesta.status}`);
    // }
    // 
    // const datos = await respuesta.json();
    // 
    // // Normalizar diferentes formatos de respuesta de APIs
    // return {
    //   nombres: datos.nombres || datos.name || datos.primer_nombre || '',
    //   apellidoPaterno: datos.apellido_paterno || datos.apellidoPaterno || datos.last_name || '',
    //   apellidoMaterno: datos.apellido_materno || datos.apellidoMaterno || datos.mother_last_name || ''
    // };
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Timeout consultando API RENIEC (6s)');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Formatea los datos de persona en nombre completo
 * @param {{nombres: string, apellidoPaterno: string, apellidoMaterno: string}} datos
 * @returns {string}
 */
export function formatearNombreCompleto(datos) {
  const partes = [
    datos.nombres?.trim() || '',
    datos.apellidoPaterno?.trim() || '',
    datos.apellidoMaterno?.trim() || ''
  ].filter(Boolean);
  
  return partes.join(' ');
}
