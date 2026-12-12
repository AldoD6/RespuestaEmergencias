// App Router - Portal Reportante (/) vs Centro Operaciones (/coordinador)

import { useEffect, useState } from 'react';
import { PortalReportante } from './components/PortalReportante';
import { CentroOperaciones } from './components/CentroOperaciones';

export function App() {
  const [ruta, setRuta] = useState(window.location.pathname);

  useEffect(() => {
    const manejarCambioRuta = () => {
      setRuta(window.location.pathname);
    };

    window.addEventListener('popstate', manejarCambioRuta);
    return () => window.removeEventListener('popstate', manejarCambioRuta);
  }, []);

  // Ruta /coordinador → Centro de Operaciones
  if (ruta === '/coordinador') {
    return <CentroOperaciones />;
  }

  // Ruta / → Portal del Reportante
  return <PortalReportante />;
}
