// Portal del Reportante - Ciudadano en campo
// Civic-Tech, modo claro, 100% responsivo. La sesión del DNI vive en localStorage
// (CLAVE_STORAGE_CIUDADANO) y solo el botón "Cambiar DNI" la borra: guardar una incidencia,
// limpiar el formulario o sincronizar la cola offline nunca sacan al ciudadano de su sesión.

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { AlertCircle, Camera, CheckCircle2, LoaderCircle, LocateFixed, User } from 'lucide-react';
import {
  ApiError,
  analizarImagen,
  consultarDni,
  obtenerMisReportes,
  type ConsultaDniRespuesta,
  type MiReporte,
} from '../api';
import { EVENTO_COLA, enviarReporte, listarPendientes, type ReporteEnCola, type ResultadoSincronizacion } from '../outbox';
import { DISTRITOS, type AnalisisTriaje, type Distrito, type NuevoReporte, type TipoIncidente } from '../types/dominio';
import { centroDeDistrito, dentroDelCorredor, detectarDistritoAutomatico } from '../lib/distritos';
import { GROSOR_TRAZO } from '../lib/iconos';
import { comprimirFoto, type FotoComprimida } from '../lib/imagen';
import { vistaDesdeCola, vistaDesdeServidor, type ReporteVista } from '../lib/misReportes';
import { generarUuid } from '../lib/uuid';
import { useConexion } from '../hooks/useConexion';
import { DetalleReporteCiudadano } from './DetalleReporteCiudadano';
import { IndicadorConexion } from './IndicadorConexion';
import { ListaMisReportes } from './ListaMisReportes';
import { MiniMapaUbicacion } from './MiniMapaUbicacion';
import { ModalAviso, type AccionAviso, type TipoAviso } from './ModalAviso';

const CLAVE_STORAGE_CIUDADANO = 'infraalerta_ciudadano_v1';
const LIMITE_POR_DEFECTO = 4;

type FuenteDni = ConsultaDniRespuesta['fuente'];
type CuotaDni = ConsultaDniRespuesta['cuota'];

interface CiudadanoGuardado {
  dni: string;
  nombreCompleto: string | null;
  fuente: FuenteDni;
  /** Nombre escrito a mano cuando RENIEC no pudo verificar el DNI. */
  nombreManual?: string;
}

interface DatosIdentificacion {
  dni: string;
  nombreCompleto: string | null;
  fuente: FuenteDni;
  /** `null` = aún no se pudo consultar (sin conexión). */
  cuota: CuotaDni | null;
}

interface DatosReporte {
  foto: FotoComprimida | null;
  analisis: AnalisisTriaje | null;
  tipoInfraestructura: TipoIncidente | null;
  gpsLat: number | null;
  gpsLon: number | null;
  distrito: Distrito;
  puntoReferencia: string;
  descripcion: string;
}

const REPORTE_VACIO: DatosReporte = {
  foto: null,
  analisis: null,
  tipoInfraestructura: null,
  gpsLat: null,
  gpsLon: null,
  distrito: 'Lambayeque',
  puntoReferencia: '',
  descripcion: '',
};

interface AvisoEstado {
  tipo: TipoAviso;
  titulo: string;
  mensaje: ReactNode;
  acciones?: AccionAviso[];
}

type PasoActivo = 'identificacion' | 'reporte';
type VistaActual = 'formulario' | 'mis-reportes';

const OPCIONES_TIPO: { valor: TipoIncidente; etiqueta: string }[] = [
  { valor: 'VIA', etiqueta: 'Vía / Pista' },
  { valor: 'PUENTE', etiqueta: 'Puente' },
  { valor: 'DRENAJE', etiqueta: 'Drenaje / Alcantarillado' },
  { valor: 'RED_ELECTRICA', etiqueta: 'Red Eléctrica / Poste' },
  { valor: 'AGUA_POTABLE', etiqueta: 'Agua Potable / Tubería' },
  { valor: 'ESTABLECIMIENTO_PUBLICO', etiqueta: 'Establecimiento Público' },
];

// ───────── Sesión del DNI (localStorage) ─────────

function leerCiudadano(): CiudadanoGuardado | null {
  try {
    const crudo = localStorage.getItem(CLAVE_STORAGE_CIUDADANO);
    if (!crudo) return null;
    const d = JSON.parse(crudo) as Partial<CiudadanoGuardado>;
    if (typeof d.dni !== 'string' || !/^\d{8}$/.test(d.dni)) return null;
    return {
      dni: d.dni,
      nombreCompleto: d.nombreCompleto ?? null,
      fuente: d.fuente ?? 'VERIFICACION_MANUAL',
      nombreManual: d.nombreManual,
    };
  } catch {
    return null;
  }
}

function guardarCiudadano(datos: CiudadanoGuardado) {
  try {
    localStorage.setItem(CLAVE_STORAGE_CIUDADANO, JSON.stringify(datos));
  } catch (err) {
    console.warn('No se pudo guardar la sesión del ciudadano:', err);
  }
}

// ───────── Mensajes ─────────

const textoError = (e: unknown): string =>
  e instanceof ApiError
    ? e.status === 0
      ? 'sin conexión con el servidor'
      : e.message
    : e instanceof Error
      ? e.message
      : 'error desconocido';

