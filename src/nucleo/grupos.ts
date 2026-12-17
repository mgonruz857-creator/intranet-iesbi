/**
 * Grupos del centro, comunes a toda la intranet (17/12/2026, petición de Miguel Ángel: «que todo se pueda controlar
 * desde el panel de control»). Se editan en Panel → Grupos y los guarda el servidor central (`grupos_centro`).
 * Mientras no se hayan guardado nunca, valen GRUPOS_POR_DEFECTO (los 30 grupos de siempre y los de solo horario).
 *
 * - LISTA_GRUPOS_OFICIALES: grupos de Convivencia en uso (ESO, Bachillerato, FP Básica y ciclos). Es la misma lista
 *   (el mismo array) que exporta convivencia; se rellena de nuevo, sin cambiar de array, al recibir la del servidor.
 * - GRUPOS_SOLO_HORARIO: grupos que solo cuentan para horarios y guardias (Avanza21, aula de autismo, PTVAL…).
 * - Los grupos retirados no salen en las listas para elegir, pero conservan su nombre en el historial.
 * El código de un grupo no cambia nunca (lo llevan los alumnos, los partes y los horarios).
 */

export type EtapaGrupo = 'ESO' | 'BACHILLERATO' | 'FPB' | 'CICLOS' | 'SOLO_HORARIO';

export interface GrupoCentro {
  codigo: string;
  etiqueta: string;
  etapa: EtapaGrupo;
  descripcion: string;
  /** Edificio en Salidas al baño (cada edificio tiene su cupo de alumnos fuera a la vez). */
  edificio: 'A' | 'B';
  /** Grupo conflictivo en el reparto de Guardias (se reparte entre todos). */
  conflictivo: boolean;
  /** false = retirado: no sale para elegir, pero su historial se conserva. */
  activo: boolean;
  /** Otras formas de escribirlo (como viene en Séneca o en el listado de alumnado). */
  seneca: string[];
}

export interface InfoGrupoDetallada {
  codigo: string;
  etiqueta: string;
  etapa: 'CICLOS' | 'ESO' | 'BACHILLERATO' | 'FPB';
  descripcion: string;
}

export const ETAPAS: { valor: EtapaGrupo; nombre: string }[] = [
  { valor: 'ESO', nombre: 'ESO' },
  { valor: 'BACHILLERATO', nombre: 'Bachillerato' },
  { valor: 'FPB', nombre: 'FP Básica' },
  { valor: 'CICLOS', nombre: 'Ciclo formativo' },
  { valor: 'SOLO_HORARIO', nombre: 'Solo horarios (sin Convivencia ni Salidas)' },
];

const g = (codigo: string, etiqueta: string, etapa: EtapaGrupo, descripcion: string, edificio: 'A' | 'B',
  conflictivo: boolean, seneca: string[] = []): GrupoCentro => ({ codigo, etiqueta, etapa, descripcion, edificio, conflictivo, activo: true, seneca });

const eso = (n: number, l: string) => g(`${n}ESO_${l}`, `${n}º ESO ${l}`, 'ESO', `${n}º Educación Secundaria Obligatoria ${l}`,
  n % 2 === 0 ? 'A' : 'B', ['3ESO_A', '3ESO_C', '4ESO_A'].includes(`${n}ESO_${l}`));
const bach = (n: number, l: string) => g(`${n}BACH_${l}`, `${n}º BACH ${l}`, 'BACHILLERATO', `${n}º Bachillerato Grupo ${l}`,
  n % 2 === 0 ? 'A' : 'B', false);
const LETRAS = ['A', 'B', 'C', 'D'];

/**
 * Los grupos de siempre, con el edificio y los conflictivos que estaban fijados en el programa hasta el 17/12/2026:
 * edificio A = cursos pares de ESO y Bachillerato y 1º de FP Básica; B = el resto. Conflictivos: toda la FP y la
 * FP Básica, 3º ESO A, 3º ESO C y 4º ESO A.
 */
