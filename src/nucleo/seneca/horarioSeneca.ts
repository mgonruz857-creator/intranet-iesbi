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

// ───────── Horarios de grupos de Séneca (todos los grupos menos GUARDIA) ─────────

/** Una clase de un grupo: abreviaturas de Séneca de la asignatura («MAT_B 1E») y del docente («A_LUQ MAT»), y el aula. */
export interface ClaseGrupo { asignatura: string; profesor: string; aula: string }

export interface TramoGrupo { dia: number; desde: string; hasta: string; clases: ClaseGrupo[] }

export interface HorarioGrupo {
  grupo: string;                               // nombre en Séneca: «1ºESO A», «1º ESO A Desdoble», «PTVAL»…
  tutor: string;
  franjas: { desde: string; hasta: string }[]; // filas de su horario (también las vacías)
  tramos: TramoGrupo[];
}

export interface HorariosGrupos {
  grupos: HorarioGrupo[];
  /** Abreviatura del docente → nombre de la leyenda «Profesores:» (cortado a 23 letras). */
  profesores: Record<string, string>;
  /** Abreviatura de la asignatura → nombre de la leyenda «Asignaturas:» (también cortado). */
  asignaturas: Record<string, string>;
}

const unaLinea = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Nombre del grupo de la página («Grupo: 1º ESO A Desdoble»), o '' si la página no tiene. */
function nombreGrupoPagina(items: Texto[]): { nombre: string; y: number } | null {
  const et = items.find((t) => /^grupo:/i.test(t.s));
  if (!et) return null;
  const resto = items.filter((t) => t !== et && Math.abs(t.y - et.y) < 4 && t.x > et.x).sort((a, b) => a.x - b.x).map((t) => t.s);
  return { nombre: unaLinea([et.s.replace(/^grupo:/i, ''), ...resto].join(' ')), y: et.y };
}

/**
 * Lee el PDF «Horarios de grupos» de Séneca: una página por grupo con la rejilla semanal y, en cada casilla, una o
 * varias clases de dos o tres líneas («MAT_B 1E» asignatura, «A_LUQ MAT» docente y, si la hay, el aula «A.1A»);
 * debajo, las leyendas «Profesores:» y «Asignaturas:» (pueden seguir en la página siguiente). La página del grupo
 * GUARDIA no entra (es el cuadrante de guardias, ver interpretarCuadranteGuardias). Devuelve null si no hay grupos.
 */
