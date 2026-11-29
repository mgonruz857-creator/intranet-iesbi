/**
 * Módulos de la intranet. Cada uno vive en src/modulos/<id> y se carga solo cuando se entra en él.
 * Para añadir uno: crear su carpeta, ponerlo aquí y en CARGADORES de src/App.tsx.
 */
import type { LucideIcon } from 'lucide-react';
import { ShieldCheck, DoorOpen, CalendarClock, Settings2, MonitorCog } from 'lucide-react';
import { ES_ENTORNO_PRUEBAS } from '../config/entorno';
import { SALIDAS_EN_EL_CENTRO, GUARDIAS_EN_EL_CENTRO } from '../config/modulosCentro';

// Módulos encendidos en el centro: src/config/modulosCentro.ts (lo usan también el servidor y la web)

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
    disponible: ES_ENTORNO_PRUEBAS || SALIDAS_EN_EL_CENTRO,
  },
  {
    id: 'guardias',
    nombre: 'Guardias',
    descripcion: 'Ausencias del profesorado y cobertura de guardias.',
    icono: CalendarClock,
    disponible: ES_ENTORNO_PRUEBAS || GUARDIAS_EN_EL_CENTRO,
  },
  {
    id: 'panel',
    nombre: 'Panel del centro',
    descripcion: 'Profesorado, permisos de cada módulo y horarios.',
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
