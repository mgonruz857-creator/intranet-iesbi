/**
 * Horario del centro y normas de Salidas al baño, comunes a toda la intranet (17/12/2026, fase 2 de «que todo se
 * pueda controlar desde el panel de control»). Se editan en Panel → Horario y normas y los guarda el servidor central
 * (`normas_centro`). Mientras no se hayan guardado nunca, valen NORMAS_POR_DEFECTO (lo que estaba fijo en el
 * programa: 1ª 08:30 … 6ª 14:00-15:00, recreo 11:30-12:00; en Salidas 3ª y 5ª recomendadas, 1ª y 4ª sin salidas
 * salvo excepción, 2 fuera por edificio, 1 por aula y 5 minutos para volver).
 *
 * El servidor de Salidas aplica la misma regla en `normasSalidas_` (servidores/salidas/Code.gs): si cambia una,
 * cambiar la otra.
 */

/** RECOMENDADA = sin motivo; MOTIVO = con motivo; NO = no se sale, salvo excepción del profesor con motivo. */
export type SalidaHora = 'RECOMENDADA' | 'MOTIVO' | 'NO';

export interface HoraJornada { desde: string; hasta: string; salidas: SalidaHora }

export interface NormasCentro {
  /** Las 6 horas de clase, en orden (1ª … 6ª). */
  horas: HoraJornada[];
  recreo: { desde: string; hasta: string };
  salidas: { porEdificio: number; porAula: number; minutos: number };
}

export const NUM_HORAS = 6;

export const NORMAS_POR_DEFECTO: NormasCentro = {
  horas: [
    { desde: '08:30', hasta: '09:30', salidas: 'NO' },
    { desde: '09:30', hasta: '10:30', salidas: 'MOTIVO' },
    { desde: '10:30', hasta: '11:30', salidas: 'RECOMENDADA' },
    { desde: '12:00', hasta: '13:00', salidas: 'NO' },
    { desde: '13:00', hasta: '14:00', salidas: 'RECOMENDADA' },
    { desde: '14:00', hasta: '15:00', salidas: 'MOTIVO' },
  ],
  recreo: { desde: '11:30', hasta: '12:00' },
  salidas: { porEdificio: 2, porAula: 1, minutos: 5 },
};

const SALIDAS_VALIDAS: SalidaHora[] = ['RECOMENDADA', 'MOTIVO', 'NO'];

/** "8:30" → 510; null si no es una hora válida. */
export function minutosDe(hora: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hora ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  return h <= 23 && mi <= 59 ? h * 60 + mi : null;
}

export const textoHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const normalHora = (h: unknown) => { const m = minutosDe(h); return m === null ? '' : textoHora(m); };

/**
 * Comprueba unas normas. Devuelve la lista de problemas (vacía si están bien). Reglas: 6 horas con inicio antes que
 * fin, cada una empieza cuando o después de que acabe la anterior, recreo entre dos horas (después de alguna y antes
 * de alguna), cupos de 1 a 20 y minutos de 1 a 60.
 */