export const GRUPOS_POR_DEFECTO: GrupoCentro[] = [
  g('1_FRIO', '1º FRÍO', 'CICLOS', '1º Ciclo Formativo Instalaciones Frigoríficas y Climatización', 'B', true, ['1ºFRI CME']),
  g('2_FRIO', '2º FRÍO', 'CICLOS', '2º Ciclo Formativo Instalaciones Frigoríficas y Climatización', 'B', true, ['2ºFRI CME']),
  g('1_INF', '1º INF (FP Básica)', 'FPB', '1º FP Básica Informática (1º INF)', 'A', true, ['1º FPB']),
  g('2_INF', '2º INF (FP Básica)', 'FPB', '2º FP Básica Informática (2º INF)', 'B', true, ['2º FPB']),
  g('1_CALOR', '1º CALOR', 'CICLOS', '1º Ciclo Formativo Instalaciones de Producción de Calor', 'B', true, ['1ºCAL CME']),
  g('2_CALOR', '2º CALOR', 'CICLOS', '2º Ciclo Formativo Instalaciones de Producción de Calor', 'B', true, ['2ºCAL CME']),
  ...[1, 2, 3, 4].flatMap((n) => LETRAS.map((l) => eso(n, l))),
  ...[1, 2].flatMap((n) => LETRAS.map((l) => bach(n, l))),
  g('AVANZA21', 'Avanza21', 'SOLO_HORARIO', 'Programa Avanza21', 'B', false, ['AVANZ', 'AVANZ EE']),
  g('AUTISMO', 'Aula de autismo', 'SOLO_HORARIO', 'Aula específica de autismo (TEA)', 'B', false, ['AEE', 'AEEA', 'AEA']),
  g('PTVAL', 'PTVAL', 'SOLO_HORARIO', 'Programa de Tránsito a la Vida Adulta y Laboral', 'B', false, ['PTVAL']),
];

/** Grupos de Convivencia en uso (mismo array durante toda la sesión: se vacía y se rellena). */
export const LISTA_GRUPOS_OFICIALES: InfoGrupoDetallada[] = [];
/** Grupos que solo cuentan para los horarios (mismo array durante toda la sesión). */
export const GRUPOS_SOLO_HORARIO: { codigo: string; etiqueta: string; descripcion: string }[] = [];

let todos: GrupoCentro[] = [];
const CLAVE_LOCAL = 'intranet_grupos_centro';
const ETAPAS_VALIDAS = new Set(ETAPAS.map((e) => e.valor));

/** Lista revisada: sin códigos repetidos ni datos raros. Devuelve null si no sirve (se usan los de siempre). */
export function limpiarGruposCentro(lista: unknown): GrupoCentro[] | null {
  if (!Array.isArray(lista) || !lista.length) return null;
  const vistos = new Set<string>();
  const out: GrupoCentro[] = [];
  for (const x of lista as Partial<GrupoCentro>[]) {
    const codigo = String(x?.codigo || '').trim();
    if (!codigo || vistos.has(codigo) || !ETAPAS_VALIDAS.has(x?.etapa as EtapaGrupo)) continue;
    vistos.add(codigo);
    out.push({
      codigo,
      etiqueta: String(x.etiqueta || codigo).trim().slice(0, 40),
      etapa: x.etapa as EtapaGrupo,
      descripcion: String(x.descripcion || '').trim().slice(0, 120),
      edificio: x.edificio === 'A' ? 'A' : 'B',
      conflictivo: x.conflictivo === true,
      activo: x.activo !== false,
      seneca: Array.isArray(x.seneca) ? x.seneca.map((s) => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 10) : [],
    });
  }
  return out.length ? out : null;
}

/**
 * Cada grupo junto a los de su misma etapa y curso (un 1º ESO E nuevo, detrás de 1º ESO D), y dentro de ellos por
 * código. Los bloques (etapa + curso) quedan en el orden en que aparecen por primera vez en la lista.
 */
