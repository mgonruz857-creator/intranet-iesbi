/**
 * Lectura del PDF "Horarios de profesores" de Séneca (una página por docente).
 *
 * Cada página tiene "Profesor: APELLIDOS,NOMBRE", la fila de días (Lunes … Viernes), las horas
 * a la izquierda en parejas (8:30 / 9:30) y en cada casilla tres líneas: asignatura, aula y grupo.
 * Esta parte no depende de pdf.js: recibe los textos con su posición (y medida desde arriba).
 */

export interface Texto { s: string; x: number; y: number; w?: number }

export interface Tramo {
  dia: number;          // 1 = lunes … 5 = viernes
  desde: string;        // "08:30"
  hasta: string;        // "09:30"
  asignatura: string;
  aula: string;
  grupos: string[];     // tal como vienen en Séneca, p. ej. "2ºFPB PCP"
}

export interface PaginaHorario { profesor: string; tramos: Tramo[] }

const DIAS = [/^lun/i, /^mar/i, /^mi[eé]/i, /^jue/i, /^vie/i];

export function interpretarPagina(textos: Texto[]): PaginaHorario | null {
  const items = limpiar(textos);
  const profesor = textoProfesor(items);
  if (!profesor) return null;
  const tramos: Tramo[] = rejilla(items).map((c) => ({ dia: c.dia, desde: c.desde, hasta: c.hasta, ...partesCasilla(c.lineas) }));
  return { profesor, tramos };
}

function limpiar(textos: Texto[]): Texto[] {
  return textos.map((t) => ({ ...t, s: t.s.trim() })).filter((t) => t.s);
}

/** Casillas de la rejilla semanal (días arriba, horas a la izquierda), con sus líneas de texto. */
function rejilla(items: Texto[]): { dia: number; desde: string; hasta: string; lineas: string[] }[] {
  // Cabecera de días: centro aproximado de cada palabra
  const cabecera: { dia: number; centro: number; y: number }[] = [];
  items.forEach((t) => {
    const d = DIAS.findIndex((re) => re.test(t.s));
    if (d >= 0 && !cabecera.some((c) => c.dia === d + 1)) cabecera.push({ dia: d + 1, centro: t.x + (t.w || anchoAprox(t.s)) / 2, y: t.y });
  });
  if (cabecera.length < 2) return [];
  cabecera.sort((a, b) => a.centro - b.centro);
  const mitad = (cabecera[cabecera.length - 1].centro - cabecera[0].centro) / (cabecera.length - 1) / 2;
  const izquierdas = cabecera.map((c) => ({ dia: c.dia, x: c.centro - mitad }));
  const yCabecera = Math.max(...cabecera.map((c) => c.y));
  const limiteHoras = izquierdas[0].x - 2;

  // Horas de la izquierda, en parejas inicio/fin
  const horas = items
    .filter((t) => t.x < limiteHoras && t.y > yCabecera && /^\d{1,2}:\d{2}$/.test(t.s))
    .sort((a, b) => a.y - b.y);
  const franjas: { desde: string; hasta: string; y: number }[] = [];
  for (let i = 0; i + 1 < horas.length; i += 2) franjas.push({ desde: hora(horas[i].s), hasta: hora(horas[i + 1].s), y: horas[i].y });

  const casillas: { dia: number; desde: string; hasta: string; lineas: string[] }[] = [];
  franjas.forEach((f, i) => {
    const yFin = i + 1 < franjas.length ? franjas[i + 1].y - 2 : Infinity;
    const enFila = items.filter((t) => t.x >= izquierdas[0].x - 6 && t.y >= f.y - 2 && t.y < yFin);
    for (let c = 0; c < izquierdas.length; c++) {
      const x0 = izquierdas[c].x - 6;
      const x1 = c + 1 < izquierdas.length ? izquierdas[c + 1].x - 6 : Infinity;
      const lineas = agruparLineas(enFila.filter((t) => t.x >= x0 && t.x < x1));
      if (lineas.length) casillas.push({ dia: izquierdas[c].dia, desde: f.desde, hasta: f.hasta, lineas });
    }
  });
  return casillas;
}