export function problemasNormas(n: NormasCentro): string[] {
  const p: string[] = [];
  if (!Array.isArray(n?.horas) || n.horas.length !== NUM_HORAS) return [`Tienen que ser ${NUM_HORAS} horas.`];
  let anterior = -1;
  n.horas.forEach((h, i) => {
    const d = minutosDe(h.desde), a = minutosDe(h.hasta);
    if (d === null || a === null) { p.push(`${i + 1}ª hora: escriba las horas como 08:30.`); return; }
    if (d >= a) p.push(`${i + 1}ª hora: el final tiene que ser después del inicio.`);
    if (d < anterior) p.push(`${i + 1}ª hora: empieza antes de que acabe la ${i}ª.`);
    anterior = a;
    if (!SALIDAS_VALIDAS.includes(h.salidas)) p.push(`${i + 1}ª hora: elija qué se permite en Salidas.`);
  });
  const rd = minutosDe(n.recreo?.desde), ra = minutosDe(n.recreo?.hasta);
  if (rd === null || ra === null) p.push('Recreo: escriba las horas como 11:30.');
  else {
    if (rd >= ra) p.push('Recreo: el final tiene que ser después del inicio.');
    const antes = n.horas.filter((h) => (minutosDe(h.hasta) ?? 0) <= rd).length;
    const despues = n.horas.filter((h) => (minutosDe(h.desde) ?? 0) >= ra).length;
    if (antes === 0 || despues === 0 || antes + despues !== NUM_HORAS) p.push('Recreo: tiene que quedar entre dos horas de clase, sin pisar ninguna.');
  }
  const ent = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
  if (!ent(n.salidas?.porEdificio, 1, 20)) p.push('Salidas: máximo fuera por edificio entre 1 y 20.');
  if (!ent(n.salidas?.porAula, 1, 20)) p.push('Salidas: máximo fuera por aula entre 1 y 20.');
  if (!ent(n.salidas?.minutos, 1, 60)) p.push('Salidas: minutos para volver entre 1 y 60.');
  return p;
}

/** Normas revisadas (horas como «08:30», números enteros), o null si no sirven (se usan las de siempre). */
export function limpiarNormas(x: unknown): NormasCentro | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Partial<NormasCentro>;
  const n: NormasCentro = {
    horas: Array.isArray(o.horas) ? o.horas.map((h) => ({
      desde: normalHora(h?.desde), hasta: normalHora(h?.hasta),
      salidas: SALIDAS_VALIDAS.includes(h?.salidas as SalidaHora) ? h.salidas as SalidaHora : 'MOTIVO',
    })) : [],
    recreo: { desde: normalHora(o.recreo?.desde), hasta: normalHora(o.recreo?.hasta) },
    salidas: {
      porEdificio: Number(o.salidas?.porEdificio), porAula: Number(o.salidas?.porAula), minutos: Number(o.salidas?.minutos),
    },
  };
  return problemasNormas(n).length ? null : n;
}

export const copiaNormas = (n: NormasCentro): NormasCentro => JSON.parse(JSON.stringify(n));

let actuales: NormasCentro = copiaNormas(NORMAS_POR_DEFECTO);
let guardadas = false;
const CLAVE_LOCAL = 'intranet_normas_centro';

/** Pone en uso las normas del servidor (o las de siempre si no hay ningunas guardadas). */
export function aplicarNormasCentro(x: unknown, recordar = true): void {
  const limpia = limpiarNormas(x);
  guardadas = !!limpia;
  actuales = limpia || copiaNormas(NORMAS_POR_DEFECTO);
  if (recordar) {
    try {
      if (limpia) localStorage.setItem(CLAVE_LOCAL, JSON.stringify(limpia)); else localStorage.removeItem(CLAVE_LOCAL);
    } catch { /* sin almacenamiento */ }
  }
}

export function normasCentro(): NormasCentro { return actuales; }
export function normasGuardadas(): boolean { return guardadas; }

/** Inicio y fin de la hora n (1 … 6), p. ej. ['08:30', '09:30']. */
export function franjaHora(n: number): [string, string] | undefined {
  const h = actuales.horas[n - 1];
  return h ? [h.desde, h.hasta] : undefined;
}

/** «3ª y 5ª», «1ª, 2ª y 4ª»… (vacío si ninguna). */
export function listaHoras(horas: number[]): string {
  const t = horas.map((n) => `${n}ª`);
  return t.length <= 1 ? t.join('') : `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}`;
}

// Al cargar: las últimas normas recibidas del servidor en este navegador, o las de siempre
(() => {
  let guardada: unknown = null;
  try { guardada = JSON.parse(localStorage.getItem(CLAVE_LOCAL) || 'null'); } catch { /* nada */ }
  aplicarNormasCentro(guardada, false);
})();
