/**
 * Cuadrante de guardias de Dirección (Excel «EQUIPOS DE GUARDIA TODO EL CURSO», 09/12/2026).
 *
 * Una hoja por trimestre. Fila de cabecera con LUNES … VIERNES; en la columna A, la hora («1 (8:30-9:30)») y debajo,
 * una fila por docente de guardia hasta la hora siguiente. En cada celda, el nombre del docente:
 *  - «(PAC)» junto al nombre: esa guardia es en el aula PAC (no cubre ausencias). Solo viene marcado en el 1er
 *    trimestre; en los demás son las mismas personas (confirmado por Miguel Ángel), así que se heredan.
 *  - Texto en rojo: guardia que ese docente pierde ese trimestre por tener guardia de recreo (no la hace).
 *
 * Se lee el archivo tal cual (es un .zip con XML) porque la librería de hojas de cálculo no da el color de la letra.
 */
import * as XLSX from 'xlsx';
import { normalizarNombre } from './horarioSeneca';
import { franjaHora } from '../jornada.ts';

export type TipoCuadrante = 'GUARDIA' | 'GUARDIA_PAC' | 'PIERDE';

export interface CeldaCuadrante {
  nombre: string;   // como viene en el Excel, sin «(PAC)»
  clave: string;    // nombre normalizado (para emparejarlo con el profesorado)
  dia: number;      // 1-5
  hora: number;     // 1-6
  desde: string;    // 'HH:mm'
  hasta: string;
  tipo: TipoCuadrante;
  pacHeredado?: boolean;
}

export interface TrimestreCuadrante { numero: number; hoja: string; celdas: CeldaCuadrante[] }

/** Horas del centro por si la columna A no trae la franja (las de Panel → Horario y normas; estas, si faltan). */
export const HORAS_CENTRO: Record<number, [string, string]> = {
  1: ['08:30', '09:30'], 2: ['09:30', '10:30'], 3: ['10:30', '11:30'], 4: ['12:00', '13:00'], 5: ['13:00', '14:00'], 6: ['14:00', '15:00'],
};

const DIAS: Record<string, number> = { LUNES: 1, MARTES: 2, MIERCOLES: 3, JUEVES: 4, VIERNES: 5 };

// ─────────────── Lectura del .xlsx ───────────────