// ───────── Cuadrante de guardias de Séneca («Horarios de grupos», grupo GUARDIA) ─────────

export interface CuadranteGuardias {
  /** Cada guardia: docente por su abreviatura de Séneca («QUESA DIB»), día y hora. */
  guardias: { clave: string; dia: number; desde: string; hasta: string }[];
  /** Abreviatura → nombre que da la leyenda «Profesores:» (Séneca lo corta a 23 letras). */
  nombres: Record<string, string>;
}

/**
 * Lee el PDF «Horarios de grupos» del grupo GUARDIA: en cada casilla, parejas de líneas «GUARD» y «ABREV DEP»
 * (un docente de guardia por pareja); al final, la leyenda «Profesores:» con la abreviatura y el nombre, que
 * puede seguir en la página siguiente. Devuelve null si no es ese PDF.
 */
export function interpretarCuadranteGuardias(paginas: Texto[][]): CuadranteGuardias | null {
  const guardias: CuadranteGuardias['guardias'] = [];
  const nombres: Record<string, string> = {};
  let esCuadrante = false;
  let enLeyenda = false;
  for (const textos of paginas) {
    const items = limpiar(textos);
    const grupo = items.find((t) => /^grupo:/i.test(t.s));
    if (!grupo) continue;
    const nombreGrupo = items.filter((t) => Math.abs(t.y - grupo.y) < 4 && t.x > grupo.x).map((t) => t.s).join(' ') + ' ' + grupo.s.replace(/^grupo:/i, '');
    if (!/GUARD/i.test(nombreGrupo)) continue;
    esCuadrante = true;
    const profes = items.find((t) => /^profesores:?$/i.test(t.s));
    const finLeyenda = items.find((t) => /^asignaturas:?$/i.test(t.s));
    const yRejilla = profes ? profes.y : finLeyenda && !items.some((t) => DIAS.some((re) => re.test(t.s))) ? -1 : Infinity;
    // Rejilla (lo que está por encima de la leyenda)
    if (yRejilla > 0) {
      rejilla(items.filter((t) => t.y < yRejilla)).forEach((c) => {
        c.lineas.forEach((l) => {
          if (/^GUAR/i.test(l)) return;
          const clave = claveAbreviatura(l);
          if (clave) guardias.push({ clave, dia: c.dia, desde: c.desde, hasta: c.hasta });
        });
      });
    }
    // Leyenda: desde «Profesores:» (o, en la página siguiente, desde la línea del grupo) hasta «Asignaturas:»
    if (profes) enLeyenda = true;
    if (!enLeyenda) continue;
    const desde = profes ? profes.y : grupo.y;
    const hasta = finLeyenda ? finLeyenda.y : Infinity;
    leerLeyenda(items.filter((t) => t.y > desde + 2 && t.y < hasta - 2), nombres);
    if (finLeyenda) enLeyenda = false;
  }
  return esCuadrante ? { guardias, nombres } : null;
}

/** «ARA   ING» → «ARA ING»; '' si no parece una abreviatura de docente (hasta 5 letras y el departamento). */
function claveAbreviatura(l: string): string {
  const t = l.replace(/\s+/g, ' ').trim().toUpperCase();
  return /^\S{1,5} [A-Z]{2,4}$/.test(t) ? t : '';
}

/**
 * Leyenda en columnas: «ABREV DEP      APELLIDOS, NOMBRE   ABREV DEP      APELLIDOS, NOMBRE». Cada columna empieza
 * donde empiezan las abreviaturas; dentro de ella, lo de las primeras 10 letras es la abreviatura y lo demás el nombre.
 */