export function ordenarGrupos(lista: GrupoCentro[]): GrupoCentro[] {
  const bloque = (x: GrupoCentro) => `${x.etapa}|${(/^\d+/.exec(x.codigo) || [''])[0]}`;
  const orden = new Map<string, number>();
  lista.forEach((x) => { if (!orden.has(bloque(x))) orden.set(bloque(x), orden.size); });
  return [...lista].sort((a, b) => (orden.get(bloque(a))! - orden.get(bloque(b))!)
    || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
}

/** Pone en uso la lista del servidor (o la de siempre si no hay ninguna guardada). */
export function aplicarGruposCentro(lista: unknown, recordar = true): void {
  const limpia = limpiarGruposCentro(lista);
  todos = ordenarGrupos(limpia || GRUPOS_POR_DEFECTO.map((x) => ({ ...x, seneca: [...x.seneca] })));
  LISTA_GRUPOS_OFICIALES.splice(0, LISTA_GRUPOS_OFICIALES.length,
    ...todos.filter((x) => x.activo && x.etapa !== 'SOLO_HORARIO')
      .map((x) => ({ codigo: x.codigo, etiqueta: x.etiqueta, etapa: x.etapa as InfoGrupoDetallada['etapa'], descripcion: x.descripcion })));
  GRUPOS_SOLO_HORARIO.splice(0, GRUPOS_SOLO_HORARIO.length,
    ...todos.filter((x) => x.activo && x.etapa === 'SOLO_HORARIO').map((x) => ({ codigo: x.codigo, etiqueta: x.etiqueta, descripcion: x.descripcion })));
  if (recordar) {
    try {
      if (limpia) localStorage.setItem(CLAVE_LOCAL, JSON.stringify(limpia)); else localStorage.removeItem(CLAVE_LOCAL);
    } catch { /* sin almacenamiento */ }
  }
}

/** Todos los grupos, también los retirados. */
export function gruposCentro(): GrupoCentro[] { return todos; }

export function grupoCentro(codigo: string | undefined | null): GrupoCentro | undefined {
  if (!codigo) return undefined;
  return todos.find((x) => x.codigo === codigo);
}

/** Etapa del grupo (también de los retirados), o null si no es ningún grupo del centro. */
export function etapaDeGrupo(codigo: string | undefined | null): EtapaGrupo | null {
  return grupoCentro(codigo)?.etapa || null;
}

/** «1ESO_A» → «1º ESO A»; si no es un grupo conocido, se pone bonito el código. */
export function etiquetaDeGrupo(codigo: string | undefined | null): string {
  if (!codigo) return '';
  const x = grupoCentro(codigo);
  if (x) return x.etiqueta;
  let m = /^(\d)(ESO|BACH)_([A-Z])$/.exec(codigo);
  if (m) return `${m[1]}º ${m[2]} ${m[3]}`;
  m = /^(\d)_(.+)$/.exec(codigo);
  if (m) return `${m[1]}º ${m[2]}`;
  return codigo;
}

/** Texto sin tildes, mayúsculas y solo letras y cifras («1º E.S.O. A» → «1ESOA»), para comparar. */
export function claveTextoGrupo(texto: string): string {
  return String(texto || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');
}

/** Grupo en uso cuyo código, nombre u otra forma (Séneca) coincide con el texto, o undefined. */
export function grupoPorTexto(texto: string, soloConvivencia = false): GrupoCentro | undefined {
  const t = claveTextoGrupo(texto);
  if (!t) return undefined;
  return todos.find((x) => x.activo && (!soloConvivencia || x.etapa !== 'SOLO_HORARIO') &&
    [x.codigo, x.etiqueta, ...x.seneca].some((s) => claveTextoGrupo(s) === t));
}

/**
 * Código para un grupo nuevo: ESO y Bachillerato «1ESO_E», «2BACH_E»; FP «1_DAM»; solo horario «AULA_TEA».
 * curso = 1..4 (0 en los de solo horario); nombre = letra (ESO/Bachillerato) o nombre corto (resto).
 */
export function codigoGrupoNuevo(etapa: EtapaGrupo, curso: number, nombre: string): string {
  const n = claveTextoGrupo(nombre).slice(0, 12);
  if (!n) return '';
  if (etapa === 'ESO') return curso >= 1 && curso <= 4 ? `${curso}ESO_${n}` : '';
  if (etapa === 'BACHILLERATO') return curso >= 1 && curso <= 2 ? `${curso}BACH_${n}` : '';
  if (etapa === 'SOLO_HORARIO') return n;
  return curso >= 1 && curso <= 4 ? `${curso}_${n}` : '';
}

// Al cargar: la última lista recibida del servidor en este navegador, o la de siempre
(() => {
  let guardada: unknown = null;
  try { guardada = JSON.parse(localStorage.getItem(CLAVE_LOCAL) || 'null'); } catch { /* nada */ }
  aplicarGruposCentro(guardada, false);
})();