const ent = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
const attr = (xml: string, nombre: string) => { const m = new RegExp('\\b' + nombre + '="([^"]*)"').exec(xml); return m ? ent(m[1]) : ''; };
/** Rojo (o casi): «FFFF0000», «FFE00000»… */
const ROJO = (c: string) => {
  const m = /^(?:[0-9A-F]{2})?([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i.exec(c || '');
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return r >= 0xC0 && g <= 0x50 && b <= 0x50;
};

/** Trozo de texto con su color (true = rojo). */
interface Trozo { t: string; rojo: boolean | null } // null = sin color propio (el de la celda)

function trozosDe(xml: string): Trozo[] {
  if (!/<r>|<r /.test(xml)) {
    const t = [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => ent(m[1])).join('');
    return [{ t, rojo: null }];
  }
  return [...xml.matchAll(/<r>([\s\S]*?)<\/r>/g)].map((m) => {
    const rpr = /<rPr>([\s\S]*?)<\/rPr>/.exec(m[1]);
    const color = rpr ? /<color\b[^>]*\/?>/.exec(rpr[1]) : null;
    const rgb = color ? attr(color[0], 'rgb') : '';
    const t = [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => ent(x[1])).join('');
    return { t, rojo: color ? (rgb ? ROJO(rgb) : false) : null };
  });
}

interface Hoja { nombre: string; celdas: Map<string, { trozos: Trozo[]; rojo: boolean }> }

function columnaFila(ref: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) return [0, 0];
  let c = 0;
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
  return [c, Number(m[2])];
}

export function leerXlsx(datos: ArrayBuffer | Uint8Array): Hoja[] {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  // En el navegador viene como exportación con nombre; en Node (pruebas), dentro de «default»
  const CFB = (XLSX as unknown as { CFB?: typeof XLSX.CFB }).CFB || (XLSX as unknown as { default: typeof XLSX }).default.CFB;
  const zip = CFB.read(bytes, { type: 'buffer' } as never);
  const leer = (ruta: string) => {
    const f = CFB.find(zip, ruta) || CFB.find(zip, '/' + ruta);
    if (!f || !f.content) return '';
    return new TextDecoder('utf-8').decode(f.content as Uint8Array);
  };
  const libro = leer('xl/workbook.xml');
  if (!libro) throw new Error('No es un archivo de Excel (.xlsx).');
  const rels: Record<string, string> = {};
  for (const m of leer('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) rels[attr(m[0], 'Id')] = attr(m[0], 'Target');
  const compartidos = [...leer('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => trozosDe(m[1]));
  const estilos = leer('xl/styles.xml');
  const fuentes = [...((/<fonts\b[\s\S]*?<\/fonts>/.exec(estilos) || [''])[0]).matchAll(/<font\b[\s\S]*?<\/font>|<font\b[^>]*\/>/g)]
    .map((m) => { const c = /<color\b[^>]*\/?>/.exec(m[0]); return c ? ROJO(attr(c[0], 'rgb')) : false; });
  const xfs = [...((/<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(estilos) || [''])[0]).matchAll(/<xf\b[^>]*>/g)]
    .map((m) => fuentes[Number(attr(m[0], 'fontId') || 0)] || false);

  const hojas: Hoja[] = [];
  for (const m of libro.matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = attr(m[0], 'name');
    const id = attr(m[0], 'r:id');
    let ruta = rels[id] || '';
    ruta = ruta.startsWith('/') ? ruta.slice(1) : 'xl/' + ruta.replace(/^\.\//, '');
    const xml = leer(ruta);
    const celdas = new Map<string, { trozos: Trozo[]; rojo: boolean }>();
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const a = c[1], dentro = c[2] || '';
      const ref = attr(a, 'r'), t = attr(a, 't'), s = Number(attr(a, 's') || 0);
      let trozos: Trozo[] = [];
      if (t === 's') trozos = compartidos[Number((/<v>([\s\S]*?)<\/v>/.exec(dentro) || [])[1])] || [];
      else if (t === 'inlineStr') trozos = trozosDe((/<is>([\s\S]*?)<\/is>/.exec(dentro) || ['', ''])[1]);
      else { const v = /<v>([\s\S]*?)<\/v>/.exec(dentro); if (v) trozos = [{ t: ent(v[1]), rojo: null }]; }
      if (trozos.some((x) => x.t.trim())) celdas.set(ref, { trozos, rojo: xfs[s] || false });
    }
    hojas.push({ nombre, celdas });
  }
  return hojas;
}

// ─────────────── Interpretación ───────────────

/** «Laura Álvarez (FOL) (PAC)» → clave «LAURA ALVAREZ FOL» (sin PAC, sin paréntesis, sin tildes). */
export function claveNombre(s: string): string {
  return normalizarNombre(String(s).replace(/\(\s*PAC\s*\)/gi, ' ').replace(/[().,]/g, ' ')).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
}

const texto = (s: string) => s.replace(/\(\s*PAC\s*\)/gi, ' ').replace(/\s+/g, ' ').trim();

/** Líneas de una celda (puede haber dos nombres en líneas distintas), cada una con su color. */
function lineas(celda: { trozos: Trozo[]; rojo: boolean }): { t: string; rojo: boolean }[] {
  const out: { t: string; rojo: boolean }[] = [];
  let actual = '', roja = false, negra = false;
  const cerrar = () => { if (actual.trim()) out.push({ t: actual, rojo: roja && !negra }); actual = ''; roja = false; negra = false; };
  for (const tr of celda.trozos) {
    const color = tr.rojo === null ? celda.rojo : tr.rojo;
    const partes = tr.t.split(/\r?\n/);
    partes.forEach((p, i) => {
      if (i > 0) cerrar();
      actual += p;
      // «(PAC)» suele ir en azul: no cuenta para decidir si el nombre está en rojo
      const sinPac = p.replace(/\(\s*PAC\s*\)/gi, '').trim();
      if (sinPac) { if (color) roja = true; else negra = true; }
    });
  }
  cerrar();
  return out;
}

export function interpretarCuadranteDireccion(hojas: Hoja[]): TrimestreCuadrante[] {
  const trimestres: TrimestreCuadrante[] = [];
  hojas.forEach((h, k) => {
    // Cabecera: la fila con los días de la semana
    const columnas: Record<number, number> = {};
    let filaCab = 0;
    for (const [ref, c] of h.celdas) {
      const d = DIAS[normalizarNombre(c.trozos.map((x) => x.t).join(''))];
      if (!d) continue;
      const [col, fila] = columnaFila(ref);
      if (!filaCab || fila === filaCab) { filaCab = fila; columnas[col] = d; }
    }
    if (!filaCab) return;
    const filas = new Map<number, Map<number, { trozos: Trozo[]; rojo: boolean }>>();
    for (const [ref, c] of h.celdas) {
      const [col, fila] = columnaFila(ref);
      if (fila <= filaCab) continue;
      if (!filas.has(fila)) filas.set(fila, new Map());
      filas.get(fila)!.set(col, c);
    }
    const celdas: CeldaCuadrante[] = [];
    let hora = 0, desde = '', hasta = '';
    [...filas.keys()].sort((a, b) => a - b).forEach((f) => {
      const fila = filas.get(f)!;
      const a = fila.get(1);
      if (a) {
        const t = a.trozos.map((x) => x.t).join('').trim();
        const m = /^(\d)\s*(?:ª|º|°)?\s*(?:\((\d{1,2})[:.](\d{2})\s*-\s*(\d{1,2})[:.](\d{2})\))?/.exec(t);
        if (m && Number(m[1]) >= 1 && Number(m[1]) <= 6) {
          hora = Number(m[1]);
          const hh = (x: string, y: string) => x.padStart(2, '0') + ':' + y;
          [desde, hasta] = m[2] ? [hh(m[2], m[3]), hh(m[4], m[5])] : (franjaHora(hora) || HORAS_CENTRO[hora]);
        } else if (t) hora = 0; // leyenda u otra cosa: deja de leer hasta la hora siguiente
      }
      if (!hora) return;
      Object.entries(columnas).forEach(([col, dia]) => {
        const c = fila.get(Number(col));
        if (!c) return;
        lineas(c).forEach((l) => {
          const nombre = texto(l.t);
          const clave = claveNombre(l.t);
          if (!clave) return;
          const pac = /\(\s*PAC\s*\)/i.test(l.t);
          celdas.push({ nombre, clave, dia, hora, desde, hasta, tipo: l.rojo ? 'PIERDE' : pac ? 'GUARDIA_PAC' : 'GUARDIA' });
        });
      });
    });
    const n = /([123])/.exec(h.nombre);
    trimestres.push({ numero: n ? Number(n[1]) : k + 1, hoja: h.nombre, celdas });
  });
  trimestres.sort((a, b) => a.numero - b.numero);
  // Aula PAC: si un trimestre no trae ninguna marca, se heredan las del anterior (mismas personas en la misma franja)
  trimestres.forEach((t, i) => {
    if (i === 0 || t.celdas.some((c) => c.tipo === 'GUARDIA_PAC')) return;
    const base = trimestres.slice(0, i).reverse().find((x) => x.celdas.some((c) => c.tipo === 'GUARDIA_PAC'));
    if (!base) return;
    const pac = new Set(base.celdas.filter((c) => c.tipo === 'GUARDIA_PAC').map((c) => c.clave + '|' + c.dia + '|' + c.hora));
    t.celdas.forEach((c) => { if (c.tipo === 'GUARDIA' && pac.has(c.clave + '|' + c.dia + '|' + c.hora)) { c.tipo = 'GUARDIA_PAC'; c.pacHeredado = true; } });
  });
  return trimestres;
}

export function leerCuadranteDireccion(datos: ArrayBuffer | Uint8Array): TrimestreCuadrante[] {
  const t = interpretarCuadranteDireccion(leerXlsx(datos));
  if (!t.length || !t.some((x) => x.celdas.length)) {
    throw new Error('No se encuentra el cuadrante: cada hoja debe tener una fila con LUNES … VIERNES y las horas en la columna A.');
  }
  return t;
}

// ─────────────── Emparejar nombres con el profesorado ───────────────

/** Diminutivos habituales → nombres con los que pueden aparecer en el alta. */
const DIMINUTIVOS: Record<string, string[]> = {
  PACO: ['FRANCISCO'], FCO: ['FRANCISCO'], FRANCIS: ['FRANCISCO', 'FRANCISCA'], PAQUI: ['FRANCISCA'], CURRO: ['FRANCISCO'],
  TONI: ['ANTONIO', 'ANTONIA'], TONO: ['ANTONIO'], TONA: ['ANTONIA'], INMA: ['INMACULADA'], ENCARNI: ['ENCARNACION'], ENCARNA: ['ENCARNACION'],
  LOLES: ['DOLORES'], LOLA: ['DOLORES'], LOLI: ['DOLORES'], MARIBEL: ['ISABEL', 'MARIA'], ASUN: ['ASUNCION'], NATI: ['NATIVIDAD', 'NATALIA'],
  SUSI: ['SUSANA', 'JESUS', 'MARIA'], RAFA: ['RAFAEL'], PEPE: ['JOSE'], PEPA: ['JOSEFA'], FINA: ['JOSEFINA', 'SERAFINA'], CHARO: ['ROSARIO'],
  CHARI: ['ROSARIO'], CONCHA: ['CONCEPCION'], CONCHI: ['CONCEPCION'], PURI: ['PURIFICACION'], MERCHE: ['MERCEDES'], MANOLI: ['MANUELA'],
  MANOLO: ['MANUEL'], NACHO: ['IGNACIO'], QUIQUE: ['ENRIQUE'], LUPE: ['GUADALUPE'], REME: ['REMEDIOS'], MAMEN: ['CARMEN', 'MARIA'],
  PILI: ['PILAR'], JUANMA: ['JUAN'], TANA: ['CAYETANA', 'SEBASTIANA', 'TATIANA'], MAITE: ['TERESA', 'MARIA'], MARISA: ['LUISA', 'MARIA'],
  MARILO: ['LOURDES', 'MARIA'], ROCI: ['ROCIO'], CHELO: ['CONSUELO'], CHEMA: ['JOSE'], NANDO: ['FERNANDO'], ALEX: ['ALEJANDRO', 'ALEJANDRA'],
  JAVI: ['JAVIER'], DANI: ['DANIEL', 'DANIELA'], EDU: ['EDUARDO'], MARIAN: ['MARIANA', 'MARIA'], MAYTE: ['TERESA', 'MARIA'],
  MA: ['MARIA'], M: ['MARIA', 'MIGUEL', 'MANUEL'], MIGUELA: ['MIGUEL'],
};

/** Iguales o con una errata (una letra cambiada, de más, de menos o dos letras seguidas al revés: Guitérrez, Angiulo…). */
const parecido = (a: string, b: string) => {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  // Distancia de edición con trasposiciones (Damerau, versión simple)
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length] <= 1;
};

/** Correo del docente que encaja con el nombre del Excel, o '' si no hay uno claro. */
export function emparejarNombre(nombre: string, docentes: { email: string; nombre: string; apellidos: string }[]): string {
  // Lo que va en mayúsculas o entre paréntesis es el departamento («FOL», «(ING)», «PTVAL»): no es apellido
  const limpio = nombre.replace(/\(\s*PAC\s*\)/gi, ' ').replace(/\([^)]*\)/g, ' ').replace(/M\s*ª/g, 'María ').replace(/\bM\.\s*/g, 'M ')
    .split(/\s+/).filter((t) => t && !(t.length >= 2 && t === t.toUpperCase() && /\p{L}{2}/u.test(t))).join(' ');
  const tokens = claveNombre(limpio).split(' ').filter(Boolean);
  if (tokens.length < 2) return '';
  const [pila, ...resto] = tokens;
  const posibles = resto.filter((t) => t.length > 2);
  if (!posibles.length) return '';
  const lista = docentes.map((d) => {
    const nombres = claveNombre(d.nombre).split(' ').filter(Boolean);
    const apellidos = claveNombre(d.apellidos).split(' ').filter(Boolean);
    // Cuántas palabras del Excel (sin la primera) son apellidos suyos, con una letra de margen por las erratas
    const aciertos = posibles.filter((t) => apellidos.some((a) => parecido(a, t))).length;
    return { email: d.email, nombres, aciertos };
  }).filter((d) => d.aciertos > 0);
  if (!lista.length) return '';
  const max = Math.max(...lista.map((d) => d.aciertos));
  const base = lista.filter((d) => d.aciertos === max);
  const formasPila = [pila, ...(DIMINUTIVOS[pila] || [])];
  const pilaEncaja = (nombres: string[]) => nombres.some((n) => formasPila.some((f) => n === f || (f.length >= 4 && n.startsWith(f)) || (pila.length <= 2 && n.startsWith(pila))));
  const conPila = base.filter((d) => pilaEncaja(d.nombres));
  if (conPila.length === 1) return conPila[0].email;
  // Un solo docente con ese apellido y nombre que empieza igual (diminutivos que no están en la lista)
  if (!conPila.length && base.length === 1 && base[0].nombres.some((n) => n[0] === pila[0])) return base[0].email;
  return '';
}
