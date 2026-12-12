// Compresión de fotografías en el navegador antes de enviarlas o guardarlas en la cola.
// Un reporte offline lleva la foto en base64, así que debe pesar poco.

const LADO_MAXIMO_PX = 1280;
/** El servidor acepta hasta 900 000 caracteres; se deja margen. */
const MAXIMO_CARACTERES = 420_000;

export interface FotoComprimida {
  /** `data:image/jpeg;base64,...` */
  dataUrl: string;
  /** Solo la parte base64, sin prefijo (lo que pide /api/triaje-imagen). */
  base64: string;
  mimeType: 'image/jpeg';
}

export async function comprimirFoto(archivo: File): Promise<FotoComprimida> {
  const bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  try {
    const escala = Math.min(1, LADO_MAXIMO_PX / Math.max(bitmap.width, bitmap.height));
    let ancho = Math.max(1, Math.round(bitmap.width * escala));
    let alto = Math.max(1, Math.round(bitmap.height * escala));
    let dataUrl = '';

    for (let intento = 0; intento < 6; intento++) {
      const lienzo = document.createElement('canvas');
      lienzo.width = ancho;
      lienzo.height = alto;
      const ctx = lienzo.getContext('2d');
      if (!ctx) throw new Error('No se pudo procesar la imagen');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(bitmap, 0, 0, ancho, alto);

      const calidad = Math.max(0.4, 0.78 - intento * 0.08);
      dataUrl = lienzo.toDataURL('image/jpeg', calidad);
      if (dataUrl.length <= MAXIMO_CARACTERES) break;
      ancho = Math.round(ancho * 0.8);
      alto = Math.round(alto * 0.8);
    }

    if (dataUrl.length > MAXIMO_CARACTERES * 1.4) {
      throw new Error('La fotografía es demasiado pesada. Pruebe con otra.');
    }
    return { dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' };
  } finally {
    bitmap.close();
  }
}
