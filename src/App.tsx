import React, { Suspense, lazy } from 'react';
import { Portada } from './nucleo/Portada';
import { BarraIntranet } from './nucleo/BarraIntranet';
import { MODULOS, type IdModulo } from './nucleo/modulos';
import { irA, useRuta } from './nucleo/ruta';
import { useSesionIntranet, usePermisosIntranet, avisarCambioSesion } from './nucleo/accesoUnico';
import { EntornoBanner } from './modulos/convivencia/components/EntornoBanner';
import { AdornoLogin, esTemporadaNavidad } from './nucleo/AdornoNavidad';
import { LoginView } from './modulos/convivencia/components/LoginView';

/**
 * Si se ha publicado una versión nueva mientras la página estaba abierta, los archivos del módulo
 * con el nombre antiguo ya no existen y la descarga falla. Entonces se recarga la página una vez
 * (con la versión nueva) en lugar de quedarse en blanco hasta que se pulse F5.
 */
const MARCA_RECARGA = 'intranet_recarga_version';
function cargarModulo<T>(importar: () => Promise<T>): () => Promise<T> {
  return () =>
    importar().then(
      (m) => { sessionStorage.removeItem(MARCA_RECARGA); return m; },
      (error) => {
        if (!sessionStorage.getItem(MARCA_RECARGA)) {
          sessionStorage.setItem(MARCA_RECARGA, '1');
          window.location.reload();
          return new Promise<T>(() => {}); // la página se recarga
        }
        sessionStorage.removeItem(MARCA_RECARGA);
        throw error;
      },
    );
}

// Cada módulo se descarga solo al entrar en él
const CARGADORES: Partial<Record<IdModulo, React.LazyExoticComponent<React.ComponentType>>> = {
  convivencia: lazy(cargarModulo(() => import('./modulos/convivencia/App'))),
  salidas: lazy(cargarModulo(() => import('./modulos/salidas/App'))),
  guardias: lazy(cargarModulo(() => import('./modulos/guardias/App'))),
  panel: lazy(cargarModulo(() => import('./modulos/panel/App'))),
};

export default function App() {
  const ruta = useRuta();
  const usuario = useSesionIntranet();
  const permisos = usePermisosIntranet(usuario);

  // Un solo inicio de sesión para toda la intranet (el de convivencia). Tras entrar se va SIEMPRE
  // a la portada con las aplicaciones, aunque se viniera de la dirección de un módulo (#/salidas…).
  if (!usuario) {
    return (
      <>
        <EntornoBanner />
        <LoginView onLoginSuccess={() => { irA(''); avisarCambioSesion(); }} titulo="Intranet IESBI" subtitulo="Aplicaciones del IES Blas Infante" />
        {esTemporadaNavidad() && <AdornoLogin />}
      </>
    );
  }

  const visibles = MODULOS.filter((m) => !m.soloPanel || permisos?.panel);
  const modulo = visibles.find((m) => m.id === ruta && m.disponible);
  const Componente = modulo && CARGADORES[modulo.id];
  if (!modulo || !Componente) return <Portada usuario={usuario} modulos={visibles} />;
  return (
    <>
      <BarraIntranet modulo={modulo.nombre} usuario={usuario} />
      <Suspense fallback={<div className="p-10 text-center text-slate-500">Cargando {modulo.nombre}…</div>}>
        <Componente />
      </Suspense>
    </>
  );
}