export function interpretarHorariosGrupos(paginas: Texto[][]): HorariosGrupos | null {
  const profesores: Record<string, string> = {};
  const lineasAsignaturas: Texto[][] = [];
  const porPagina: { grupo: string; tutor: string; items: Texto[] }[] = [];
  let enProfes = false, enAsignaturas = false, grupoAnterior = '';

  // 1ª pasada: leyendas (hacen falta para saber qué línea de cada casilla es el docente)
  for (const textos of paginas) {
    const items = limpiar(textos);
    const cab = nombreGrupoPagina(items);
    if (!cab) { enProfes = enAsignaturas = false; continue; }
    if (cab.nombre !== grupoAnterior) enProfes = enAsignaturas = false;
    grupoAnterior = cab.nombre;
    if (/GUARD/i.test(cab.nombre)) continue;
    const profes = items.find((t) => /^profesores:?$/i.test(t.s));
    const asign = items.find((t) => /^asignaturas:?$/i.test(t.s));
    const tutorEt = items.find((t) => /^tutor(a)?:/i.test(t.s));
    const tutor = tutorEt ? unaLinea(items.filter((t) => Math.abs(t.y - tutorEt.y) < 4 && t.x > tutorEt.x).sort((a, b) => a.x - b.x).map((t) => t.s).join(' ')) : '';
    // Fin de la cabecera de la página: la línea más baja de «Grupo:», «Asignatura - Profesor - Aula» y «Tutor:»
    const finCabecera = Math.max(cab.y, ...items.filter((t) => /^(tutor(a)?:|asignatura\s*-)/i.test(t.s)).map((t) => t.y));
    // Leyenda de profesores (o su continuación desde la página anterior)
    if (profes || enProfes) {
      const desde = profes ? profes.y : finCabecera;
      const hasta = asign && asign.y > desde ? asign.y : Infinity;
      leerLeyenda(items.filter((t) => t.y > desde + 2 && t.y < hasta - 2), profesores);
      enProfes = hasta === Infinity;
    }
    // Leyenda de asignaturas (o su continuación)
    if (asign || (enAsignaturas && !profes)) {
      const desde = asign ? asign.y : finCabecera;
      const hasta = profes && profes.y > desde ? profes.y : Infinity;
      lineasAsignaturas.push(items.filter((t) => t.y > desde + 2 && t.y < hasta - 2));
      enAsignaturas = true;
    }
    const finRejilla = Math.min(profes ? profes.y : Infinity, asign ? asign.y : Infinity);
    porPagina.push({ grupo: cab.nombre, tutor, items: items.filter((t) => t.y < finRejilla - 2) });
  }

  // 2ª pasada: rejilla de cada grupo
  const claves = new Set(Object.keys(profesores));
  const grupos = new Map<string, HorarioGrupo>();
  porPagina.forEach(({ grupo, tutor, items }) => {
    const casillas = rejilla(items);
    if (!casillas.length) return;
    const franjas = new Map<string, { desde: string; hasta: string }>();
    casillas.forEach((c) => franjas.set(c.desde, { desde: c.desde, hasta: c.hasta }));
    // Franjas vacías: las horas de la izquierda que no tienen ninguna casilla
    horasIzquierda(items).forEach((f) => { if (!franjas.has(f.desde)) franjas.set(f.desde, f); });
    const tramos = casillas.map((c) => ({ dia: c.dia, desde: c.desde, hasta: c.hasta, clases: clasesCasilla(c.lineas, claves) }))
      .filter((t) => t.clases.length);
    grupos.set(grupo, { grupo, tutor, franjas: [...franjas.values()].sort((a, b) => a.desde.localeCompare(b.desde)), tramos });
  });
  if (!grupos.size) return null;

  // Nombres de las asignaturas: en cada línea de la leyenda se buscan las abreviaturas que salen en las casillas
  const asignaturas: Record<string, string> = {};
  const abrevAsig = new Set<string>();
  grupos.forEach((g) => g.tramos.forEach((t) => t.clases.forEach((c) => abrevAsig.add(c.asignatura))));
  lineasAsignaturas.forEach((items) => leerLeyendaAsignaturas(items, abrevAsig, asignaturas));
  // Abreviaturas cortadas en la casilla sin nombre propio: la única de la leyenda que empieza igual
  abrevAsig.forEach((a) => {
    if (asignaturas[a]) return;
    const largas = Object.keys(asignaturas).filter((k) => k.startsWith(a));
    if (largas.length === 1) asignaturas[a] = asignaturas[largas[0]];
  });
  return { grupos: [...grupos.values()], profesores, asignaturas };
}

/** Pares de horas (inicio/fin) de la columna izquierda de una rejilla. */
function horasIzquierda(items: Texto[]): { desde: string; hasta: string }[] {
  // La fila de los días (no otros textos que empiecen igual, como «MARÍA LEN» dentro de una casilla)
  const primero = items.find((t) => DIAS.some((re) => re.test(t.s)));
  if (!primero) return [];
  const cabecera = items.filter((t) => Math.abs(t.y - primero.y) < 3 && DIAS.some((re) => re.test(t.s)));
  const yCab = Math.max(...cabecera.map((t) => t.y));
  const xMin = Math.min(...cabecera.map((t) => t.x));
  const horas = items.filter((t) => t.y > yCab && t.x < xMin - 20 && /^\d{1,2}:\d{2}$/.test(t.s)).sort((a, b) => a.y - b.y);
  const out: { desde: string; hasta: string }[] = [];
  for (let i = 0; i + 1 < horas.length; i += 2) out.push({ desde: hora(horas[i].s), hasta: hora(horas[i + 1].s) });
  return out;
}

/**
 * Clases de una casilla: cada línea que es la abreviatura de un docente (de la leyenda) va precedida por la
 * asignatura y puede ir seguida por el aula (si la línea siguiente no es la asignatura de otra clase).
 */
