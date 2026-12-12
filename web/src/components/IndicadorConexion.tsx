import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { GROSOR_TRAZO } from '../lib/iconos';

interface Props {
  enLinea: boolean;
  pendientes: number;
  sincronizando: boolean;
  onSincronizar: () => void;
}

/** "En línea" / "Sin conexión · X pendientes". Discreto: texto pequeño en la barra superior. */
export function IndicadorConexion({ enLinea, pendientes, sincronizando, onSincronizar }: Props) {
  const hayCola = pendientes > 0;

  let largo = 'En línea';
  let corto = '';
  if (!enLinea) {
    largo = hayCola ? `Sin conexión · ${pendientes} pendientes` : 'Sin conexión';
    corto = hayCola ? `Sin conexión · ${pendientes}` : 'Sin conexión';
  } else if (sincronizando) {
    largo = `Sincronizando · ${pendientes}`;
    corto = `Sincronizando · ${pendientes}`;
  } else if (hayCola) {
    largo = `En línea · ${pendientes} pendientes`;
    corto = `${pendientes} pendientes`;
  }

  const Icono = !enLinea ? WifiOff : sincronizando ? RefreshCw : Wifi;
  const puedeSincronizar = enLinea && hayCola && !sincronizando;

  const contenido = (
    <>
      <Icono
        size={16}
        strokeWidth={GROSOR_TRAZO}
        className={`shrink-0 ${sincronizando ? 'animate-spin' : ''} ${!enLinea ? 'text-medio' : 'text-tinta-2'}`}
        aria-hidden="true"
      />
      {/* En pantallas chicas solo se muestra texto cuando hay algo que informar. */}
      <span className="num hidden whitespace-nowrap text-xs text-tinta-2 sm:inline">{largo}</span>
      {corto && <span className="num whitespace-nowrap text-xs text-tinta-2 sm:hidden">{corto}</span>}
    </>
  );

  return puedeSincronizar ? (
    <button
      type="button"
      onClick={onSincronizar}
      className="flex h-9 items-center gap-1.5 rounded-md px-2 hover:bg-lienzo"
      aria-label={`${largo}. Sincronizar ahora`}
    >
      {contenido}
    </button>
  ) : (
    <div role="status" aria-label={largo} className="flex h-9 items-center gap-1.5 px-2">
      {contenido}
    </div>
  );
}
