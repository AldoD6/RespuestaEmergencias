// Portal del Reportante - Ciudadano en campo
// Diseño limpio Civic-Tech, 100% responsivo, flujo optimizado

import { useState, useEffect, useCallback } from 'react';
import { Camera, MapPin, CheckCircle2, AlertCircle, Loader2, User } from 'lucide-react';
import { consultarDni, analizarImagen, type MiReporte, obtenerMisReportes } from '../api';
import { DISTRITOS, type Distrito, type TipoIncidente, type AnalisisTriaje } from '../types/dominio';
import { GROSOR_TRAZO } from '../lib/iconos';
import { DetalleReporteCiudadano } from './DetalleReporteCiudadano';

const CLAVE_STORAGE_CIUDADANO = 'infraalerta_ciudadano_v1';

interface CiudadanoGuardado {
  dni: string;
  nombreCompleto: string | null;
  fuente: 'API_RENIEC' | 'CACHE_BD' | 'VERIFICACION_MANUAL';
}

interface DatosIdentificacion {
  dni: string;
  nombreCompleto: string | null;
  fuente: 'API_RENIEC' | 'CACHE_BD' | 'VERIFICACION_MANUAL';
  cuota: {
    usados24h: number;
    limite24h: number;
    restantes24h: number;
  };
}

interface DatosReporte {
  foto: string | null;
  fotoFile: File | null;
  analisis: AnalisisTriaje | null;
  tipoInfraestructura: TipoIncidente | null;
  gpsLat: number | null;
  gpsLon: number | null;
  distrito: Distrito;
  puntoReferencia: string;
  descripcion: string;
}

type PasoActivo = 'identificacion' | 'reporte' | 'confirmacion';
type VistaActual = 'formulario' | 'mis-reportes';