function clasesCasilla(lineas: string[], profesores: Set<string>): ClaseGrupo[] {
  const ls = lineas.map(unaLinea);
  const esDocente = (i: number) => i < ls.length && profesores.has(ls[i].toUpperCase());
  const out: ClaseGrupo[] = [];
  ls.forEach((l, i) => {
    if (i < 1 || !esDocente(i) || esDocente(i - 1)) return;
    const conAula = i + 1 < ls.length && !esDocente(i + 1) && !esDocente(i + 2);
    out.push({ asignatura: ls[i - 1], profesor: l.toUpperCase(), aula: conAula ? ls[i + 1] : '' });
  });
  return out;
}

/**
 * Leyenda de asignaturas en columnas, con letra de ancho fijo: se rehace cada línea con sus espacios y se corta por
 * las abreviaturas conocidas («ATEDU 1E     Atención Educativa      ByG_B 1E       Biología y Geología (BI»).
 */
function leerLeyendaAsignaturas(items: Texto[], conocidas: Set<string>, nombres: Record<string, string>) {
  if (!items.length || !conocidas.size) return;
  const ancho = Math.min(...items.map((t) => (t.w || anchoAprox(t.s)) / Math.max(1, t.s.length)));
  const x0 = Math.min(...items.map((t) => t.x));
  const porLinea: Texto[][] = [];
  [...items].sort((a, b) => a.y - b.y || a.x - b.x).forEach((t) => {
    const ult = porLinea[porLinea.length - 1];
    if (ult && Math.abs(ult[0].y - t.y) < 3) ult.push(t); else porLinea.push([t]);
  });
  const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Las más largas primero, para que «MAT_B 1E» no se confunda con otra que empiece igual
  const lista = [...conocidas].sort((a, b) => b.length - a.length);
  porLinea.forEach((linea) => {
    let texto = '';
    linea.forEach((t) => {
      const col = Math.max(texto.length + (texto ? 1 : 0), Math.round((t.x - x0) / ancho));
      texto = texto.padEnd(col, ' ') + t.s;
    });
    // Posiciones de las abreviaturas (al principio o tras dos espacios)
    const encontradas: { i: number; fin: number; clave: string }[] = [];
    lista.forEach((clave) => {
      // Séneca a veces corta la abreviatura en la casilla («PT PTV» por «PT PTVA»): se admite que siga
      const re = new RegExp('(^|\\s{2,})(' + clave.split(' ').map(escapar).join('\\s+') + '\\S*)(?=\\s{2,}|\\s+\\S)', 'gi');
      let m: RegExpExecArray | null;
      while ((m = re.exec(texto))) {
        const i = m.index + m[1].length;
        if (!encontradas.some((e) => i < e.fin && i + m![2].length > e.i)) encontradas.push({ i, fin: i + m[2].length, clave });
      }
    });
    encontradas.sort((a, b) => a.i - b.i).forEach((e, k) => {
      const fin = k + 1 < encontradas.length ? encontradas[k + 1].i : texto.length;
      const nombre = unaLinea(texto.slice(e.fin, fin));
      if (nombre) nombres[e.clave] = nombre;
    });
  });
}

