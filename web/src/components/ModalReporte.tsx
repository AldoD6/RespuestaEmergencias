import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Camera, CheckCircle2, LoaderCircle, LocateFixed, WifiOff } from 'lucide-react';
import { ApiError, analizarImagen, esAbortado } from '../api';
import { enviarReporte, type ResultadoEnvio } from '../outbox';
import {
  DISTRITOS,
  TIPOS_INCIDENTE,
  type AnalisisTriaje,
  type FiltroDistrito,
  type NuevoReporte,
  type TipoIncidente,
} from '../types/dominio';
import {
  ETIQUETA_TIPO_INCIDENTE,
  codigoExpediente,
  formatearEntero,
  formatearPuntaje,
  formatearSoles,
} from '../lib/formato';
import { GROSOR_TRAZO } from '../lib/iconos';
import { comprimirFoto, type FotoComprimida } from '../lib/imagen';
import { generarUuid } from '../lib/uuid';
import { Modal } from './Modal';

interface Props {
  distritoInicial: FiltroDistrito;
  enLinea: boolean;
  onCerrar: () => void;
  /** Se llamó al servidor y el reporte quedó registrado: refrescar datos. */
  onRegistrado: () => void;
}

const ETIQUETA_MODO = {
  GEMINI_VISION: 'Gemini Vision',
  MOTOR_HEURISTICO_RESPALDO: 'Motor heurístico de respaldo',
} as const;

/** "-6,5092" o "-6.5092" -> número; vacío o inválido -> NaN. */
const aNumero = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

function Etiqueta({ htmlFor, children, obligatorio }: { htmlFor: string; children: string; obligatorio?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold">
      {children}
      {obligatorio && (
        <span className="text-critico" aria-hidden="true">
          {' '}
          *
        </span>
      )}
    </label>
  );
}

