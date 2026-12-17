import { etiquetaDeGrupo, grupoCentro } from '../../nucleo/grupos';
export interface Usuario {
  email: string;
  nombre: string;
  aula: string;
  directivo: boolean;
}

export interface Franja {
  bloque: 'BLOCK_1' | 'BLOCK_2' | 'RECREO' | 'FUERA';
  preferente: boolean;
  /** 1ª y 4ª hora: no se sale salvo excepción que autoriza el profesor */
  restringida?: boolean;
  nombre: string;
  desde: string;
  hasta: string;
}

export interface Salida {
  exit_id: string;
  alumno: string;
  nombre: string;
  apellidos: string;
  grupo: string;
  /** Edificio del grupo: A (cursos pares y 1º FP Básica) o B (el resto) */
  edificio?: 'A' | 'B';
  docente: string;
  docente_nombre?: string;
  /** Nombre y primer apellido (servidor 1.5.2 o posterior) */
  docente_corto?: string;
  inicio: number;
  fin: number | null;
  hora: string;
  hora_fin: string;
  bloque: string;
  preferente: boolean;
  justificacion: string;
  excepcional: boolean;
  justificacion_excepcional: string;
  estado: 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'NO_RETURN';
  cerrado_por: string;
  puede_anular: boolean;
}

export interface AlumnoGrupo {
  id: string;
  nombre: string;
  apellidos: string;
  salidas: { hora: string; docente: string; docente_nombre?: string; estado: string }[];
}

export interface Estado {
  ok: true;
  ahora: number;
  usuario: Usuario;
  franja: Franja;
  reloj_simulado: boolean;
  cupo: { global: number; edificio?: number; aula: number; minutos: number; min_justificacion: number; min_excepcional: number };
  /** Textos de las normas en uso (Salidas 1.7.0; Panel → Horario y normas). Sin ellos, los de siempre. */
  normas?: { jornada: string; recreo: string; recomendadas: string; restringidas: string };
  grupos: string[];
  grupo: string;
  /** Edificio del grupo elegido ('' si no hay grupo) */
  edificio?: 'A' | 'B' | '';
  grupo_horario: string;
  alumnos: AlumnoGrupo[];
  activas: Salida[];
}

/** "1ESO_A" → "1º ESO A", "2_FRIO" → "2º FRÍO": el nombre del grupo en Panel → Grupos. */
export function etiquetaGrupo(g: string): string {
  return etiquetaDeGrupo(g);
}

/**
 * Edificio de un grupo (Panel → Grupos). El servidor ya lo manda en cada salida y en el grupo elegido; esto es por si
 * falta: lo que dice el Panel o, si el grupo no está, la regla de siempre (A = cursos pares de ESO y Bachillerato y
 * 1º de FP Básica; B = el resto).
 */
export function edificioDe(grupo: string): 'A' | 'B' {
  const delPanel = grupoCentro(grupo);
  if (delPanel) return delPanel.edificio;
  const g = (grupo || '').toUpperCase();
  const m = /^(\d)/.exec(g);
  if (!m) return 'B';
  const curso = Number(m[1]);
  if (/ESO|BACH/.test(g)) return curso % 2 === 0 ? 'A' : 'B';
  return curso === 1 && /(_INF$|FPB)/.test(g) ? 'A' : 'B';
}