export function PortalReportante() {
  const [identificacion, setIdentificacion] = useState<DatosIdentificacion | null>(null);
  const [dniInput, setDniInput] = useState('');
  const [nombreManual, setNombreManual] = useState('');
  const [cargandoDni, setCargandoDni] = useState(false);
  const [cargandoCuotaFondo, setCargandoCuotaFondo] = useState(false);
  const [errorDni, setErrorDni] = useState<string | null>(null);
  
  const [pasoActivo, setPasoActivo] = useState<PasoActivo>('identificacion');
  const [vistaActual, setVistaActual] = useState<VistaActual>('formulario');
  const [codigoExpedienteCreado, setCodigoExpedienteCreado] = useState<string | null>(null);
  const [reporteSeleccionado, setReporteSeleccionado] = useState<MiReporte | null>(null);
  
  const [reporte, setReporte] = useState<DatosReporte>({
    foto: null,
    fotoFile: null,
    analisis: null,
    tipoInfraestructura: null,
    gpsLat: null,
    gpsLon: null,
    distrito: 'Lambayeque',
    puntoReferencia: '',
    descripcion: '',
  });

  const [cargandoTriaje, setCargandoTriaje] = useState(false);
  const [misReportes, setMisReportes] = useState<MiReporte[]>([]);
  const [enviandoReporte, setEnviandoReporte] = useState(false);

  // Restaurar DNI desde localStorage al cargar
  useEffect(() => {
    try {
      const guardado = localStorage.getItem(CLAVE_STORAGE_CIUDADANO);
      if (guardado) {
        const datos: CiudadanoGuardado = JSON.parse(guardado);
        setDniInput(datos.dni);
        
        // Restaurar identidad inmediatamente
        setIdentificacion({
          dni: datos.dni,
          nombreCompleto: datos.nombreCompleto,
          fuente: datos.fuente,
          cuota: { usados24h: 0, limite24h: 4, restantes24h: 4 },
        });

        // Refresco en segundo plano
        setCargandoCuotaFondo(true);
        consultarDni(datos.dni)
          .then(respuesta => {
            setIdentificacion({
              dni: respuesta.dni,
              nombreCompleto: respuesta.nombreCompleto || datos.nombreCompleto,
              fuente: respuesta.fuente,
              cuota: respuesta.cuota,
            });
          })
          .catch(err => console.warn('Error refrescando cuota:', err))
          .finally(() => setCargandoCuotaFondo(false));
      }
    } catch (err) {
      console.warn('Error restaurando ciudadano:', err);
    }
  }, []);

  const validarDni = useCallback(async (dni: string) => {
    if (dni.length !== 8 || !/^\d{8}$/.test(dni)) {
      setErrorDni('El DNI debe tener exactamente 8 dígitos numéricos');
      return;
    }

    setCargandoDni(true);
    setErrorDni(null);

    try {
      const respuesta = await consultarDni(dni);
      
      if (respuesta.cuota.restantes24h === 0) {
        setErrorDni(`Has alcanzado el límite de ${respuesta.cuota.limite24h} reportes en 24 horas`);
        setIdentificacion(null);
        setCargandoDni(false);
        return;
      }

      const nuevaIdentificacion = {
        dni: respuesta.dni,
        nombreCompleto: respuesta.nombreCompleto,
        fuente: respuesta.fuente,
        cuota: respuesta.cuota,
      };

      setIdentificacion(nuevaIdentificacion);

      // Guardar en localStorage
      try {
        const datosGuardar: CiudadanoGuardado = {
          dni: respuesta.dni,
          nombreCompleto: respuesta.nombreCompleto,
          fuente: respuesta.fuente,
        };
        localStorage.setItem(CLAVE_STORAGE_CIUDADANO, JSON.stringify(datosGuardar));
      } catch (err) {
        console.warn('Error guardando en localStorage:', err);
      }

      if (respuesta.fuente === 'VERIFICACION_MANUAL' && !respuesta.nombreCompleto) {
        setNombreManual('');
      } else if (respuesta.cuota.restantes24h > 0) {
        // Desplegar automáticamente al formulario si tiene cuota
        setPasoActivo('reporte');
      }

      setCargandoDni(false);
    } catch (error: any) {
      console.error('Error validando DNI:', error);
      
      if (error?.status === 404) {
        setErrorDni('DNI no encontrado en los registros de RENIEC');
      } else if (error?.status === 0) {
        setIdentificacion({
          dni,
          nombreCompleto: null,
          fuente: 'VERIFICACION_MANUAL',
          cuota: { usados24h: 0, limite24h: 4, restantes24h: 4 },
        });
        setNombreManual('');
      } else {
        setErrorDni(error?.message || 'Error al validar el DNI');
      }
      
      setCargandoDni(false);
    }
  }, []);

  useEffect(() => {
    if (dniInput.length === 8 && /^\d{8}$/.test(dniInput) && !identificacion) {
      validarDni(dniInput);
    }
  }, [dniInput, identificacion, validarDni]);

  const limpiarFormulario = () => {
    setIdentificacion(null);
    setDniInput('');
    setNombreManual('');
    setErrorDni(null);
    setPasoActivo('identificacion');
    setReporte({
      foto: null,
      fotoFile: null,
      analisis: null,
      tipoInfraestructura: null,
      gpsLat: null,
      gpsLon: null,
      distrito: 'Lambayeque',
      puntoReferencia: '',
      descripcion: '',
    });
    
    try {
      localStorage.removeItem(CLAVE_STORAGE_CIUDADANO);
    } catch (err) {
      console.warn('Error limpiando localStorage:', err);
    }
  };

  const continuarAlFormulario = () => {
    if (!identificacion) return;
    
    if (identificacion.fuente === 'VERIFICACION_MANUAL' && !identificacion.nombreCompleto && !nombreManual.trim()) {
      setErrorDni('Por favor ingresa tu nombre completo');
      return;
    }

    setPasoActivo('reporte');
  };

  const manejarCambioFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    if (!archivo.type.startsWith('image/')) {
      alert('Por favor selecciona una imagen válida');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (evento) => {
      const dataUrl = evento.target?.result as string;
      
      setReporte(prev => ({
        ...prev,
        foto: dataUrl,
        fotoFile: archivo,
      }));

      if (identificacion) {
        await analizarFoto(dataUrl, identificacion.dni);
      }
    };
    
    reader.readAsDataURL(archivo);
  };

  const analizarFoto = async (dataUrl: string, dni: string) => {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      alert('Error al procesar la imagen');
      return;
    }

    const mimeType = match[1];
    const imagenBase64 = match[2];

    setCargandoTriaje(true);

    try {
      const analisis = await analizarImagen({
        imagenBase64,
        mimeType,
        descripcionOpcional: reporte.descripcion,
        distrito: reporte.distrito,
        dniReportante: dni,
      });

      if (analisis.esInfraestructuraValida === false) {
        alert(analisis.motivoRechazo || 'La imagen no corresponde a infraestructura dañada. Por favor toma otra foto.');
        setReporte(prev => ({
          ...prev,
          foto: null,
          fotoFile: null,
          analisis: null,
        }));
        setCargandoTriaje(false);
        return;
      }

      setReporte(prev => ({
        ...prev,
        analisis,
        tipoInfraestructura: analisis.tipoInfraestructura,
      }));

      setCargandoTriaje(false);
    } catch (error: any) {
      console.error('Error al analizar imagen:', error);
      
      if (error?.status === 429) {
        alert('Has alcanzado el límite de reportes por hoy. Intenta mañana.');
        limpiarFormulario();
      } else {
        alert('Error al analizar la imagen: ' + (error?.message || 'Error desconocido'));
      }
      
      setCargandoTriaje(false);
    }
  };

  const obtenerUbicacionGPS = () => {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta geolocalización');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { detectarDistritoAutomatico } = await import('../lib/distritos');

        setReporte(prev => ({
          ...prev,
          gpsLat: position.coords.latitude,
          gpsLon: position.coords.longitude,
        }));

        // Detectar distrito automáticamente en background
        try {
          const deteccion = await detectarDistritoAutomatico(position.coords.latitude, position.coords.longitude);
          setReporte(prev => ({
            ...prev,
            distrito: deteccion.distrito,
          }));
        } catch (err) {
          console.warn('Error detectando distrito:', err);
        }
      },
      (error) => {
        console.error('Error obteniendo ubicación:', error);
        alert('No se pudo obtener tu ubicación. Por favor ingresa la ubicación manualmente.');
      }
    );
  };

  const cargarMisReportes = useCallback(async () => {
    if (!identificacion) return;

    try {
      const reportes = await obtenerMisReportes(identificacion.dni);
      setMisReportes(reportes);
    } catch (error) {
      console.error('Error cargando mis reportes:', error);
    }
  }, [identificacion]);

  useEffect(() => {
    if (vistaActual === 'mis-reportes' && identificacion) {
      cargarMisReportes();
    }
  }, [vistaActual, identificacion, cargarMisReportes]);

  const enviarReporteFinal = async () => {
    if (!identificacion || !reporte.foto || !reporte.tipoInfraestructura) return;

    setEnviandoReporte(true);

    try {
      const { enviarReporte } = await import('../outbox');

      const nuevoReporte = {
        clientId: `report_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        tipoInfraestructura: reporte.tipoInfraestructura,
        distrito: reporte.distrito,
        descripcion: reporte.descripcion || reporte.analisis?.diagnosticoTecnico || '',
        gpsLat: reporte.gpsLat || 0,
        gpsLon: reporte.gpsLon || 0,
        direccionReferencia: reporte.puntoReferencia || '',
        fotoUrl: reporte.foto,
        reportadoPor: identificacion.nombreCompleto || nombreManual || 'Anónimo',
        dniReportante: identificacion.dni,
        nombreReportante: identificacion.nombreCompleto || nombreManual,
        // Incluir triaje completo si está disponible
        triajeDiagnostico: reporte.analisis ? {
          severidad: reporte.analisis.severidad,
          tituloSugerido: reporte.analisis.tituloSugerido,
          diagnosticoTecnico: reporte.analisis.diagnosticoTecnico,
          maquinariaSugerida: reporte.analisis.maquinariaSugerida || [],
          materialesSugeridos: reporte.analisis.materialesSugeridos || [],
          costoEstimadoSoles: reporte.analisis.costoEstimadoSoles || 0,
          cuadrillasRequeridas: reporte.analisis.cuadrillasRequeridas || 1,
          poblacionAfectadaEstimada: reporte.analisis.poblacionAfectadaEstimada || 0,
          riesgoColapso: reporte.analisis.riesgoColapso,
          confianza: reporte.analisis.confianza,
          modoAnalisis: reporte.analisis.modoAnalisis,
        } : undefined,
      };

      const resultado = await enviarReporte(nuevoReporte);

      if (resultado.estado === 'enviado') {
        setCodigoExpedienteCreado(resultado.respuesta.codigoExpediente);
        setPasoActivo('confirmacion');
      } else {
        alert('Reporte guardado sin conexión. Se enviará automáticamente cuando vuelva la red.');
        limpiarFormulario();
      }
    } catch (error: any) {
      console.error('Error enviando reporte:', error);
      
      // Mostrar detalles de validación si están disponibles
      let mensajeError = error?.message || 'Error desconocido';
      if (error?.detalles && Array.isArray(error.detalles)) {
        const detalles = error.detalles
          .map((d: any) => `${d.campo}: ${d.problema}`)
          .join('\n');
        mensajeError = `Validación fallida:\n${detalles}`;
      } else if (error?.detalles && typeof error.detalles === 'object') {
        mensajeError = JSON.stringify(error.detalles, null, 2);
      }
      
      alert('Error al enviar el reporte:\n\n' + mensajeError);
    } finally {
      setEnviandoReporte(false);
    }
  };

  // RENDER: Paso 1 - Identificación por DNI
  if (pasoActivo === 'identificacion') {
    return (
      <div className="min-h-screen bg-lienzo overflow-y-auto pb-12">
        <div className="bg-superficie border-b border-borde px-4 py-3">
          <div className="max-w-6xl mx-auto flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-tinta">Portal del Reportante</h2>
              <p className="text-xs text-tinta-secundaria">InfraAlerta SysInfo</p>
            </div>
            
            <a href="/coordinador" className="text-sm text-azul-acero hover:text-azul-acero/80 font-semibold">
              Acceso Coordinador →
            </a>
          </div>
        </div>

        <div className="py-8 px-4">
          <div className="max-w-2xl mx-auto">
            <div className="bg-superficie border border-borde rounded-lg p-8">
              <div className="flex items-center gap-3 mb-6">
                <User className="text-azul-acero" size={32} strokeWidth={GROSOR_TRAZO} />
                <h1 className="text-2xl font-semibold text-tinta">Identificación del Reportante</h1>
              </div>

              <p className="text-tinta-secundaria mb-6">
                Para registrar un daño en infraestructura, necesitamos verificar tu identidad. 
                Ingresa tu DNI de 8 dígitos para continuar.
              </p>

              <div className="mb-6">
                <label className="block text-sm font-semibold text-tinta mb-2">
                  DNI Peruano <span className="text-rojo-critico">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={8}
                  value={dniInput}
                  onChange={(e) => {
                    const valor = e.target.value.replace(/\D/g, '');
                    setDniInput(valor);
                    setErrorDni(null);
                  }}
                  disabled={cargandoDni || !!identificacion}
                  className="w-full px-4 py-3 border border-borde rounded-md font-mono text-lg focus:outline-none focus:ring-2 focus:ring-azul-acero disabled:bg-gray-100"
                  placeholder="12345678"
                />
                
                {cargandoDni && (
                  <div className="flex items-center gap-2 mt-2 text-azul-acero">
                    <Loader2 size={16} className="animate-spin" />
                    <span className="text-sm">Verificando DNI...</span>
                  </div>
                )}

                {errorDni && (
                  <div className="flex items-center gap-2 mt-2 text-rojo-critico">
                    <AlertCircle size={16} />
                    <span className="text-sm">{errorDni}</span>
                  </div>
                )}
              </div>

              {identificacion && (
                <div className="bg-verde-esmeralda/10 border border-verde-esmeralda rounded-lg p-4">
                  <div className="flex items-start gap-3 mb-4">
                    <CheckCircle2 className="text-verde-esmeralda flex-shrink-0 mt-1" size={20} />
                    <div className="flex-1">
                      <p className="font-semibold text-tinta">DNI Verificado</p>
                      
                      {identificacion.nombreCompleto ? (
                        <>
                          <p className="text-sm text-tinta-secundaria mt-1">
                            {identificacion.nombreCompleto}
                          </p>
                          <p className="text-xs text-tinta-secundaria mt-1">
                            {identificacion.fuente === 'API_RENIEC' && 'Identidad verificada (RENIEC)'}
                            {identificacion.fuente === 'CACHE_BD' && 'Identidad verificada (caché)'}
                          </p>
                        </>
                      ) : (
                        <div className="mt-3">
                          <label className="block text-sm font-semibold text-tinta mb-2">
                            Ingresa tu nombre completo <span className="text-rojo-critico">*</span>
                          </label>
                          <input
                            type="text"
                            value={nombreManual}
                            onChange={(e) => setNombreManual(e.target.value)}
                            className="w-full px-3 py-2 border border-borde rounded-md focus:outline-none focus:ring-2 focus:ring-azul-acero"
                            placeholder="Nombres y Apellidos"
                          />
                        </div>
                      )}

                      <p className="text-xs text-tinta-secundaria mt-2 font-mono">
                        DNI: {identificacion.dni} · Cuota: {identificacion.cuota.restantes24h} de {identificacion.cuota.limite24h}
                      </p>

                      {identificacion.fuente === 'VERIFICACION_MANUAL' && (
                        <p className="text-xs text-ámbar-medio mt-2 flex items-center gap-1">
                          <AlertCircle size={14} strokeWidth={1.5} />
                          Verificación manual (sin conexión)
                        </p>
                      )}
                    </div>
                  </div>

                  {identificacion.cuota.restantes24h > 0 ? (
                    <div className="flex gap-3">
                      <button
                        onClick={limpiarFormulario}
                        className="px-4 py-2 text-sm border border-borde rounded-md hover:bg-gray-50 transition-colors font-semibold"
                      >
                        Cambiar DNI
                      </button>
                      
                      <button
                        onClick={continuarAlFormulario}
                        disabled={identificacion.fuente === 'VERIFICACION_MANUAL' && !identificacion.nombreCompleto && !nombreManual.trim()}
                        className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-aprobado text-white font-semibold rounded-md hover:bg-aprobado/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CheckCircle2 size={18} strokeWidth={1.5} />
                        Guardar e Iniciar Incidencia
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <button
                        onClick={limpiarFormulario}
                        className="px-4 py-2 text-sm border border-borde rounded-md hover:bg-gray-50 transition-colors font-semibold"
                      >
                        Cambiar DNI
                      </button>
                    </div>
                  )}
                </div>
              )}

              {cargandoCuotaFondo && (
                <div className="mt-4 flex items-center gap-2 text-sm text-tinta-secundaria">
                  <Loader2 size={14} className="animate-spin" />
                  Actualizando cuota en segundo plano...
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky footer con botones */}
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-borde px-4 py-3 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-10">
          <div className="max-w-2xl mx-auto flex justify-end gap-3">
            {identificacion ? (
              <button
                onClick={limpiarFormulario}
                className="px-4 py-2 text-sm border border-critico/30 rounded-md hover:bg-rojo-critico/10 transition-colors font-semibold text-rojo-critico"
              >
                Volver al Inicio
              </button>
            ) : (
              <button
                onClick={() => setDniInput('')}
                className="px-4 py-2 text-sm border border-borde rounded-md hover:bg-gray-50 transition-colors font-semibold text-tinta-secundaria"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // RENDER: Paso 2 - Registro de Incidencia
  if (pasoActivo === 'reporte') {
    return (
      <div className="min-h-screen bg-lienzo overflow-y-auto pb-12">
        {/* Barra compacta de identidad */}
        {identificacion && (
          <div className="bg-verde-esmeralda/5 border-b border-verde-esmeralda px-4 py-3">
            <div className="max-w-6xl mx-auto flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="text-verde-esmeralda" size={20} />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-tinta">
                    {identificacion.nombreCompleto || nombreManual}
                  </p>
                  <p className="text-xs text-tinta-secundaria font-mono">
                    DNI: {identificacion.dni} · Cuota: {identificacion.cuota.restantes24h} de {identificacion.cuota.limite24h}
                  </p>
                </div>
              </div>

              <button
                onClick={limpiarFormulario}
                className="px-4 py-2 text-sm border border-borde rounded-md hover:bg-gray-50 transition-colors font-semibold"
              >
                Cambiar DNI
              </button>
            </div>
          </div>
        )}

        <div className="py-8 px-4">
          <div className="max-w-4xl mx-auto">
            {/* Tabs */}
            <div className="flex gap-4 mb-6 border-b border-borde">
              <button
                onClick={() => setVistaActual('formulario')}
                className={`px-4 py-3 font-semibold text-sm border-b-2 transition-colors ${
                  vistaActual === 'formulario'
                    ? 'border-azul-acero text-azul-acero'
                    : 'border-transparent text-tinta-secundaria hover:text-tinta'
                }`}
              >
                Registrar Incidencia
              </button>
              <button
                onClick={() => setVistaActual('mis-reportes')}
                className={`px-4 py-3 font-semibold text-sm border-b-2 transition-colors ${
                  vistaActual === 'mis-reportes'
                    ? 'border-azul-acero text-azul-acero'
                    : 'border-transparent text-tinta-secundaria hover:text-tinta'
                }`}
              >
                Mis Reportes
              </button>
            </div>

            {vistaActual === 'formulario' ? (
              <div className="bg-superficie border border-borde rounded-lg p-8">
                <div className="flex items-center gap-3 mb-6">
                  <Camera className="text-azul-acero" size={28} strokeWidth={GROSOR_TRAZO} />
                  <h2 className="text-xl font-semibold text-tinta">Registro de Incidencia</h2>
                </div>

                {/* Fotografía */}
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-tinta mb-3">
                    Fotografía del Daño <span className="text-rojo-critico">*</span>
                  </label>
                  
                  {!reporte.foto ? (
                    <div className="border-2 border-dashed border-borde rounded-lg p-8 text-center">
                      <Camera className="mx-auto mb-4 text-tinta-secundaria" size={48} strokeWidth={1.5} />
                      <p className="text-tinta-secundaria mb-4">
                        Toma o sube una foto clara del daño en la infraestructura
                      </p>
                      <label className="inline-flex items-center gap-2 px-6 py-3 bg-azul-acero text-white font-semibold rounded-md cursor-pointer hover:bg-azul-acero/90 transition-colors">
                        <Camera size={20} strokeWidth={GROSOR_TRAZO} />
                        Seleccionar Foto
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={manejarCambioFoto}
                          className="hidden"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="relative">
                      <img
                        src={reporte.foto}
                        alt="Foto del daño"
                        className="w-full rounded-lg border border-borde"
                      />
                      
                      {cargandoTriaje && (
                        <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                          <div className="bg-white rounded-lg p-4">
                            <Loader2 className="animate-spin text-azul-acero mx-auto mb-2" size={32} />
                            <p className="text-sm text-tinta-secundaria">Analizando imagen...</p>
                          </div>
                        </div>
                      )}

                      <label className="absolute top-4 right-4 px-4 py-2 bg-white border border-borde rounded-md cursor-pointer hover:bg-gray-50 transition-colors text-sm font-semibold">
                        Cambiar Foto
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={manejarCambioFoto}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}

                  {reporte.analisis && !cargandoTriaje && (
                    <div className="mt-4 bg-superficie border border-borde rounded-lg p-6">
                      <h3 className="text-sm font-semibold text-tinta mb-4">Análisis Preliminar de la Imagen</h3>
                      
                      {reporte.analisis.tituloSugerido && (
                        <p className="text-sm font-semibold text-tinta mb-3 italic">
                          "{reporte.analisis.tituloSugerido}"
                        </p>
                      )}
                      
                      {reporte.analisis.diagnosticoTecnico && (
                        <p className="text-sm text-tinta-secundaria mb-4 leading-relaxed">
                          {reporte.analisis.diagnosticoTecnico}
                        </p>
                      )}
                      
                      {/* Badges con datos técnicos esenciales */}
                      <div className="flex flex-wrap gap-2 mb-4">
                        {reporte.analisis.severidad && (
                          <div className="bg-tinta/5 border border-tinta/10 rounded px-3 py-1.5 inline-flex items-center gap-1">
                            <span className="text-xs font-semibold text-tinta-secundaria">Severidad:</span>
                            <code className="text-xs font-semibold text-tinta">{reporte.analisis.severidad}/5</code>
                          </div>
                        )}
                        
                        {reporte.analisis.riesgoColapso && (
                          <div className={`border rounded px-3 py-1.5 inline-flex items-center gap-1 ${
                            reporte.analisis.riesgoColapso === 'INMINENTE' ? 'bg-critico/5 border-critico/20' :
                            reporte.analisis.riesgoColapso === 'ALTO' ? 'bg-medio/5 border-medio/20' :
                            reporte.analisis.riesgoColapso === 'MODERADO' ? 'bg-moderado/5 border-moderado/20' :
                            'bg-tinta/5 border-tinta/10'
                          }`}>
                            <span className="text-xs font-semibold text-tinta-secundaria">Riesgo:</span>
                            <code className="text-xs font-semibold text-tinta">{reporte.analisis.riesgoColapso}</code>
                          </div>
                        )}
                        
                        {reporte.analisis.tipoInfraestructura && (
                          <div className="bg-infra/5 border border-infra/20 rounded px-3 py-1.5 inline-flex items-center gap-1">
                            <span className="text-xs font-semibold text-tinta-secundaria">Tipo:</span>
                            <code className="text-xs font-semibold text-tinta">{reporte.analisis.tipoInfraestructura}</code>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Tipo de Infraestructura */}
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-tinta mb-3">
                    Tipo de Infraestructura <span className="text-rojo-critico">*</span>
                  </label>
                  <select
                    value={reporte.tipoInfraestructura || ''}
                    onChange={(e) => setReporte(prev => ({ ...prev, tipoInfraestructura: e.target.value as TipoIncidente }))}
                    className="w-full px-4 py-3 border border-borde rounded-md focus:outline-none focus:ring-2 focus:ring-azul-acero"
                    disabled={!reporte.foto}
                  >
                    <option value="">Selecciona el tipo</option>
                    <option value="VIA">Vía / Pista</option>
                    <option value="PUENTE">Puente</option>
                    <option value="DRENAJE">Drenaje / Alcantarillado</option>
                    <option value="RED_ELECTRICA">Red Eléctrica / Poste</option>
                    <option value="AGUA_POTABLE">Agua Potable / Tubería</option>
                    <option value="ESTABLECIMIENTO_PUBLICO">Establecimiento Público</option>
                  </select>
                </div>

                {/* Ubicación */}
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-tinta mb-3">
                    Ubicación del Daño <span className="text-rojo-critico">*</span>
                  </label>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-xs text-tinta-secundaria mb-2">Distrito</label>
                      <select
                        value={reporte.distrito}
                        onChange={(e) => setReporte(prev => ({ ...prev, distrito: e.target.value as Distrito }))}
                        className="w-full px-3 py-2 border border-borde rounded-md focus:outline-none focus:ring-2 focus:ring-azul-acero"
                      >
                        {DISTRITOS.map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs text-tinta-secundaria mb-2">Punto de Referencia</label>
                      <input
                        type="text"
                        value={reporte.puntoReferencia}
                        onChange={(e) => setReporte(prev => ({ ...prev, puntoReferencia: e.target.value }))}
                        className="w-full px-3 py-2 border border-borde rounded-md focus:outline-none focus:ring-2 focus:ring-azul-acero"
                        placeholder="Ej: Cerca al mercado"
                      />
                    </div>
                  </div>

                  <button
                    onClick={obtenerUbicacionGPS}
                    className="flex items-center gap-2 px-4 py-2 border border-borde rounded-md hover:bg-gray-50 transition-colors text-sm font-semibold"
                  >
                    <MapPin size={16} strokeWidth={GROSOR_TRAZO} />
                    Usar Mi Ubicación GPS
                  </button>

                  {reporte.gpsLat && reporte.gpsLon && (
                    <p className="text-xs text-tinta-secundaria mt-2 font-mono">
                      Coordenadas: {reporte.gpsLat.toFixed(6)}, {reporte.gpsLon.toFixed(6)}
                    </p>
                  )}
                </div>

                {/* Descripción */}
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-tinta mb-3">
                    Descripción Breve (Opcional)
                  </label>
                  <textarea
                    value={reporte.descripcion}
                    onChange={(e) => setReporte(prev => ({ ...prev, descripcion: e.target.value }))}
                    rows={3}
                    maxLength={500}
                    className="w-full px-4 py-3 border border-borde rounded-md focus:outline-none focus:ring-2 focus:ring-azul-acero resize-none"
                    placeholder="Describe brevemente el daño..."
                  />
                  <p className="text-xs text-tinta-secundaria mt-1 text-right">
                    {reporte.descripcion.length}/500
                  </p>
                </div>

                {/* Botones */}
                <div className="flex gap-4">
                  <button
                    onClick={() => setPasoActivo('identificacion')}
                    className="px-6 py-3 border border-critico/30 rounded-md hover:bg-rojo-critico/10 transition-colors font-semibold text-rojo-critico"
                  >
                    Cancelar
                  </button>
                  
                  <button
                    onClick={enviarReporteFinal}
                    disabled={!reporte.foto || !reporte.tipoInfraestructura || (!reporte.gpsLat && !reporte.puntoReferencia) || enviandoReporte}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-aprobado text-white font-semibold rounded-md hover:bg-aprobado/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {enviandoReporte ? (
                      <>
                        <Loader2 size={20} className="animate-spin" />
                        Guardando...
                      </>
                    ) : (
                      <span className="flex items-center gap-2">
                        <CheckCircle2 size={18} strokeWidth={1.5} />
                        Guardar Incidencia
                      </span>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              // Mis Reportes
              <div className="bg-superficie border border-borde rounded-lg p-8">
                <h2 className="text-xl font-semibold text-tinta mb-6">Mis Reportes</h2>

                {misReportes.length === 0 ? (
                  <div className="text-center py-12">
                    <AlertCircle className="mx-auto mb-4 text-tinta-secundaria" size={48} strokeWidth={1.5} />
                    <p className="text-tinta-secundaria">No tienes reportes registrados aún.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {misReportes.map((r) => (
                      <button
                        key={r.codigoExpediente}
                        onClick={() => setReporteSeleccionado(r)}
                        className="w-full border border-borde rounded-lg p-4 hover:bg-gray-50 hover:border-azul-acero/40 transition-colors text-left"
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="font-mono font-semibold text-azul-acero">{r.codigoExpediente}</p>
                            <p className="text-sm text-tinta-secundaria">
                              {r.tipoInfraestructura.replace('_', ' ')} • {r.distrito}
                            </p>
                          </div>
                          
                          <span className={`px-3 py-1 text-xs font-semibold rounded-full flex-shrink-0 ${
                            r.estado === 'RECUPERADO' ? 'bg-aprobado/10 text-aprobado' :
                            r.estado === 'EN_REPARACION' ? 'bg-infra/10 text-infra' :
                            r.estado === 'APROBADO_PLAN' ? 'bg-medio/10 text-medio' :
                            'bg-gray-100 text-tinta-secundaria'
                          }`}>
                            {r.estado.replace('_', ' ')}
                          </span>
                        </div>

                        <p className="text-sm text-tinta mb-2">{r.direccionReferencia}</p>
                        <p className="text-xs text-tinta-secundaria font-mono">
                          {new Date(r.creadoEn).toLocaleDateString('es-PE')}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {identificacion && identificacion.cuota.restantes24h > 0 && (
                  <button
                    onClick={() => setVistaActual('formulario')}
                    className="mt-6 w-full px-6 py-3 bg-azul-acero text-white font-semibold rounded-md hover:bg-azul-acero/90 transition-colors"
                  >
                    Registrar Nueva Incidencia
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // RENDER: Paso 3 - Confirmación
  if (pasoActivo === 'confirmacion' && codigoExpedienteCreado) {
    return (
      <div className="min-h-screen bg-lienzo py-8 px-4 flex items-center justify-center">
        <div className="max-w-2xl w-full">
          <div className="bg-superficie border border-borde rounded-lg p-8 text-center">
            <CheckCircle2 className="text-verde-esmeralda mx-auto mb-4" size={64} strokeWidth={1.5} />
            
            <h1 className="text-2xl font-semibold text-tinta mb-3">
              Reporte Registrado Exitosamente
            </h1>
            
            <p className="text-tinta-secundaria mb-6">
              Tu reporte ha sido registrado y será evaluado por el equipo técnico municipal.
            </p>

            <div className="bg-azul-acero/5 border border-azul-acero/20 rounded-lg p-6 mb-6">
              <p className="text-sm text-tinta-secundaria mb-2">Código de Seguimiento</p>
              <p className="text-2xl font-mono font-semibold text-azul-acero">
                {codigoExpedienteCreado}
              </p>
            </div>

            <p className="text-sm text-tinta-secundaria mb-8">
              Guarda este código para hacer seguimiento del estado de tu reporte.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => {
                  setVistaActual('mis-reportes');
                  setPasoActivo('reporte');
                  setCodigoExpedienteCreado(null);
                }}
                className="flex-1 px-6 py-3 border border-borde rounded-md hover:bg-gray-50 transition-colors font-semibold"
              >
                Ver Mis Reportes
              </button>
              
              <button
                onClick={() => {
                  setVistaActual('formulario');
                  setPasoActivo('reporte');
                  setCodigoExpedienteCreado(null);
                  setReporte({
                    foto: null,
                    fotoFile: null,
                    analisis: null,
                    tipoInfraestructura: null,
                    gpsLat: null,
                    gpsLon: null,
                    distrito: 'Lambayeque',
                    puntoReferencia: '',
                    descripcion: '',
                  });
                }}
                className="flex-1 px-6 py-3 bg-azul-acero text-white font-semibold rounded-md hover:bg-azul-acero/90 transition-colors"
              >
                Crear Nuevo Reporte
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Modal de Detalle del Reporte */}
      {reporteSeleccionado && (
        <DetalleReporteCiudadano
          reporte={reporteSeleccionado}
          onCerrar={() => setReporteSeleccionado(null)}
        />
      )}
    </>
  );
}