function leerLeyenda(items: Texto[], nombres: Record<string, string>) {
  if (!items.length) return;
  const ancho = Math.min(...items.map((t) => (t.w || anchoAprox(t.s)) / Math.max(1, t.s.length)));
  const columnas: number[] = [];
  // Empieza una columna donde hay una abreviatura entera («JORGE FIL») o partida («ARA» y, 6 letras después, «ING»)
  const partida = (t: Texto) => /^\S{1,5}$/.test(t.s) && items.some((u) => Math.abs(u.y - t.y) < 3
    && Math.abs(u.x - t.x - 6 * ancho) < ancho / 2 && /^[A-Z]{2,4}$/.test(u.s));
  // ...y con al menos dos espacios delante (dentro de un nombre las palabras van separadas por uno)
  const separada = (t: Texto) => !items.some((u) => u !== t && Math.abs(u.y - t.y) < 3 && u.x < t.x
    && u.x + (u.w || anchoAprox(u.s)) > t.x - 1.5 * ancho);
  items.filter((t) => (claveAbreviatura(t.s) || partida(t)) && separada(t)).forEach((t) => {
    if (!columnas.some((x) => Math.abs(x - t.x) < 2)) columnas.push(t.x);
  });
  columnas.sort((a, b) => a - b);
  if (!columnas.length) return;
  const porLinea: Texto[][] = [];
  [...items].sort((a, b) => a.y - b.y || a.x - b.x).forEach((t) => {
    const ult = porLinea[porLinea.length - 1];
    if (ult && Math.abs(ult[0].y - t.y) < 3) ult.push(t); else porLinea.push([t]);
  });
  porLinea.forEach((linea) => {
    columnas.forEach((x0, c) => {
      const x1 = c + 1 < columnas.length ? columnas[c + 1] - 2 : Infinity;
      const trozo = linea.filter((t) => t.x >= x0 - 2 && t.x < x1).sort((a, b) => a.x - b.x);
      const clave = claveAbreviatura(trozo.filter((t) => t.x < x0 + 10 * ancho).map((t) => t.s).join(' '));
      const nombre = trozo.filter((t) => t.x >= x0 + 10 * ancho).map((t) => t.s).join(' ').replace(/\s+/g, ' ').trim();
      if (clave && nombre) nombres[clave] = nombre;
    });
  });
}

/**
 * Busca a quién corresponde un nombre de la leyenda (cortado a 23 letras, «APELLIDOS, NOMBRE» o a veces
 * «NOMBRE APELLIDOS») entre los nombres completos dados. Devuelve el índice o -1 si no hay uno solo que encaje.
 */
export function buscarPorNombreCortado(cortado: string, completos: string[]): number {
  const n = (s: string) => normalizarNombre(s).replace(/\s*,\s*/g, ',');
  const c = n(cortado);
  if (!c) return -1;
  const formas = (s: string) => {
    const t = n(s);
    const [ap, no] = t.split(',');
    return no ? [t, no + ' ' + ap] : [t];
  };
  const encajan = completos.map((s, i) => (formas(s).some((f) => f.startsWith(c)) ? i : -1)).filter((i) => i >= 0);
  return encajan.length === 1 ? encajan[0] : -1;
}

// ───────── Grupos que solo cuentan para horarios ─────────

/**
 * Grupos que solo cuentan para los horarios del profesorado (lector de Séneca, Mi horario, guardias),
 * pero NO para convivencia ni salidas al baño: alumnado con necesidades educativas especiales
 * (decisión de Miguel Ángel, 01/12/2026). No tienen alumnado en convivencia, así que tampoco
 * aparecen en partes, puntos, expedientes, analítica ni salidas.
 */
export const GRUPOS_SOLO_HORARIO: { codigo: string; etiqueta: string; descripcion: string }[] = [
  { codigo: 'AVANZA21', etiqueta: 'Avanza21', descripcion: 'Programa Avanza21' },
  { codigo: 'AUTISMO', etiqueta: 'Aula de autismo', descripcion: 'Aula específica de autismo (TEA)' },
  { codigo: 'PTVAL', etiqueta: 'PTVAL', descripcion: 'Programa de Tránsito a la Vida Adulta y Laboral' },
];

// ───────── Grupos propios de los horarios (desdobles…) ─────────