/** Clave para comparar aulas: «A.1A», «A 1A» y «a1a» son la misma. */
export function claveAula(a: string): string {
  return String(a || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

// ───────── Comprobación cruzada: horarios de grupos ↔ horarios del profesorado ─────────

export type TipoAvisoGrupo = 'no-en-docente' | 'no-en-grupo' | 'guardia' | 'aula' | 'hueco';

export interface AvisoGrupo {
  tipo: TipoAvisoGrupo;
  grupo: string;          // código de la intranet (o el nombre de Séneca si no tiene)
  dia: number;
  desde: string;
  docente: string;        // clave del docente (correo o nombre), '' en los huecos
  detalle: string;        // asignatura, aulas…
}

/** Una hora del horario de un docente, con el grupo ya en código de la intranet (o GUARDIA…). */
export interface HoraDocente { docente: string; dia: number; desde: string; hasta: string; grupo: string; aula: string }

const minutos = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const esRecreo = (desde: string, hasta: string) => minutos(hasta) - minutos(desde) <= 35;

/**
 * Compara los horarios de grupos con los del profesorado (solo avisa; el recreo no entra):
 * - no-en-docente: según el grupo, un docente le da clase a esa hora, pero en el horario del docente no tiene ninguna
 *   clase a esa hora (una clase con otro grupo a la vez se da por buena: son las optativas que juntan grupos).
 * - guardia: según el grupo, el docente le da clase, pero en su horario a esa hora tiene guardia.
 * - aula: el grupo y el docente dicen aulas distintas para esa clase.
 * - no-en-grupo: en el horario del docente tiene ese grupo, pero en el del grupo no aparece (solo grupos subidos).
 * - hueco: el grupo tiene una hora sin clase entre su primera y su última clase del día.
 * docenteDe: abreviatura de Séneca → clave del docente ('' si no se sabe quién es: esas clases no se comparan).
 * codigoDe: nombre del grupo en Séneca → código de la intranet ('' si no es un grupo de la intranet).
 */
export function compararHorariosGrupos(grupos: HorarioGrupo[], docenteDe: (abrev: string) => string,
  codigoDe: (nombre: string) => string, horas: HoraDocente[]): AvisoGrupo[] {
  const avisos: AvisoGrupo[] = [];
  const indice = new Map<string, HoraDocente[]>();
  const conHorario = new Set<string>();
  horas.forEach((h) => {
    conHorario.add(h.docente);
    const k = h.docente + '|' + h.dia + '|' + h.desde;
    indice.set(k, [...(indice.get(k) || []), h]);
  });
  // Quién da clase a cada grupo (código) a cada hora, según los horarios de grupos
  const enGrupo = new Set<string>();
  const codigosSubidos = new Set<string>();
  grupos.forEach((g) => {
    const codigo = codigoDe(g.grupo);
    if (codigo) codigosSubidos.add(codigo);
    const id = codigo || g.grupo;
    g.tramos.forEach((t) => {
      if (esRecreo(t.desde, t.hasta)) return;
      const vistos = new Set<string>();
      t.clases.forEach((c) => {
        const d = docenteDe(c.profesor);
        if (!d) return;
        enGrupo.add(id + '|' + d + '|' + t.dia + '|' + t.desde);
        if (vistos.has(d) || !codigo || !conHorario.has(d)) return;
        vistos.add(d);
        const suyas = indice.get(d + '|' + t.dia + '|' + t.desde) || [];
        const clases = suyas.filter((h) => !/^GUARDIA/.test(h.grupo));
        if (suyas.some((h) => /^GUARDIA/.test(h.grupo)) && !clases.length) {
          avisos.push({ tipo: 'guardia', grupo: id, dia: t.dia, desde: t.desde, docente: d, detalle: c.asignatura });
        } else if (!clases.length) {
          avisos.push({ tipo: 'no-en-docente', grupo: id, dia: t.dia, desde: t.desde, docente: d, detalle: c.asignatura });
        } else {
          const misma = clases.find((h) => h.grupo === codigo);
          if (misma && c.aula && misma.aula && claveAula(c.aula) !== claveAula(misma.aula)) {
            avisos.push({ tipo: 'aula', grupo: id, dia: t.dia, desde: t.desde, docente: d,
              detalle: 'grupo: ' + c.aula + ' · docente: ' + misma.aula });
          }
        }
      });
    });
    // Huecos: horas sin clase entre la primera y la última del día
    for (let dia = 1; dia <= 5; dia++) {
      const lectivas = g.franjas.filter((f) => !esRecreo(f.desde, f.hasta));
      const ocupadas = lectivas.map((f) => g.tramos.some((t) => t.dia === dia && t.desde === f.desde && t.clases.length));
      const primera = ocupadas.indexOf(true), ultima = ocupadas.lastIndexOf(true);
      for (let i = primera + 1; primera >= 0 && i < ultima; i++) {
        if (!ocupadas[i]) avisos.push({ tipo: 'hueco', grupo: id, dia, desde: lectivas[i].desde, docente: '', detalle: '' });
      }
    }
  });
  // Clases del horario del docente que no salen en el horario del grupo (solo grupos que se han subido)
  const vistos = new Set<string>();
  horas.forEach((h) => {
    if (/^GUARDIA/.test(h.grupo) || !codigosSubidos.has(h.grupo) || esRecreo(h.desde, h.hasta)) return;
    const k = h.grupo + '|' + h.docente + '|' + h.dia + '|' + h.desde;
    if (enGrupo.has(k) || vistos.has(k)) return;
    vistos.add(k);
    avisos.push({ tipo: 'no-en-grupo', grupo: h.grupo, dia: h.dia, desde: h.desde, docente: h.docente, detalle: h.aula });
  });
  return avisos;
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
