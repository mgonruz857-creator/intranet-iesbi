/**
 * Módulos de la intranet. Cada uno vive en src/modulos/<id> y se carga solo cuando se entra en él.
 * Para añadir uno: crear su carpeta, ponerlo aquí y en CARGADORES de src/App.tsx.
 */
import type { LucideIcon } from 'lucide-react';
import { ShieldCheck, DoorOpen, CalendarClock, Settings2, MonitorCog } from 'lucide-react';
import { ES_ENTORNO_PRUEBAS } from '../config/entorno';
import { SALIDAS_EN_EL_CENTRO, GUARDIAS_EN_EL_CENTRO } from '../config/modulosCentro';

// Módulos encendidos: los marca Panel → Módulos (17/12/2026; el servidor manda `modulos` en perfilIntranet y
// `modulos_centro` con los datos). Mientras no se hayan cambiado nunca en el panel, los de src/config/modulosCentro.ts
// (en PRUEBAS, todos encendidos). El servidor central aplica lo mismo (estadoModulos en appsScriptServidor.ts).
export type IdModuloOpcional = 'salidas' | 'guardias';
export const MODULOS_POR_DEFECTO: Record<IdModuloOpcional, boolean> = {
  salidas: ES_ENTORNO_PRUEBAS || SALIDAS_EN_EL_CENTRO,
  guardias: ES_ENTORNO_PRUEBAS || GUARDIAS_EN_EL_CENTRO,
};
let encendidos: Record<IdModuloOpcional, boolean> = { ...MODULOS_POR_DEFECTO };
const CLAVE_MODULOS = 'intranet_modulos_centro';

/** Pone en uso lo que dice el servidor ({ salidas: true, guardias: false }); lo que no venga, por defecto. */
export function aplicarModulosCentro(x: unknown, recordar = true): void {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  encendidos = {
    salidas: typeof o.salidas === 'boolean' ? o.salidas : MODULOS_POR_DEFECTO.salidas,
    guardias: typeof o.guardias === 'boolean' ? o.guardias : MODULOS_POR_DEFECTO.guardias,
  };
  if (recordar) {
    try { if (x) localStorage.setItem(CLAVE_MODULOS, JSON.stringify(encendidos)); else localStorage.removeItem(CLAVE_MODULOS); } catch { /* nada */ }
  }
}

export const moduloEncendido = (id: IdModuloOpcional) => encendidos[id];

(() => {
  let g: unknown = null;
  try { g = JSON.parse(localStorage.getItem(CLAVE_MODULOS) || 'null'); } catch { /* nada */ }
  aplicarModulosCentro(g, false);
})();

export type IdModulo = 'convivencia' | 'salidas' | 'guardias' | 'panel';

export interface Modulo {
  id: IdModulo;
  nombre: string;
  descripcion: string;
  icono: LucideIcon;
  disponible: boolean;
  /** Solo para los administradores del panel */
  soloPanel?: boolean;
}

export const MODULOS: Modulo[] = [
  {
    id: 'convivencia',
    nombre: 'Convivencia',
    descripcion: 'Partes, carnet de puntos, sanciones, Aula PAC y tutoría.',
    icono: ShieldCheck,
    disponible: true,
  },
  {
    id: 'salidas',
    nombre: 'Salidas al baño',
    descripcion: 'Autorizar y registrar las salidas del alumnado durante las clases.',
    icono: DoorOpen,
    get disponible() { return moduloEncendido('salidas'); },
  },
  {
    id: 'guardias',
    nombre: 'Guardias',
    descripcion: 'Ausencias del profesorado y cobertura de guardias.',
    icono: CalendarClock,
    get disponible() { return moduloEncendido('guardias'); },
  },
  {
    id: 'panel',
    nombre: 'Panel del centro',
    descripcion: 'Profesorado, alumnado, permisos, horarios, grupos, normas, módulos, copias y curso escolar.',
    icono: Settings2,
    disponible: true,
    soloPanel: true,
  },
];

/**
 * Apps del centro que no son de la intranet: la portada las muestra como tarjetas que abren
 * la app en una pestaña nueva. No comparten inicio de sesión ni datos con la intranet.
 */
export interface EnlaceExterno {
  id: string;
  nombre: string;
  descripcion: string;
  icono: LucideIcon;
  url: string;
}

export const ENLACES_EXTERNOS: EnlaceExterno[] = [
  {
    // App del Departamento de TDE (de otro compañero, con su propio servidor). 29/11/2026: de momento solo enlace.
    id: 'incidencias-tde',
    nombre: 'Incidencias TDE',
    descripcion: 'Avisar de averías de ordenadores, proyectores, pizarras digitales o red.',
    icono: MonitorCog,
    url: 'https://informaticablasinfante.github.io/incidencias-TDE/',
  },
];