/** Traduce el error de POST /api/incidentes a un aviso legible. */
function describirErrorEnvio(error: unknown): { titulo: string; mensaje: ReactNode } {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return { titulo: 'Límite diario alcanzado', mensaje: 'Máximo 4 reportes cada 24 horas por DNI. Intenta nuevamente más tarde.' };
    }
    if (error.status === 422) {
      return {
        titulo: 'Fotografía rechazada',
        mensaje: 'La fotografía no corresponde a infraestructura dañada. Intenta con otra imagen.',
      };
    }
    if (error.status === 413) {
      return { titulo: 'Fotografía demasiado pesada', mensaje: 'Intenta con otra fotografía.' };
    }
    if (error.status === 400) {
      const detalles = error.detalles;
      if (Array.isArray(detalles) && detalles.length > 0) {
        return {
          titulo: 'El servidor rechazó los datos',
          mensaje: (
            <ul className="list-disc space-y-1 pl-5">
              {detalles.map((d: { campo?: string; problema?: string }, i) => (
                <li key={i}>
                  <span className="num">{d.campo ?? 'dato'}</span>: {d.problema ?? 'valor no válido'}
                </li>
              ))}
            </ul>
          ),
        };
      }
      return {
        titulo: 'No se pudo guardar el reporte',
        mensaje: typeof detalles === 'string' ? `${error.message}. ${detalles}` : error.message,
      };
    }
    return { titulo: 'No se pudo guardar el reporte', mensaje: error.message };
  }
  return { titulo: 'No se pudo guardar el reporte', mensaje: 'Ocurrió un error inesperado. Intenta nuevamente.' };
}

function Requerido() {
  return (
    <span className="text-critico" aria-hidden="true">
      {' '}
      *
    </span>
  );
}

