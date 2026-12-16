/**
 * Reparto de los partes por trimestres para la memoria de convivencia.
 *
 * Si el curso tiene guardadas las fechas de inicio de cada trimestre (Panel del centro → Horarios, cuadrante de
 * guardias de Dirección), se usan esas fechas. Si no, se reparte por meses: Sep-Dic, Ene-Mar y Abr-Jun.
 * Un parte anterior al inicio del 1er trimestre cuenta en el 1º; uno posterior al fin de curso, en el 3º.
 */

export interface TramoTrimestre {
  titulo: string;
  rango: string;
  count: number;
}

const TITULOS = ['1er Trimestre', '2º Trimestre', '3er Trimestre'];

function dosCifras(n: number): string {
  return String(n).padStart(2, '0');
}

/** Día (AAAA-MM-DD, hora de España) de la fecha de un parte. */
export function diaDeFecha(fecha: string): string {
  const f = String(fecha || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(f)) return f;
  const d = new Date(f);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
}

function ddmm(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

function diaAnterior(dia: string): string {
  const d = new Date(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)) - 1);
  return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
}

/**
 * Fechas de inicio de los 3 trimestres del curso (p. ej. "2026/2027"), solo si las guardadas son de ese curso,
 * están en orden y son al menos tres. Si no, null.
 */
export function iniciosDelCurso(cursoAcademico: string, inicios: string[]): string[] | null {
  const y1 = parseInt(String(cursoAcademico || '').slice(0, 4), 10);
  if (!y1) return null;
  const validos = (inicios || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (validos.length < 3) return null;
  const tres = validos.slice(0, 3);
  const desde = `${y1}-08-01`;
  const hasta = `${y1 + 1}-07-31`;
  if (tres.some((d) => d < desde || d > hasta)) return null;
  return tres;
}

export function repartirPorTrimestres(fechas: string[], cursoAcademico: string, inicios: string[]): TramoTrimestre[] {
  const y1 = parseInt(String(cursoAcademico || '').slice(0, 4), 10) || new Date().getFullYear();
  const delPanel = iniciosDelCurso(cursoAcademico, inicios);
  const cortes = delPanel || [`${y1}-09-01`, `${y1 + 1}-01-01`, `${y1 + 1}-04-01`];
  const rangos = delPanel
    ? [
        `${ddmm(cortes[0])} - ${ddmm(diaAnterior(cortes[1]))}`,
        `${ddmm(cortes[1])} - ${ddmm(diaAnterior(cortes[2]))}`,
        `desde ${ddmm(cortes[2])}`,
      ]
    : ['Sep - Dic', 'Ene - Mar', 'Abr - Jun'];

  const cuenta = [0, 0, 0];
  (fechas || []).forEach((f) => {
    const dia = diaDeFecha(f);
    if (!dia) return;
    const i = dia >= cortes[2] ? 2 : dia >= cortes[1] ? 1 : 0;
    cuenta[i] += 1;
  });

  return TITULOS.map((titulo, i) => ({ titulo, rango: rangos[i], count: cuenta[i] }));
}