export function ModalReporte({ distritoInicial, enLinea, onCerrar, onRegistrado }: Props) {
  const clientId = useRef(generarUuid());

  const [foto, setFoto] = useState<FotoComprimida | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);

  const [dni, setDni] = useState('');
  const [errorDni, setErrorDni] = useState<string | null>(null);

  const [tipo, setTipo] = useState<TipoIncidente | ''>('');
  const [distrito, setDistrito] = useState<string>(distritoInicial === 'Todos' ? 'Lambayeque' : distritoInicial);
  const [descripcion, setDescripcion] = useState('');
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [ubicando, setUbicando] = useState(false);
  const [errorUbicacion, setErrorUbicacion] = useState<string | null>(null);

  const [analisis, setAnalisis] = useState<AnalisisTriaje | null>(null);
  const [analizando, setAnalizando] = useState(false);
  const [errorAnalisis, setErrorAnalisis] = useState<string | null>(null);
  const controladorAnalisis = useRef<AbortController | null>(null);
  const tipoManual = useRef(false);
  const descripcionAnalizada = useRef('');

  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(null);

  useEffect(() => () => controladorAnalisis.current?.abort(), []);

  async function analizar(f: FotoComprimida, texto: string) {
    controladorAnalisis.current?.abort();
    const controlador = new AbortController();
    controladorAnalisis.current = controlador;
    descripcionAnalizada.current = texto;
    setAnalizando(true);
    setErrorAnalisis(null);
    try {
      const a = await analizarImagen(
        { imagenBase64: f.base64, mimeType: f.mimeType, descripcionOpcional: texto, distrito },
        controlador.signal,
      );
      setAnalisis(a);
      if (!tipoManual.current && a.tipoInfraestructura) setTipo(a.tipoInfraestructura);
    } catch (e) {
      if (esAbortado(e)) return;
      setAnalisis(null);
      setErrorAnalisis(
        e instanceof ApiError && e.status === 0
          ? 'Sin conexión: el análisis se hará en el servidor cuando se sincronice el reporte.'
          : 'No se pudo analizar la fotografía. Puede enviar el reporte igualmente.',
      );
    } finally {
      if (controladorAnalisis.current === controlador) setAnalizando(false);
    }
  }

  async function alElegirFoto(archivo: File | undefined) {
    if (!archivo) return;
    setProcesandoFoto(true);
    setErrorFoto(null);
    setAnalisis(null);
    setErrorAnalisis(null);
    try {
      const comprimida = await comprimirFoto(archivo);
      setFoto(comprimida);
      if (enLinea) void analizar(comprimida, descripcion);
      else setErrorAnalisis('Sin conexión: el análisis se hará en el servidor cuando se sincronice el reporte.');
    } catch (e) {
      setFoto(null);
      setErrorFoto(e instanceof Error ? e.message : 'No se pudo procesar la fotografía.');
    } finally {
      setProcesandoFoto(false);
    }
  }

  function usarMiUbicacion() {
    if (!('geolocation' in navigator)) {
      setErrorUbicacion('Este dispositivo no permite obtener la ubicación. Ingrese las coordenadas manualmente.');
      return;
    }
    setUbicando(true);
    setErrorUbicacion(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLon(pos.coords.longitude.toFixed(6));
        setUbicando(false);
      },
      (err) => {
        setUbicando(false);
        setErrorUbicacion(
          err.code === err.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado. Ingrese las coordenadas manualmente.'
            : 'No se pudo obtener la ubicación (requiere HTTPS o localhost). Ingrese las coordenadas manualmente.',
        );
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  const latNum = aNumero(lat);
  const lonNum = aNumero(lon);
  const coordenadasValidas = Number.isFinite(latNum) && Number.isFinite(lonNum) && Math.abs(latNum) <= 90 && Math.abs(lonNum) <= 180;
  const hayEvidencia = foto !== null || descripcion.trim().length >= 10;
  
  // Validar DNI: exactamente 8 dígitos
  const dniLimpio = dni.replace(/\D/g, '');
  const dniValido = dniLimpio.length === 8;
  
  const puedeEnviar = coordenadasValidas && tipo !== '' && hayEvidencia && dniValido && !enviando && !procesandoFoto && !analizando;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (tipo === '' || !puedeEnviar) return;
    setEnviando(true);
    setErrorEnvio(null);

    const reporte: NuevoReporte = {
      clientId: clientId.current,
      tipoInfraestructura: tipo,
      distrito,
      descripcion: descripcion.trim(),
      latitud: latNum,
      longitud: lonNum,
      direccionReferencia: '', // Legacy field
      fotoBase64: foto?.dataUrl.split(',')[1] || '',
      mimeType: foto?.dataUrl.match(/^data:([^;]+);base64,/)?.[1] || 'image/jpeg',
      reportadoPor: 'Anónimo', // Legacy field
      dniReportante: dniLimpio,
      gpsLat: latNum, // Legacy compatibility
      gpsLon: lonNum, // Legacy compatibility
      ...(foto ? { fotoUrl: foto.dataUrl } : {}),
      ...(analisis ? { triajeDiagnostico: analisis } : {}),
    };

    try {
      const r = await enviarReporte(reporte);
      setResultado(r);
      if (r.estado === 'enviado') onRegistrado();
    } catch (err) {
      setErrorEnvio(
        err instanceof ApiError
          ? err.status === 400
            ? 'El servidor rechazó los datos del reporte. Revise tipo, coordenadas y fotografía.'
            : err.status === 429
              ? 'Límite diario alcanzado: máximo 4 reportes cada 24 horas por DNI.'
              : err.status === 422
                ? 'La fotografía no corresponde a infraestructura dañada. Intente con otra imagen.'
                : err.message
          : 'No se pudo enviar el reporte.',
      );
    } finally {
      setEnviando(false);
    }
  }

  // ───────── Vista de resultado ─────────
  if (resultado) {
    const enviado = resultado.estado === 'enviado' ? resultado.respuesta : null;
    return (
      <Modal titulo={enviado ? 'Reporte recibido' : 'Reporte guardado'} onCerrar={onCerrar}>
        <div className="space-y-4" role="status">
          {enviado ? (
            <div className="flex items-start gap-3">
              <CheckCircle2 size={22} strokeWidth={GROSOR_TRAZO} className="mt-0.5 shrink-0 text-aprobado" aria-hidden="true" />
              <div className="space-y-1.5 text-sm">
                {enviado.repetido ? (
                  <p>Este reporte ya estaba registrado. No se duplicó.</p>
                ) : enviado.fusionado ? (
                  <p>
                    El reporte se fusionó con un incidente existente a menos de 50 m. Ahora suma{' '}
                    <span className="num font-bold">{enviado.incidente.numeroReportes}</span> reportes.
                  </p>
                ) : (
                  <p>El reporte se registró como un incidente nuevo.</p>
                )}
                <p>
                  Expediente <span className="num font-bold">{codigoExpediente(enviado.incidente)}</span> · criticidad{' '}
                  <span className="num font-bold">{formatearPuntaje(enviado.incidente.indiceCriticidad)}</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <WifiOff size={22} strokeWidth={GROSOR_TRAZO} className="mt-0.5 shrink-0 text-medio" aria-hidden="true" />
              <p className="text-sm">
                No hay conexión con el servidor. El reporte quedó guardado en este dispositivo y se enviará solo cuando
                vuelva la red. Puede cerrar la aplicación.
              </p>
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              data-autofocus
              onClick={onCerrar}
              className="h-10 flex-1 rounded-md bg-tinta text-sm font-semibold text-white hover:bg-[#1e293b]"
            >
              Cerrar
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  // ───────── Formulario ─────────
  return (
    <Modal titulo="Reportar daño" onCerrar={onCerrar}>
      <form onSubmit={enviar} className="space-y-5" noValidate>
        {!enLinea && (
          <p className="flex items-start gap-2 rounded-md border border-borde p-3 text-xs" role="status">
            <WifiOff size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-medio" aria-hidden="true" />
            Sin conexión. Puede completar el reporte: se guardará en el dispositivo y se enviará al recuperar la red.
          </p>
        )}

        {/* Fotografía */}
        <div>
          <span className="mb-1.5 block text-sm font-semibold">Fotografía del daño</span>
          {foto ? (
            <img src={foto.dataUrl} alt="Vista previa de la fotografía del daño" className="h-44 w-full rounded-md border border-borde object-cover" />
          ) : (
            <div className="grid h-28 place-items-center rounded-md border border-dashed border-borde text-center text-xs text-tinta-2">
              {procesandoFoto ? 'Procesando fotografía…' : 'Sin fotografía'}
            </div>
          )}
          <input
            id="reporte-foto"
            data-autofocus
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              void alElegirFoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <label
            htmlFor="reporte-foto"
            className="mt-2 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-borde text-sm font-semibold hover:bg-lienzo focus-within:outline-2 has-[:focus-visible]:outline"
          >
            <Camera size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            {foto ? 'Cambiar fotografía' : 'Tomar o elegir fotografía'}
          </label>
          {errorFoto && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-critico">
              {errorFoto}
            </p>
          )}
        </div>

        {/* Resultado del análisis */}
        {(analizando || analisis || errorAnalisis) && (
          <div className="rounded-md border border-borde p-3" aria-live="polite">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-tinta-2">Análisis de la imagen</p>
            {analizando && (
              <p className="flex items-center gap-2 text-sm">
                <LoaderCircle size={16} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
                Analizando fotografía…
              </p>
            )}
            {!analizando && errorAnalisis && (
              <p className="flex items-start gap-2 text-xs">
                <AlertCircle size={16} strokeWidth={GROSOR_TRAZO} className="mt-px shrink-0 text-medio" aria-hidden="true" />
                {errorAnalisis}
              </p>
            )}
            {!analizando && analisis && (
              <div className="space-y-2.5 text-sm">
                <p className="font-semibold leading-snug">{analisis.tituloSugerido}</p>
                <p className="leading-relaxed">{analisis.diagnosticoTecnico}</p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="text-tinta-2">Severidad</dt>
                    <dd className="num font-bold">{analisis.severidad}/5</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">Riesgo de colapso</dt>
                    <dd className="font-bold">{analisis.riesgoColapso}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">Costo estimado</dt>
                    <dd className="num font-bold">{formatearSoles(analisis.costoEstimadoSoles || 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-2">Población afectada</dt>
                    <dd className="num font-bold">{formatearEntero(analisis.poblacionAfectadaEstimada || 0)}</dd>
                  </div>
                </dl>
                <p className="text-xs text-tinta-2">
                  Método: <span className="font-semibold text-tinta">{ETIQUETA_MODO[analisis.modoAnalisis]}</span> · confianza{' '}
                  <span className="num">{Math.round(analisis.confianza || 0)}%</span>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tipo */}
        <div>
          <Etiqueta htmlFor="reporte-tipo" obligatorio>
            Tipo de infraestructura
          </Etiqueta>
          <select
            id="reporte-tipo"
            value={tipo}
            onChange={(e) => {
              tipoManual.current = true;
              setTipo(e.target.value as TipoIncidente | '');
            }}
            className="campo"
            required
          >
            <option value="">Seleccione…</option>
            {TIPOS_INCIDENTE.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO_INCIDENTE[t]}
              </option>
            ))}
          </select>
        </div>

        {/* DNI del reportante */}
        <div>
          <Etiqueta htmlFor="reporte-dni" obligatorio>
            DNI del reportante (8 dígitos)
          </Etiqueta>
          <input
            id="reporte-dni"
            type="text"
            inputMode="numeric"
            maxLength={8}
            placeholder="12345678"
            value={dni}
            onChange={(e) => {
              const valor = e.target.value.replace(/\D/g, '').slice(0, 8);
              setDni(valor);
              if (valor.length === 8) setErrorDni(null);
            }}
            className={`campo num ${!dniValido && dni.length > 0 ? 'border-critico' : ''}`}
            aria-invalid={!dniValido && dni.length > 0}
            required
          />
          <p className="mt-1 text-xs text-tinta-2">Máx. 4 reportes cada 24h por DNI. Protegido en vista pública.</p>
          {!dniValido && dni.length > 0 && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-critico">
              El DNI debe tener exactamente 8 dígitos.
            </p>
          )}
          {errorDni && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-critico">
              {errorDni}
            </p>
          )}
        </div>

        {/* Ubicación */}
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">
            Ubicación GPS{' '}
            <span className="text-critico" aria-hidden="true">
              *
            </span>
          </legend>
          <button
            type="button"
            onClick={usarMiUbicacion}
            disabled={ubicando}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-borde text-sm font-semibold hover:bg-lienzo disabled:text-tinta-2"
          >
            {ubicando ? (
              <LoaderCircle size={18} strokeWidth={GROSOR_TRAZO} className="animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed size={18} strokeWidth={GROSOR_TRAZO} aria-hidden="true" />
            )}
            {ubicando ? 'Obteniendo ubicación…' : 'Usar mi ubicación'}
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="reporte-lat" className="sr-only">
                Latitud
              </label>
              <input
                id="reporte-lat"
                inputMode="decimal"
                placeholder="Latitud  -6.5092"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="campo num"
                aria-invalid={lat !== '' && !Number.isFinite(latNum)}
              />
            </div>
            <div>
              <label htmlFor="reporte-lon" className="sr-only">
                Longitud
              </label>
              <input
                id="reporte-lon"
                inputMode="decimal"
                placeholder="Longitud  -79.8608"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                className="campo num"
                aria-invalid={lon !== '' && !Number.isFinite(lonNum)}
              />
            </div>
          </div>
          {errorUbicacion && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-critico">
              {errorUbicacion}
            </p>
          )}
          {(lat !== '' || lon !== '') && !coordenadasValidas && (
            <p className="mt-1.5 text-xs font-semibold text-critico">Latitud entre −90 y 90, longitud entre −180 y 180.</p>
          )}
        </fieldset>

        {/* Distrito y descripción */}
        <div>
          <Etiqueta htmlFor="reporte-distrito" obligatorio>
            Distrito
          </Etiqueta>
          <select id="reporte-distrito" value={distrito} onChange={(e) => setDistrito(e.target.value)} className="campo">
            {DISTRITOS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Etiqueta htmlFor="reporte-descripcion">Descripción</Etiqueta>
          <textarea
            id="reporte-descripcion"
            rows={3}
            maxLength={1000}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            onBlur={() => {
              if (foto && enLinea && !analizando && descripcion !== descripcionAnalizada.current) void analizar(foto, descripcion);
            }}
            placeholder="Qué se observa: grietas, socavación, colapso, vía bloqueada…"
            className="campo resize-y"
          />
          {!hayEvidencia && (
            <p className="mt-1.5 text-xs text-tinta-2">Agregue una fotografía o una descripción de al menos 10 caracteres.</p>
          )}
        </div>

        {errorEnvio && (
          <p role="alert" className="text-sm font-semibold text-critico">
            {errorEnvio}
          </p>
        )}

        <button
          type="submit"
          disabled={!puedeEnviar}
          className="h-11 w-full rounded-md bg-tinta text-sm font-semibold text-white hover:bg-[#1e293b] disabled:bg-inhabilitado"
        >
          {enviando ? 'Enviando…' : enLinea ? 'Enviar reporte' : 'Guardar para enviar después'}
        </button>
      </form>
    </Modal>
  );
}