export function PortalReportante() {
  const [identificacion, setIdentificacion] = useState<DatosIdentificacion | null>(null);
  const [dniInput, setDniInput] = useState('');
  const [nombreManual, setNombreManual] = useState('');
  const [cargandoDni, setCargandoDni] = useState(false);
  const [errorDni, setErrorDni] = useState<string | null>(null);

  const [pasoActivo, setPasoActivo] = useState<PasoActivo>('identificacion');
  const [vistaActual, setVistaActual] = useState<VistaActual>('formulario');

  const [reporte, setReporte] = useState<DatosReporte>(REPORTE_VACIO);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [cargandoTriaje, setCargandoTriaje] = useState(false);
  const [notaAnalisis, setNotaAnalisis] = useState<string | null>(null);
  const [ubicando, setUbicando] = useState(false);
  const [detectando, setDetectando] = useState(false);
  const [centroDistrito, setCentroDistrito] = useState<[number, number] | null>(null);
  const [enviandoReporte, setEnviandoReporte] = useState(false);

  const [misReportes, setMisReportes] = useState<MiReporte[]>([]);
  const [cargandoMisReportes, setCargandoMisReportes] = useState(false);
  const [errorMisReportes, setErrorMisReportes] = useState<string | null>(null);
  const [cola, setCola] = useState<ReporteEnCola[]>([]);
  const [seleccionado, setSeleccionado] = useState<ReporteVista | null>(null);

  const [aviso, setAviso] = useState<AvisoEstado | null>(null);
  const [bannerSync, setBannerSync] = useState<string | null>(null);

  const reporteRef = useRef(reporte);
  reporteRef.current = reporte;
  const identificacionRef = useRef(identificacion);
  identificacionRef.current = identificacion;
  /** Cada operación asíncrona que puede quedar obsoleta lleva un número; solo la última aplica su resultado. */
  const idCarga = useRef(0);
  const idAnalisis = useRef(0);
  const idDeteccion = useRef(0);
  const tipoManual = useRef(false);
  const referenciaManual = useRef(false);
  const pestanas = useRef<Record<VistaActual, HTMLButtonElement | null>>({ formulario: null, 'mis-reportes': null });

  const cerrarAviso = useCallback(() => setAviso(null), []);

  // ───────── Datos del ciudadano: historial + cuota ─────────

  /** Consulta "Mis Reportes" y la cuota. Cada una actualiza la pantalla en cuanto responde. */
  const recargarDatos = useCallback(async (dni: string) => {
    const id = ++idCarga.current;
    setCargandoMisReportes(true);
    setErrorMisReportes(null);

    const historial = obtenerMisReportes(dni).then(
      (reportes) => {
        if (id === idCarga.current) setMisReportes(reportes);
      },
      (e: unknown) => {
        if (id === idCarga.current) setErrorMisReportes(textoError(e));
      },
    );

    const cuota = consultarDni(dni).then(
      (r) => {
        if (id !== idCarga.current) return;
        setIdentificacion((prev) =>
          prev && prev.dni === dni
            ? {
                ...prev,
                nombreCompleto: r.nombreCompleto ?? prev.nombreCompleto,
                fuente: r.nombreCompleto ? r.fuente : prev.fuente,
                cuota: r.cuota,
              }
            : prev,
        );
      },
      () => {
        /* sin red: se conserva la última cuota conocida */
      },
    );

    await historial;
    if (id === idCarga.current) setCargandoMisReportes(false);
    await cuota;
  }, []);

  // ───────── Cola offline y sincronización ─────────

  const alSincronizar = (r: ResultadoSincronizacion) => {
    const actual = identificacionRef.current;
    if (actual) void recargarDatos(actual.dni);
    if (r.enviados > 0) setBannerSync(`${r.enviados} incidencia(s) sincronizada(s) con el servidor`);
    if (r.rechazados > 0) {
      setAviso({
        tipo: 'advertencia',
        titulo: 'Reportes descartados',
        mensaje: `${r.rechazados} reporte(s) guardados sin conexión fueron rechazados por el servidor (datos o fotografía no válidos) y se descartaron.`,
      });
    }
  };
  // Sincroniza al montar con red, al volver la conexión ("online") y cada 30 s mientras haya cola.
  const conexion = useConexion(alSincronizar);

  const dniActivo = identificacion?.dni;
  useEffect(() => {
    if (!dniActivo) {
      setCola([]);
      return;
    }
    let vigente = true;
    const refrescar = () => {
      void listarPendientes(dniActivo).then((lista) => {
        if (vigente) setCola(lista);
      });
    };
    refrescar();
    window.addEventListener(EVENTO_COLA, refrescar);
    return () => {
      vigente = false;
      window.removeEventListener(EVENTO_COLA, refrescar);
    };
  }, [dniActivo]);

  useEffect(() => {
    if (!bannerSync) return;
    const t = window.setTimeout(() => setBannerSync(null), 6000);
    return () => window.clearTimeout(t);
  }, [bannerSync]);

  // ───────── Sesión: restaurar y mantener ─────────

  useEffect(() => {
    const guardado = leerCiudadano();
    if (!guardado) return;
    setDniInput(guardado.dni);
    setNombreManual(guardado.nombreManual ?? '');
    setIdentificacion({ dni: guardado.dni, nombreCompleto: guardado.nombreCompleto, fuente: guardado.fuente, cuota: null });
    // Con el nombre conocido se entra directo al portal; si falta, se pide en el paso de identificación.
    if (guardado.nombreCompleto || guardado.nombreManual) setPasoActivo('reporte');
    void recargarDatos(guardado.dni);
  }, [recargarDatos]);

  // La clave solo se escribe aquí y solo se borra en cambiarDni().
  useEffect(() => {
    if (!identificacion) return;
    guardarCiudadano({
      dni: identificacion.dni,
      nombreCompleto: identificacion.nombreCompleto,
      fuente: identificacion.fuente,
      nombreManual: nombreManual.trim() || undefined,
    });
  }, [identificacion, nombreManual]);

  const validarDni = useCallback(
    async (dni: string) => {
      setCargandoDni(true);
      setErrorDni(null);
      try {
        const r = await consultarDni(dni);
        setIdentificacion({ dni: r.dni, nombreCompleto: r.nombreCompleto, fuente: r.fuente, cuota: r.cuota });
        void recargarDatos(r.dni);
        if (r.nombreCompleto) {
          // Aun con la cuota agotada se entra: el ciudadano puede consultar sus reportes.
          setPasoActivo('reporte');
          setVistaActual(r.cuota.restantes24h > 0 ? 'formulario' : 'mis-reportes');
        } else {
          setNombreManual('');
        }
      } catch (error) {
        console.error('Error validando DNI:', error);
        if (error instanceof ApiError && error.status === 0) {
          // Sin conexión: se continúa con verificación manual y la cuota se confirma al volver la red.
          setIdentificacion({ dni, nombreCompleto: null, fuente: 'VERIFICACION_MANUAL', cuota: null });
          setNombreManual('');
        } else if (error instanceof ApiError && error.status === 404) {
          setErrorDni('DNI no encontrado en los registros de RENIEC');
        } else {
          setErrorDni(textoError(error));
        }
      } finally {
        setCargandoDni(false);
      }
    },
    [recargarDatos],
  );

  // ───────── Formulario ─────────

  /** Vacía solo los campos del formulario. No toca la sesión del DNI. */
  const limpiarFormulario = useCallback(() => {
    idAnalisis.current++;
    idDeteccion.current++;
    tipoManual.current = false;
    referenciaManual.current = false;
    setReporte(REPORTE_VACIO);
    setProcesandoFoto(false);
    setCargandoTriaje(false);
    setNotaAnalisis(null);
    setDetectando(false);
    setCentroDistrito(null);
  }, []);

  /** Única acción que cierra la identidad guardada. */
  const cambiarDni = () => {
    idCarga.current++;
    limpiarFormulario();
    setIdentificacion(null);
    setDniInput('');
    setNombreManual('');
    setErrorDni(null);
    setPasoActivo('identificacion');
    setVistaActual('formulario');
    setMisReportes([]);
    setErrorMisReportes(null);
    setCargandoMisReportes(false);
    setSeleccionado(null);
    try {
      localStorage.removeItem(CLAVE_STORAGE_CIUDADANO);
    } catch (err) {
      console.warn('No se pudo borrar la sesión del ciudadano:', err);
    }
  };

  const restantesEfectivos = identificacion?.cuota
    ? Math.max(0, identificacion.cuota.restantes24h - cola.length)
    : null;
  const limite = identificacion?.cuota?.limite24h ?? LIMITE_POR_DEFECTO;
  const sinCupo = restantesEfectivos !== null && restantesEfectivos <= 0;

  const cambiarVista = (vista: VistaActual) => {
    setVistaActual(vista);
    if (vista === 'mis-reportes' && identificacion) void recargarDatos(identificacion.dni);
  };

  const alTeclearPestanas = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const siguiente: VistaActual = vistaActual === 'formulario' ? 'mis-reportes' : 'formulario';
    cambiarVista(siguiente);
    pestanas.current[siguiente]?.focus();
  };

  const continuarAlFormulario = () => {
    if (!identificacion) return;
    if (!identificacion.nombreCompleto && !nombreManual.trim()) {
      setErrorDni('Ingresa tu nombre completo para continuar');
      return;
    }
    setErrorDni(null);
    setPasoActivo('reporte');
    setVistaActual(sinCupo ? 'mis-reportes' : 'formulario');
    void recargarDatos(identificacion.dni);
  };

  const analizarFoto = async (foto: FotoComprimida, dni: string) => {
    const id = ++idAnalisis.current;
    setCargandoTriaje(true);
    setNotaAnalisis(null);
    try {
      const actual = reporteRef.current;
      const analisis = await analizarImagen({
        imagenBase64: foto.base64,
        mimeType: foto.mimeType,
        descripcionOpcional: actual.descripcion,
        distrito: actual.distrito,
        dniReportante: dni,
      });
      if (id !== idAnalisis.current) return;

      if (analisis.esInfraestructuraValida === false) {
        setReporte((prev) => ({ ...prev, foto: null, analisis: null }));
        setAviso({
          tipo: 'error',
          titulo: 'Fotografía rechazada',
          mensaje: analisis.motivoRechazo || 'La imagen no corresponde a infraestructura dañada. Por favor toma otra foto.',
        });
        return;
      }

      setReporte((prev) => ({
        ...prev,
        analisis,
        // La IA propone el tipo, pero no pisa una elección manual.
        tipoInfraestructura: tipoManual.current ? prev.tipoInfraestructura : (analisis.tipoInfraestructura ?? prev.tipoInfraestructura),
      }));
    } catch (error) {
      if (id !== idAnalisis.current) return;
      console.error('Error al analizar imagen:', error);
      if (error instanceof ApiError && error.status === 429) {
        setReporte((prev) => ({ ...prev, foto: null, analisis: null }));
        setAviso({
          tipo: 'error',
          titulo: 'Límite de reportes alcanzado',
          mensaje: 'Has alcanzado el límite de reportes por hoy. Podrás registrar otra incidencia mañana.',
        });
        void recargarDatos(dni);
      } else if (error instanceof ApiError && error.status === 0) {
        setNotaAnalisis('Sin conexión: el análisis se hará en el servidor cuando se sincronice el reporte. Elige el tipo de infraestructura manualmente.');
      } else {
        setNotaAnalisis('No se pudo analizar la fotografía. Puedes guardar el reporte igualmente: el servidor la analizará.');
      }
    } finally {
      if (id === idAnalisis.current) setCargandoTriaje(false);
    }
  };

  const manejarCambioFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir la misma foto
    if (!archivo || !identificacion) return;

    if (!archivo.type.startsWith('image/')) {
      setAviso({ tipo: 'error', titulo: 'Archivo no válido', mensaje: 'Selecciona una imagen (JPG, PNG o similar).' });
      return;
    }

    idAnalisis.current++; // descarta el análisis de la foto anterior
    setProcesandoFoto(true);
    setNotaAnalisis(null);
    try {
      const foto = await comprimirFoto(archivo);
      setReporte((prev) => ({
        ...prev,
        foto,
        analisis: null,
        tipoInfraestructura: tipoManual.current ? prev.tipoInfraestructura : null,
      }));
      if (navigator.onLine) void analizarFoto(foto, identificacion.dni);
      else setNotaAnalisis('Sin conexión: el análisis se hará en el servidor cuando se sincronice el reporte. Elige el tipo de infraestructura manualmente.');
    } catch (error) {
      setAviso({
        tipo: 'error',
        titulo: 'No se pudo procesar la fotografía',
        mensaje: error instanceof Error ? error.message : 'Intenta con otra imagen.',
      });
    } finally {
      setProcesandoFoto(false);
    }
  };

  /** Fija la ubicación (GPS, clic o arrastre) y deriva el distrito y el punto de referencia. */
  const fijarUbicacion = useCallback((lat: number, lon: number) => {
    setReporte((prev) => ({ ...prev, gpsLat: lat, gpsLon: lon }));
    const id = ++idDeteccion.current;
    setDetectando(true);
    detectarDistritoAutomatico(lat, lon)
      .then((d) => {
        if (id !== idDeteccion.current) return;
        setReporte((prev) => ({
          ...prev,
          distrito: d.distrito,
          // Solo se autocompleta si el ciudadano no escribió su propia referencia.
          puntoReferencia: !referenciaManual.current && d.referenciaSugerida ? d.referenciaSugerida : prev.puntoReferencia,
        }));
      })
      .catch((err) => console.warn('Error detectando distrito:', err))
      .finally(() => {
        if (id === idDeteccion.current) setDetectando(false);
      });
  }, []);

  const obtenerUbicacionGPS = () => {
    if (!('geolocation' in navigator)) {
      setAviso({
        tipo: 'error',
        titulo: 'Ubicación no disponible',
        mensaje: 'Tu navegador no soporta geolocalización. Toca el mapa para marcar el punto del daño.',
      });
      return;
    }
    setUbicando(true);
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        setUbicando(false);
        fijarUbicacion(posicion.coords.latitude, posicion.coords.longitude);
      },
      (error) => {
        setUbicando(false);
        console.error('Error obteniendo ubicación:', error);
        setAviso({
          tipo: 'error',
          titulo: 'No se pudo obtener tu ubicación',
          mensaje:
            error.code === error.PERMISSION_DENIED
              ? 'El permiso de ubicación fue denegado. Toca el mapa para marcar el punto del daño.'
              : 'No se pudo obtener tu ubicación (requiere HTTPS o localhost). Toca el mapa para marcar el punto del daño.',
        });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  };

  const enviarReporteFinal = async () => {
    const ident = identificacion;
    const { foto, tipoInfraestructura, gpsLat, gpsLon, analisis } = reporte;
    if (!ident || !foto || !tipoInfraestructura || gpsLat === null || gpsLon === null) return;

    const nombre = ident.nombreCompleto || nombreManual.trim() || 'Anónimo';
    // El servidor valida el triaje con Zod: solo se envía cuando está completo; si no, lo calcula él.
    const triajeCompleto =
      analisis && analisis.severidad && analisis.tituloSugerido && analisis.diagnosticoTecnico ? analisis : null;

    const nuevoReporte: NuevoReporte = {
      clientId: generarUuid(),
      tipoInfraestructura,
      distrito: reporte.distrito,
      descripcion: reporte.descripcion.trim(),
      gpsLat,
      gpsLon,
      direccionReferencia: reporte.puntoReferencia.trim(),
      fotoUrl: foto.dataUrl,
      reportadoPor: nombre,
      dniReportante: ident.dni,
      nombreReportante: nombre,
      ...(triajeCompleto
        ? {
            triajeDiagnostico: {
              severidad: triajeCompleto.severidad,
              tituloSugerido: triajeCompleto.tituloSugerido,
              diagnosticoTecnico: triajeCompleto.diagnosticoTecnico,
              maquinariaSugerida: triajeCompleto.maquinariaSugerida ?? [],
              materialesSugeridos: triajeCompleto.materialesSugeridos ?? [],
              costoEstimadoSoles: triajeCompleto.costoEstimadoSoles ?? 0,
              cuadrillasRequeridas: triajeCompleto.cuadrillasRequeridas ?? 1,
              poblacionAfectadaEstimada: triajeCompleto.poblacionAfectadaEstimada ?? 0,
              riesgoColapso: triajeCompleto.riesgoColapso ?? undefined,
              confianza: triajeCompleto.confianza ?? undefined,
              modoAnalisis: triajeCompleto.modoAnalisis,
            },
          }
        : {}),
    };

    setEnviandoReporte(true);
    try {
      const resultado = await enviarReporte(nuevoReporte);
      limpiarFormulario(); // vacía el formulario; el DNI sigue activo para registrar otra incidencia

      const acciones: AccionAviso[] = [
        { texto: 'Registrar otra incidencia', onClick: cerrarAviso, variante: 'secundaria' },
        {
          texto: 'Ver Mis Reportes',
          variante: 'primaria',
          onClick: () => {
            cerrarAviso();
            cambiarVista('mis-reportes');
          },
        },
      ];

      if (resultado.estado === 'enviado') {
        void recargarDatos(ident.dni); // historial y cuota al día
        const { codigoExpediente, fusionado, repetido, incidente } = resultado.respuesta;
        setAviso({
          tipo: 'exito',
          titulo: repetido ? 'Reporte ya registrado' : 'Reporte registrado',
          mensaje: (
            <div className="space-y-2">
              <p>
                {repetido
                  ? 'Este reporte ya estaba registrado; no se duplicó.'
                  : fusionado
                    ? `Tu reporte se vinculó al expediente existente ${codigoExpediente} (ya había un daño similar a menos de 50 m) y aumentó su prioridad. Ahora suma ${incidente.numeroReportes} reportes fusionados.`
                    : 'Tu reporte fue registrado y será evaluado por el equipo técnico municipal.'}
              </p>
              <p>
                Código de seguimiento: <span className="num font-bold text-tinta">{codigoExpediente}</span>
              </p>
            </div>
          ),
          acciones,
        });
      } else {
        void listarPendientes(ident.dni).then(setCola);
        setAviso({
          tipo: 'info',
          titulo: 'Reporte guardado',
          mensaje: 'Reporte guardado sin conexión. Se enviará automáticamente cuando vuelva la red.',
          acciones,
        });
      }
    } catch (error) {
      console.error('Error enviando reporte:', error);
      const { titulo, mensaje } = describirErrorEnvio(error);
      setAviso({ tipo: 'error', titulo, mensaje });
      if (error instanceof ApiError && error.status === 429) void recargarDatos(ident.dni);
    } finally {
      setEnviandoReporte(false);
    }
  };

  // ───────── Derivados para el render ─────────

  const enLinea = conexion.enLinea;
  const nombreReportante = identificacion ? identificacion.nombreCompleto || nombreManual.trim() : '';
  const { gpsLat, gpsLon } = reporte;
  const hayUbicacion = gpsLat !== null && gpsLon !== null;
  const fueraDelCorredor = hayUbicacion && !dentroDelCorredor(gpsLat, gpsLon);
  const puedeGuardar =
    !!reporte.foto &&
    !!reporte.tipoInfraestructura &&
    hayUbicacion &&
    !fueraDelCorredor &&
    !sinCupo &&
    !enviandoReporte &&
    !procesandoFoto &&
    !cargandoTriaje;

  const vistasPendientes = cola.map(vistaDesdeCola);
  const vistasEnviadas = misReportes.map(vistaDesdeServidor);
  const totalReportes = vistasPendientes.length + vistasEnviadas.length;
  // Si el historial se actualiza con el detalle abierto, se muestra el estado más reciente.
  const detalle =
    seleccionado && !seleccionado.pendiente
      ? vistaDesdeServidor(misReportes.find((r) => r.id === seleccionado.id) ?? seleccionado)
      : seleccionado;

  const cuotaTexto = identificacion?.cuota ? `Cuota: ${restantesEfectivos} de ${limite}` : 'Cuota: sin verificar';

  // ───────── Render ─────────

  return (
    <div className="h-dvh flex flex-col bg-lienzo overflow-hidden">
      <header className="shrink-0 border-b border-borde bg-superficie">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-3 px-4 py-2">
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-[15px] font-bold">Portal del Reportante</h1>
            <p className="truncate text-xs text-tinta-2">DagCol · Corredor Lambayeque – Jayanca</p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            <IndicadorConexion
              enLinea={enLinea}
              pendientes={conexion.pendientes}
              sincronizando={conexion.sincronizando}
              onSincronizar={() => void conexion.sincronizar()}
            />
            <a href="/coordinador" className="whitespace-nowrap text-sm font-semibold text-infra hover:underline">
              Acceso Coordinador
            </a>
          </div>
        </div>
      </header>

      {bannerSync && (
        <div role="status" className="shrink-0 border-b border-aprobado bg-superficie">
          <p className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-2 text-sm">
            <CheckCircle2 size={18} strokeWidth={GROSOR_TRAZO} className="shrink-0 text-aprobado" aria-hidden="true" />
            {bannerSync}
          </p>
        </div>
      )}

      {pasoActivo === 'identificacion' ? (
        // ───────── Paso 1: identificación por DNI ─────────
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:py-8">
          <div className="mx-auto max-w-2xl rounded-md border border-borde bg-superficie p-5 sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <User className="shrink-0 text-infra" size={28} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
              <h2 className="text-[20px] font-semibold leading-tight sm:text-[28px] sm:font-bold">Identificación del Reportante</h2>
            </div>

            <p className="mb-6 text-tinta-2">
              Para registrar un daño en infraestructura, necesitamos verificar tu identidad. Ingresa tu DNI de 8 dígitos para
              continuar.
            </p>

            <div className="mb-6">
              <label htmlFor="portal-dni" className="mb-1.5 block text-sm font-semibold">
                DNI Peruano
                <Requerido />
              </label>
              <input
                id="portal-dni"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                autoComplete="off"
                value={dniInput}
                onChange={(e) => {
                  const valor = e.target.value.replace(/\D/g, '').slice(0, 8);
                  setDniInput(valor);
                  setErrorDni(null);
                  if (valor.length === 8) void validarDni(valor);
                }}
                disabled={cargandoDni || !!identificacion}
                className="campo num text-lg"
                placeholder="12345678"
                aria-invalid={!!errorDni}
              />

              {cargandoDni && (
                <p role="status" className="mt-2 flex items-center gap-2 text-sm text-tinta-2">
                  <LoaderCircle size={16} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
                  Verificando DNI…
                </p>
              )}

              {errorDni && (
                <p role="alert" className="mt-2 flex items-center gap-2 text-sm font-semibold text-critico">
                  <AlertCircle size={16} strokeWidth={GROSOR_TRAZO} className="shrink-0" aria-hidden="true" />
                  {errorDni}
                </p>
              )}
            </div>

            {identificacion && (
              <div className="rounded-md border border-aprobado p-4">
                <div className="mb-4 flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 shrink-0 text-aprobado" size={20} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">DNI Verificado</p>

                    {identificacion.nombreCompleto ? (
                      <>
                        <p className="mt-1 text-sm">{identificacion.nombreCompleto}</p>
                        <p className="mt-0.5 text-xs text-tinta-2">
                          {identificacion.fuente === 'API_RENIEC' && 'Identidad verificada (RENIEC)'}
                          {identificacion.fuente === 'CACHE_BD' && 'Identidad verificada (caché)'}
                        </p>
                      </>
                    ) : (
                      <div className="mt-3">
                        <label htmlFor="portal-nombre" className="mb-1.5 block text-sm font-semibold">
                          Ingresa tu nombre completo
                          <Requerido />
                        </label>
                        <input
                          id="portal-nombre"
                          type="text"
                          value={nombreManual}
                          onChange={(e) => {
                            setNombreManual(e.target.value);
                            setErrorDni(null);
                          }}
                          className="campo"
                          placeholder="Nombres y Apellidos"
                          autoComplete="name"
                        />
                        <p className="mt-2 flex items-center gap-1.5 text-xs text-tinta-2">
                          <AlertCircle size={14} strokeWidth={GROSOR_TRAZO} className="shrink-0 text-medio" aria-hidden="true" />
                          Verificación manual: no se pudo consultar RENIEC.
                        </p>
                      </div>
                    )}

                    <p className="num mt-2 text-xs text-tinta-2">
                      DNI: {identificacion.dni} · {cuotaTexto}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={cambiarDni}
                    className="h-11 rounded-md border border-borde px-5 text-sm font-semibold hover:bg-lienzo"
                  >
                    Cambiar DNI
                  </button>
                  <button
                    type="button"
                    onClick={continuarAlFormulario}
                    disabled={!identificacion.nombreCompleto && !nombreManual.trim()}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-infra px-6 text-sm font-semibold text-white hover:brightness-90 disabled:bg-inhabilitado disabled:hover:brightness-100"
                  >
                    <CheckCircle2 size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                    Guardar e Iniciar Incidencia
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      ) : (
        // ───────── Paso 2: portal del ciudadano ─────────
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {identificacion && (
            <div className="shrink-0 border-b border-borde bg-superficie">
              <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <CheckCircle2 className="shrink-0 text-aprobado" size={20} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{nombreReportante}</p>
                    <p className="num text-xs text-tinta-2">
                      DNI: {identificacion.dni} · {cuotaTexto}
                      {cola.length > 0 && ` · ${cola.length} pendiente(s)`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={cambiarDni}
                  className="h-9 rounded-md border border-borde px-3 text-sm font-semibold hover:bg-lienzo"
                >
                  Cambiar DNI
                </button>
              </div>
            </div>
          )}

          <main className="flex-1 overflow-y-auto px-4 py-5 sm:py-8">
            <div className="mx-auto max-w-4xl">
              <div role="tablist" aria-label="Secciones del portal" onKeyDown={alTeclearPestanas} className="mb-5 flex gap-1 border-b border-borde">
                {(['formulario', 'mis-reportes'] as const).map((vista) => {
                  const activa = vistaActual === vista;
                  return (
                    <button
                      key={vista}
                      type="button"
                      role="tab"
                      id={`pestana-${vista}`}
                      ref={(el) => {
                        pestanas.current[vista] = el;
                      }}
                      aria-selected={activa}
                      aria-controls="panel-portal"
                      tabIndex={activa ? 0 : -1}
                      onClick={() => cambiarVista(vista)}
                      className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${
                        activa ? 'border-infra text-infra' : 'border-transparent text-tinta-2 hover:text-tinta'
                      }`}
                    >
                      {vista === 'formulario' ? 'Registrar Incidencia' : 'Mis Reportes'}
                      {vista === 'mis-reportes' && totalReportes > 0 && (
                        <span className="num rounded-md border border-borde px-1.5 text-xs">{totalReportes}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div id="panel-portal" role="tabpanel" aria-labelledby={`pestana-${vistaActual}`}>
                {vistaActual === 'formulario' ? (
                  <div className="rounded-md border border-borde bg-superficie p-4 sm:p-8">
                    <div className="mb-6 flex items-center gap-3">
                      <Camera className="shrink-0 text-infra" size={28} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                      <h2 className="text-[20px] font-semibold leading-tight">Registro de Incidencia</h2>
                    </div>

                    {sinCupo && (
                      <div role="alert" className="mb-6 flex items-start gap-2.5 rounded-md border border-medio p-3 text-sm">
                        <AlertCircle size={18} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-medio" aria-hidden="true" />
                        <p>
                          Alcanzaste el límite de {limite} reportes en 24 horas
                          {cola.length > 0 ? ' (incluidos los pendientes de envío)' : ''}. Podrás registrar otra incidencia
                          cuando se libere un cupo. Mientras tanto, revisa el seguimiento en Mis Reportes.
                        </p>
                      </div>
                    )}

                    <fieldset disabled={sinCupo} className="min-w-0 space-y-8">
                      {/* Fotografía */}
                      <div>
                        <span className="mb-1.5 block text-sm font-semibold">
                          Fotografía del Daño
                          <Requerido />
                        </span>

                        {reporte.foto ? (
                          <div className="relative">
                            <img
                              src={reporte.foto.dataUrl}
                              alt="Vista previa de la fotografía del daño"
                              className="max-h-80 w-full rounded-md border border-borde object-cover"
                            />
                            {cargandoTriaje && (
                              <div
                                role="status"
                                className="absolute inset-0 grid place-items-center rounded-md bg-[rgba(15,23,42,0.5)]"
                              >
                                <div className="flex items-center gap-2 rounded-md bg-superficie px-4 py-3 text-sm">
                                  <LoaderCircle size={20} strokeWidth={GROSOR_TRAZO} className="animate-spin text-infra" aria-hidden="true" />
                                  Analizando imagen…
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-md border border-dashed border-borde p-6 text-center">
                            <Camera className="mx-auto mb-3 text-tinta-2" size={40} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                            <p className="text-sm text-tinta-2">Toma o sube una foto clara del daño en la infraestructura</p>
                          </div>
                        )}

                        <label className="mt-2 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-borde text-sm font-semibold hover:bg-lienzo has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-infra">
                          {procesandoFoto ? (
                            <LoaderCircle size={18} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
                          ) : (
                            <Camera size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                          )}
                          {procesandoFoto ? 'Procesando fotografía…' : reporte.foto ? 'Cambiar fotografía' : 'Seleccionar foto'}
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="sr-only"
                            disabled={procesandoFoto}
                            onChange={(e) => void manejarCambioFoto(e)}
                          />
                        </label>

                        {notaAnalisis && !cargandoTriaje && (
                          <p role="status" className="mt-2 flex items-start gap-2 text-xs text-tinta-2">
                            <AlertCircle size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-medio" aria-hidden="true" />
                            {notaAnalisis}
                          </p>
                        )}

                        {reporte.analisis && !cargandoTriaje && (
                          <div className="mt-4 rounded-md border border-borde p-4" aria-live="polite">
                            <h3 className="mb-3 text-sm font-semibold">Análisis preliminar de la imagen</h3>

                            {reporte.analisis.tituloSugerido && (
                              <p className="mb-2 text-sm font-semibold">{reporte.analisis.tituloSugerido}</p>
                            )}
                            {reporte.analisis.diagnosticoTecnico && (
                              <p className="mb-3 text-sm leading-relaxed text-tinta-2">{reporte.analisis.diagnosticoTecnico}</p>
                            )}

                            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                              {reporte.analisis.severidad != null && (
                                <div>
                                  <dt className="text-tinta-2">Severidad</dt>
                                  <dd className="num font-bold">{reporte.analisis.severidad}/5</dd>
                                </div>
                              )}
                              {reporte.analisis.riesgoColapso && (
                                <div>
                                  <dt className="text-tinta-2">Riesgo de colapso</dt>
                                  <dd className="font-bold">{reporte.analisis.riesgoColapso}</dd>
                                </div>
                              )}
                              {reporte.analisis.tipoInfraestructura && (
                                <div>
                                  <dt className="text-tinta-2">Tipo detectado</dt>
                                  <dd className="num font-bold">{reporte.analisis.tipoInfraestructura}</dd>
                                </div>
                              )}
                            </dl>
                          </div>
                        )}
                      </div>

                      {/* Tipo de infraestructura */}
                      <div>
                        <label htmlFor="portal-tipo" className="mb-1.5 block text-sm font-semibold">
                          Tipo de Infraestructura
                          <Requerido />
                        </label>
                        <select
                          id="portal-tipo"
                          value={reporte.tipoInfraestructura ?? ''}
                          onChange={(e) => {
                            tipoManual.current = e.target.value !== '';
                            setReporte((prev) => ({ ...prev, tipoInfraestructura: (e.target.value || null) as TipoIncidente | null }));
                          }}
                          className="campo"
                          disabled={!reporte.foto}
                        >
                          <option value="">Selecciona el tipo</option>
                          {OPCIONES_TIPO.map((o) => (
                            <option key={o.valor} value={o.valor}>
                              {o.etiqueta}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Ubicación */}
                      <fieldset className="min-w-0">
                        <legend className="mb-1.5 text-sm font-semibold">
                          Ubicación del Daño
                          <Requerido />
                        </legend>

                        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label htmlFor="portal-distrito" className="mb-1.5 block text-xs text-tinta-2">
                              Distrito
                              {detectando && <span className="ml-2 text-tinta-2">detectando…</span>}
                            </label>
                            <select
                              id="portal-distrito"
                              value={reporte.distrito}
                              onChange={(e) => {
                                const distrito = e.target.value as Distrito;
                                setReporte((prev) => ({ ...prev, distrito }));
                                setCentroDistrito(centroDeDistrito(distrito));
                              }}
                              className="campo"
                            >
                              {DISTRITOS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label htmlFor="portal-referencia" className="mb-1.5 block text-xs text-tinta-2">
                              Punto de Referencia
                            </label>
                            <input
                              id="portal-referencia"
                              type="text"
                              maxLength={200}
                              value={reporte.puntoReferencia}
                              onChange={(e) => {
                                // Si se vacía, vuelve a autocompletarse con el siguiente punto del mapa.
                                referenciaManual.current = e.target.value.trim() !== '';
                                setReporte((prev) => ({ ...prev, puntoReferencia: e.target.value }));
                              }}
                              className="campo"
                              placeholder="Ej: Cerca al mercado"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={obtenerUbicacionGPS}
                          disabled={ubicando}
                          className="mb-3 flex h-10 items-center gap-2 rounded-md border border-borde px-4 text-sm font-semibold hover:bg-lienzo disabled:text-tinta-2"
                        >
                          {ubicando ? (
                            <LoaderCircle size={16} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
                          ) : (
                            <LocateFixed size={16} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                          )}
                          {ubicando ? 'Obteniendo ubicación…' : 'Usar Mi Ubicación GPS'}
                        </button>

                        <MiniMapaUbicacion
                          lat={gpsLat}
                          lon={gpsLon}
                          onCambiar={fijarUbicacion}
                          claveVisibilidad={vistaActual}
                          centroSugerido={centroDistrito}
                          deshabilitado={sinCupo}
                        />

                        {hayUbicacion ? (
                          <p className="num mt-2 text-xs text-tinta-2">
                            Coordenadas: {gpsLat.toFixed(6)}, {gpsLon.toFixed(6)}
                          </p>
                        ) : (
                          <p className="mt-2 text-xs text-tinta-2">
                            Toca el mapa o usa tu GPS para marcar el punto exacto del daño. Puedes arrastrar el marcador para ajustarlo.
                          </p>
                        )}
                        {fueraDelCorredor && (
                          <p role="alert" className="mt-2 flex items-start gap-2 text-xs font-semibold text-critico">
                            <AlertCircle size={14} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0" aria-hidden="true" />
                            El punto está fuera del corredor Lambayeque. Ajusta el marcador para poder guardar el reporte.
                          </p>
                        )}
                        {!enLinea && (
                          <p className="mt-2 text-xs text-tinta-2">
                            Sin conexión: el mapa base puede no cargar. El GPS y el marcador siguen funcionando.
                          </p>
                        )}
                      </fieldset>

                      {/* Descripción */}
                      <div>
                        <label htmlFor="portal-descripcion" className="mb-1.5 block text-sm font-semibold">
                          Descripción Breve (Opcional)
                        </label>
                        <textarea
                          id="portal-descripcion"
                          value={reporte.descripcion}
                          onChange={(e) => setReporte((prev) => ({ ...prev, descripcion: e.target.value }))}
                          rows={3}
                          maxLength={500}
                          className="campo resize-none"
                          placeholder="Describe brevemente el daño…"
                        />
                        <p className="num mt-1 text-right text-xs text-tinta-2">{reporte.descripcion.length}/500</p>
                      </div>
                    </fieldset>

                    <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row">
                      <button
                        type="button"
                        onClick={limpiarFormulario}
                        className="h-11 rounded-md border border-borde px-6 text-sm font-semibold hover:bg-lienzo"
                      >
                        Limpiar formulario
                      </button>
                      <button
                        type="button"
                        onClick={() => void enviarReporteFinal()}
                        disabled={!puedeGuardar}
                        className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-infra px-6 text-sm font-semibold text-white hover:brightness-90 disabled:bg-inhabilitado disabled:hover:brightness-100"
                      >
                        {enviandoReporte ? (
                          <>
                            <LoaderCircle size={18} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
                            Guardando…
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
                            Guardar Incidencia
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border border-borde bg-superficie p-4 sm:p-8">
                    <h2 className="mb-5 text-[20px] font-semibold leading-tight">Mis Reportes</h2>

                    <ListaMisReportes
                      pendientes={vistasPendientes}
                      enviados={vistasEnviadas}
                      cargando={cargandoMisReportes}
                      error={errorMisReportes}
                      enLinea={enLinea}
                      sincronizando={conexion.sincronizando}
                      onReintentar={() => identificacion && void recargarDatos(identificacion.dni)}
                      onSincronizar={() => void conexion.sincronizar()}
                      onAbrir={setSeleccionado}
                    />

                    {!sinCupo && (
                      <button
                        type="button"
                        onClick={() => cambiarVista('formulario')}
                        className="mt-6 h-11 w-full rounded-md bg-infra px-6 text-sm font-semibold text-white hover:brightness-90"
                      >
                        Registrar Nueva Incidencia
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </main>
        </div>
      )}

      {detalle && <DetalleReporteCiudadano reporte={detalle} onCerrar={() => setSeleccionado(null)} />}

      {aviso && (
        <ModalAviso tipo={aviso.tipo} titulo={aviso.titulo} mensaje={aviso.mensaje} acciones={aviso.acciones} onCerrar={cerrarAviso} />
      )}
    </div>
  );
}
