import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { ES_ENTORNO_PRUEBAS } from '../config/entorno';
import type { Profesor } from '../modulos/convivencia/types/convivencia';
import { MenuUsuario } from './MenuUsuario';

/** Franja fina sobre cada módulo: volver a la portada, «Mi perfil» y cerrar sesión. No sale al imprimir. */
export const BarraIntranet: React.FC<{ modulo: string; usuario: Profesor }> = ({ modulo, usuario }) => (
  <div className="no-print w-full bg-slate-900 text-slate-100 text-xs">
    <div className="max-w-7xl mx-auto px-4 h-9 flex items-center gap-3">
      <a href="#/" className="flex items-center gap-1.5 font-semibold hover:text-sky-300 whitespace-nowrap shrink-0">
        <LayoutGrid className="w-3.5 h-3.5" />
        Intranet IESBI
      </a>
      <span className="text-slate-500">/</span>
      <span className="text-slate-300 truncate">{modulo}</span>
      <div className="ml-auto flex items-center gap-1 min-w-0">
        {ES_ENTORNO_PRUEBAS && <span className="text-amber-300 font-semibold mr-2 hidden sm:inline">PRUEBAS</span>}
        <MenuUsuario usuario={usuario} oscuro />
      </div>
    </div>
  </div>
);
