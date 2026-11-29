import React, { useState } from 'react';
import { LogOut, UserCog } from 'lucide-react';
import type { Profesor } from '../modulos/convivencia/types/convivencia';
import { MiPerfilModal } from '../modulos/convivencia/components/MiPerfilModal';
import { cerrarSesionIntranet } from './accesoUnico';
import { avisarCambioSesion } from './sesion';

/** Lo escucha convivencia para refrescar el usuario y los datos cuando el docente cambia su perfil. */
export const EVENTO_PERFIL_INTRANET = 'intranet-perfil';

/**
 * «Mi perfil» y «Cerrar sesión» de la intranet (29/11/2026): el mismo sitio desde la portada y desde
 * cualquier apartado. Los datos del docente se guardan en el servidor central.
 */
export const MenuUsuario: React.FC<{ usuario: Profesor; oscuro?: boolean }> = ({ usuario, oscuro }) => {
  const [abierto, setAbierto] = useState(false);
  const nombre = [usuario.nombre, usuario.apellidos].filter(Boolean).join(' ');
  const boton = oscuro
    ? 'flex items-center justify-center gap-1.5 px-2 py-1 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 rounded-lg hover:bg-slate-700 hover:text-sky-300 cursor-pointer'
    : 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 cursor-pointer';
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} title="Mi perfil: nombre, departamento, tutoría y contraseña"
        className={`${boton} min-w-0 ${oscuro ? '' : 'hover:bg-sky-50 hover:text-sky-800'}`}>
        <UserCog className="w-4 h-4 shrink-0" />
        <span className="truncate max-w-[12rem] sm:max-w-xs">{nombre || 'Mi perfil'}</span>
        <span className="sr-only"> (Mi perfil)</span>
      </button>
      <button type="button" onClick={cerrarSesionIntranet} aria-label="Cerrar sesión" className={`${boton} ${oscuro ? '' : 'hover:bg-red-50 hover:text-red-700'}`}>
        <LogOut className="w-4 h-4 shrink-0" />
        <span className={oscuro ? 'hidden sm:inline' : ''}>Cerrar sesión</span>
      </button>
      {abierto && (
        <MiPerfilModal
          currentUser={usuario}
          onClose={() => setAbierto(false)}
          onProfileUpdated={() => {
            avisarCambioSesion();
            window.dispatchEvent(new Event(EVENTO_PERFIL_INTRANET));
          }}
        />
      )}
    </>
  );
};
