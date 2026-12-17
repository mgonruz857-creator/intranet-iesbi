// Importación de alumnado: grupos del archivo que no son del centro y grupos del centro sin alumnado (datos ficticios).
import * as XLSX from 'xlsx';
const { reconocerGrupoEducativo: R, parsearArchivoODSoExcel, revisarGruposImportacion } =
  await import('../../src/modulos/convivencia/services/odsImportService.ts');
const { LISTA_GRUPOS_OFICIALES } = await import('../../src/modulos/convivencia/types/convivencia.ts');
let fallos = 0; const ok = (t: string, c: boolean, x = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${x ? ' → ' + x : ''}`); };

// Formas en que puede venir cada grupo
const casos: [string, string | null][] = [
  ['1º ESO A', '1ESO_A'], ['1 ESO A', '1ESO_A'], ['1ESOA', '1ESO_A'], ['1ESO_A', '1ESO_A'], ['4º ESO D', '4ESO_D'],
  ['1º E.S.O. B', '1ESO_B'], ['3º ESO (C)', '3ESO_C'], ['2ºESO-A', '2ESO_A'],
  ['1º BACH A', '1BACH_A'], ['2 BACH D', '2BACH_D'], ['1BACHA', '1BACH_A'], ['2º Bachillerato C', '2BACH_C'], ['1º BTO B', '1BACH_B'],
  ['1º FRÍO', '1_FRIO'], ['2 FRIO', '2_FRIO'], ['1º CALOR', '1_CALOR'], ['2º CALOR', '2_CALOR'], ['1º INF', '1_INF'], ['2º FPB', '2_INF'],
  // Lo que antes se metía en otro grupo sin avisar
  ['1º ESO E', null], ['5º ESO A', null], ['3º BACH A', null], ['1º ESO', null], ['FRÍO', null], ['1º DAM', null], ['', null], ['Aula de apoyo', null],
];
for (const [t, esperado] of casos) ok(`«${t}» → ${esperado ?? 'no reconocido'}`, R(t) === esperado, String(R(t)));
ok('todos los grupos del centro se reconocen por su nombre', LISTA_GRUPOS_OFICIALES.every((g: any) => R(g.etiqueta) === g.codigo),
  LISTA_GRUPOS_OFICIALES.filter((g: any) => R(g.etiqueta) !== g.codigo).map((g: any) => g.etiqueta).join());

// Archivo ficticio con un grupo nuevo (1º ESO E) y sin 2º BACH D ni 2º CALOR
const filasHoja = [['Apellidos y Nombre', 'Curso']];
LISTA_GRUPOS_OFICIALES.filter((g: any) => !['2BACH_D', '2_CALOR'].includes(g.codigo))
  .forEach((g: any, i: number) => filasHoja.push([`FICTICIO ${i}, Alumno`, g.etiqueta]));
filasHoja.push(['NUEVO UNO, Ana', '1º ESO E'], ['NUEVO DOS, Luis', '1º ESO E'], ['ERRATA, Eva', '1º EOS A']);
const libro = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filasHoja), 'Alumnado');
const buf = XLSX.write(libro, { type: 'array', bookType: 'xlsx' });
const { filas } = parsearArchivoODSoExcel(buf);
ok('lee todas las filas', filas.length === filasHoja.length - 1, String(filas.length));
ok('marca las filas con curso desconocido', filas.filter((f: any) => f.grupoNoReconocido).length === 3);
const r = revisarGruposImportacion(filas);
ok('agrupa los cursos desconocidos con su número de alumnos',
  JSON.stringify(r.desconocidos.map((d: any) => [d.texto, d.alumnos])) === JSON.stringify([['1º EOS A', 1], ['1º ESO E', 2]]), JSON.stringify(r.desconocidos));
ok('da ejemplos de alumnos', r.desconocidos[1].ejemplos.join('|') === 'NUEVO UNO, Ana|NUEVO DOS, Luis');
ok('detecta los grupos del centro sin alumnado', r.sinAlumnado.join() === '2_CALOR,2BACH_D', r.sinAlumnado.join());

const completo = revisarGruposImportacion(LISTA_GRUPOS_OFICIALES.map((g: any) => ({ nombre: 'A', apellidos: 'B', grupo: g.codigo })));
ok('sin avisos cuando el archivo trae todos los grupos', !completo.desconocidos.length && !completo.sinAlumnado.length);
ok('sin avisos de grupos vacíos si no hay ningún alumno reconocido', revisarGruposImportacion([]).sinAlumnado.length === 0);

// Grupos del Panel (Panel → Grupos): un grupo nuevo se reconoce, uno retirado no
const N = await import('../../src/nucleo/grupos.ts');
const { esGrupoCicloFP, esGrupoInformatica } = await import('../../src/modulos/convivencia/data/rofCatalog.ts');
const { esGrupoESO } = await import('../../src/modulos/convivencia/services/carnetPuntos.ts');
const conPanel = N.GRUPOS_POR_DEFECTO.map((x: any) => (x.codigo === '2BACH_D' ? { ...x, activo: false } : x));
conPanel.push({ codigo: '1ESO_E', etiqueta: '1º ESO E', etapa: 'ESO', descripcion: '', edificio: 'A', conflictivo: false, activo: true, seneca: ['1ºE ESO'] });
conPanel.push({ codigo: '1_DAM', etiqueta: '1º DAM', etapa: 'CICLOS', descripcion: '', edificio: 'B', conflictivo: true, activo: true, seneca: ['1º Desarrollo Apps'] });
N.aplicarGruposCentro(conPanel, false);
ok('con el grupo dado de alta en el Panel, «1º ESO E» se reconoce', R('1º ESO E') === '1ESO_E');
ok('también por otro nombre suyo («1ºE ESO»)', R('1ºE ESO') === '1ESO_E');
ok('un ciclo nuevo se reconoce por su nombre y por otro nombre', R('1º DAM') === '1_DAM' && R('1º desarrollo apps') === '1_DAM');
ok('un grupo retirado ya no se reconoce', R('2º BACH D') === null);
ok('la lista de Convivencia lleva los nuevos y no el retirado',
  LISTA_GRUPOS_OFICIALES.some((g: any) => g.codigo === '1_DAM') && !LISTA_GRUPOS_OFICIALES.some((g: any) => g.codigo === '2BACH_D'));
ok('el retirado conserva su nombre', N.etiquetaDeGrupo('2BACH_D') === '2º BACH D');
ok('el ciclo nuevo tiene el régimen de puntos de los ciclos', esGrupoCicloFP('1_DAM') && !esGrupoInformatica('1_DAM'));
ok('1º ESO E es ESO (recuperación semanal)', esGrupoESO('1ESO_E'));
const r2 = revisarGruposImportacion([{ nombre: 'A', apellidos: 'B', grupo: '1ESO_E' } as any]);
ok('el retirado no sale como «grupo sin alumnado»', !r2.sinAlumnado.includes('2BACH_D'));
N.aplicarGruposCentro(null, false);
ok('sin lista del Panel, vuelven los de siempre', R('2º BACH D') === '2BACH_D' && R('1º ESO E') === null);

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo correcto');
process.exit(fallos ? 1 : 0);