/**
 * Grupos de Séneca que no son un grupo de Convivencia (desdobles como «1ºA_D ESO», «3CDIV/4ADIV ESO»…): se guardan
 * con su nombre de Séneca, como «G:1ºA_D ESO», y Guardias los trata como grupos independientes. No llegan a
 * Convivencia ni a Salidas al baño (decisión de Miguel Ángel, 04/12/2026). Tampoco cuentan como conflictivos.
 */
export const PREFIJO_GRUPO_PROPIO = 'G:';
export function esGrupoPropio(codigo: string): boolean { return String(codigo || '').startsWith(PREFIJO_GRUPO_PROPIO); }
export function grupoPropio(texto: string): string {
  const t = String(texto || '').replace(/[<>"&\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return t ? PREFIJO_GRUPO_PROPIO + t : '';
}

/** Código de uno de estos grupos a partir del texto de Séneca, o '' si no es ninguno. */
export function grupoSoloHorarioDe(texto: string): string {
  const t = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (/AVANZ/.test(t)) return 'AVANZA21';            // en Séneca «AVANZ»
  if (/\bAEEA?\b|\bAEA\b|AUTIS|\bTEA\b/.test(t)) return 'AUTISMO'; // en Séneca «AEE», «AEEA» o «AEA-A EE»
  if (/PTVA/.test(t)) return 'PTVAL';                // en Séneca «PTVAL»
  return '';
}

/** Para reconocer la línea de grupo en una casilla del horario de Séneca. */
export const PARECE_GRUPO_SOLO_HORARIO = /AVANZ|\bAEEA?\b|\bAEA\b|AUTIS|\bTEA\b|PTVA/i;

/** Texto que parece un grupo de Séneca: «1ºESO A», «2º BACH-B», «1ºFPB PCP», «1º CFGM …», «PTVAL», «AVANZA21»… */
const PARECE_GRUPO = { test: (l: string) => /\d\s*[ºª°]|\b(ESO|BACH|BTO|FPB|CFGM|CFGS)\b/i.test(l) || PARECE_GRUPO_SOLO_HORARIO.test(l) };

/**
 * Casilla: normalmente asignatura, aula y grupo(s) en tres líneas. Pero a veces no hay aula (dos líneas) o la
 * asignatura ocupa dos líneas: se busca la primera línea, desde la segunda, que parece un grupo; lo de antes es
 * asignatura (y aula, la línea justo anterior si hay más de una). Si ninguna lo parece, se lee por posición.
 */
function partesCasilla(lineas: string[]): Pick<Tramo, 'asignatura' | 'aula' | 'grupos'> {
  const trocear = (ls: string[]) => ls.flatMap((l) => l.split(/\s*[,;]\s*/)).filter(Boolean);
  const i = lineas.findIndex((l, k) => k >= 1 && PARECE_GRUPO.test(l));
  if (i === 1) {
    // Formato del centro: «MET   CM1» (asignatura y aula en la misma línea) y debajo «1ºFRI CME»
    const p = lineas[0].split(' ');
    const conAula = p.length === 2 && /^[A-Z]{1,4}[_-]?\d{1,3}$/i.test(p[1]);
    return { asignatura: conAula ? p[0] : lineas[0], aula: conAula ? p[1] : '', grupos: trocear(lineas.slice(1)) };
  }
  if (i >= 2) return { asignatura: lineas.slice(0, i - 1).join(' '), aula: lineas[i - 1], grupos: trocear(lineas.slice(i)) };
  return { asignatura: lineas[0] || '', aula: lineas[1] || '', grupos: trocear(lineas.slice(2)) };
}

function textoProfesor(items: Texto[]): string {
  const et = items.find((t) => /^profesor(a)?:/i.test(t.s));
  if (!et) return '';
  const enLinea = /^profesor(a)?:\s*(.+)$/i.exec(et.s);
  const resto = items.filter((t) => t !== et && Math.abs(t.y - et.y) < 4 && t.x > et.x).sort((a, b) => a.x - b.x).map((t) => t.s);
  return [enLinea ? enLinea[2] : '', ...resto].join(' ').replace(/\s+/g, ' ').trim();
}

function agruparLineas(items: Texto[]): string[] {
  const orden = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lineas: Texto[][] = [];
  orden.forEach((t) => {
    const ult = lineas[lineas.length - 1];
    if (ult && Math.abs(ult[0].y - t.y) < 3) ult.push(t);
    else lineas.push([t]);
  });
  return lineas.map((l) => l.sort((a, b) => a.x - b.x).map((t) => t.s).join(' ').replace(/\s+/g, ' ').trim());
}

/** Ancho aproximado de un texto de 7 pt (solo para centrar la cabecera de días). */
function anchoAprox(s: string) { return s.length * 4.8; }

function hora(s: string) { const [h, m] = s.split(':'); return h.padStart(2, '0') + ':' + m; }

/**
 * Casillas de guardia del horario de Séneca («GUARDIA», «GUARD», o «GR_…» en el recreo): '' si es una clase, 'GUARDIA_RECREO' si es de recreo
 * (lo dice la casilla o la franja dura 35 minutos o menos) y 'GUARDIA' en otro caso.
 */
export function tipoGuardia(t: Pick<Tramo, 'asignatura' | 'aula' | 'desde' | 'hasta'>): '' | 'GUARDIA' | 'GUARDIA_RECREO' {
  const texto = (t.asignatura + ' ' + t.aula).toUpperCase();
  const min = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  // «GUARDIA», o abreviado como en el centro: «GUARD / GUAR»; «GR_B3» es guardia de recreo
  const recreoAbreviado = /^GR_/.test(texto) && min(t.hasta) - min(t.desde) <= 35;
  if (!/GUARD/.test(texto) && !recreoAbreviado) return '';
  return /RECREO/.test(texto) || min(t.hasta) - min(t.desde) <= 35 ? 'GUARDIA_RECREO' : 'GUARDIA';
}

// ───────── Correspondencias con la app ─────────

export function normalizarNombre(s: string): string {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
    .replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim();
}

/**
 * Busca el correo de un docente de Séneca ("APELLIDOS,NOMBRE") en el profesorado de la app
 * ("Apellidos, Nombre" o "Nombre Apellidos").
 */
export function buscarDocente(nombreSeneca: string, profesorado: { email: string; nombre: string }[]): string {
  const n = normalizarNombre(nombreSeneca);
  const [ap, no] = n.split(',');
  for (const p of profesorado) {
    const q = normalizarNombre(p.nombre);
    if (q === n) return p.email;
    if (no && (q === no + ' ' + ap || q.replace(',', ' ') === ap + ' ' + no)) return p.email;
  }
  return '';
}

/** "1ºESO A" → "1ESO_A", "2º BACH-B" → "2BACH_B", "1ºFPB PCP" → "1_INF", "PTVAL" → "PTVAL". Lo demás (ciclos, desdobles) se elige a mano. */
export function grupoAutomatico(texto: string, existentes: string[]): string {
  const t = normalizarNombre(texto).replace(/º|ª|°/g, '');
  let codigo = '';
  const m = /^(\d)\s*(ESO|BACH|BTO|BACHILLERATO)\s*-?\s*([A-Z])\b/.exec(t);
  if (m) codigo = m[1] + (m[2] === 'ESO' ? 'ESO' : 'BACH') + '_' + m[3];
  // FP Básica de Informática: en Séneca "1ºFPB PCP", en convivencia 1_INF
  const fpb = /^(\d)\s*FPB\b/.exec(t);
  if (fpb) codigo = fpb[1] + '_INF';
  // Ciclos del centro: en Séneca «1ºFRI CME» (frío) y «2ºCAL CME» (calor)
  const ciclo = /^(\d)\s*(FRI|CAL)/.exec(t);
  if (ciclo) codigo = ciclo[1] + (ciclo[2] === 'FRI' ? '_FRIO' : '_CALOR');
  // Grupos que solo cuentan para horarios (Avanza21, autismo, PTVAL): fuera de convivencia
  if (!codigo) codigo = grupoSoloHorarioDe(t);
  const directo = existentes.find((g) => g.toUpperCase() === t.replace(/\s+/g, '_'));
  if (directo) return directo;
  return existentes.includes(codigo) ? codigo : '';
}
