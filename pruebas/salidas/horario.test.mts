// Lectura del horario de Séneca con una página FICTICIA que imita la posición de los textos del PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { grupoPropio, esGrupoPropio, buscarDocente, buscarPorNombreCortado, grupoAutomatico, interpretarCuadranteGuardias, interpretarPagina, type Texto } from '../../src/nucleo/seneca/horarioSeneca.ts';

const COL = [68, 217, 366, 514, 663]; // inicio de cada columna (lunes … viernes)
function pagina(): Texto[] {
  const t: Texto[] = [
    { s: 'IES Blas Infante', x: 39, y: 15 },
    { s: 'Profesor:', x: 30, y: 64 }, { s: 'PÉREZ FICTICIO,ANA', x: 78, y: 64 },
    { s: 'Lunes', x: 126, y: 120, w: 24 }, { s: 'Martes', x: 272, y: 120, w: 29 }, { s: 'Miérc.', x: 421, y: 120, w: 29 },
    { s: 'Jueves', x: 570, y: 120, w: 29 }, { s: 'Viernes', x: 716, y: 120, w: 34 },
  ];
  const horas = [['8:30', '9:30'], ['9:30', '10:30'], ['10:30', '11:30'], ['11:30', '12:00'], ['12:00', '13:00'], ['13:00', '14:00'], ['14:00', '15:00']];
  horas.forEach(([a, b], i) => { t.push({ s: a, x: 34, y: 136 + i * 32 }, { s: b, x: 34, y: 144 + i * 32 }); });
  const casilla = (col: number, fila: number, lineas: string[]) =>
    lineas.forEach((s, k) => t.push({ s, x: COL[col], y: 136 + fila * 32 + k * 8 }));
  casilla(0, 0, ['MAT 1ESOA', 'A12', '1ºESO A']);
  casilla(2, 1, ['LEN 2BACH', 'B03', '2º BACH-B']);
  casilla(4, 4, ['OPER 1FPB', '1_FPB', '1ºFPB PCP']);
  casilla(1, 5, ['GUARDIA']);
  casilla(3, 6, ['REF', 'A01', '3ºESO C, 3ºESO D']);
  return t;
}

test('lee docente, días, horas y casillas; una casilla sin grupo no tiene grupos', () => {
  const r = interpretarPagina(pagina())!;
  assert.equal(r.profesor, 'PÉREZ FICTICIO,ANA');
  const resumen = r.tramos.map((x) => [x.dia, x.desde, x.hasta, x.asignatura, x.aula, x.grupos.join('+')].join('|'));
  assert.deepEqual(resumen, [
    '1|08:30|09:30|MAT 1ESOA|A12|1ºESO A',
    '3|09:30|10:30|LEN 2BACH|B03|2º BACH-B',
    '5|12:00|13:00|OPER 1FPB|1_FPB|1ºFPB PCP',
    '2|13:00|14:00|GUARDIA||',
    '4|14:00|15:00|REF|A01|3ºESO C+3ºESO D',
  ]);
});

test('casillas sin aula o con la asignatura en dos líneas: el grupo se encuentra igual', () => {
  const t = pagina().filter((x) => x.y < 136);
  const horas = [['8:30', '9:30'], ['9:30', '10:30'], ['10:30', '11:30']];
  horas.forEach(([a, b], i) => { t.push({ s: a, x: 34, y: 136 + i * 40 }, { s: b, x: 34, y: 144 + i * 40 }); });
  const casilla = (col: number, fila: number, lineas: string[]) =>
    lineas.forEach((s, k) => t.push({ s, x: COL[col], y: 136 + fila * 40 + k * 8 }));
  casilla(0, 0, ['SIST. INF.', '1º CFGM SMR']);                              // sin aula
  casilla(1, 1, ['INSTALACIONES', 'FRIGORÍFICAS', 'TALLER 2', '2ºCFGM FRIO']); // asignatura en dos líneas
  casilla(2, 2, ['REUNIÓN DPTO', 'SALA']);                                   // no es una clase
  const r = interpretarPagina(t)!;
  const resumen = r.tramos.map((x) => [x.dia, x.asignatura, x.aula, x.grupos.join('+')].join('|'));
  assert.deepEqual(resumen, [
    '1|SIST. INF.||1º CFGM SMR',
    '2|INSTALACIONES FRIGORÍFICAS|TALLER 2|2ºCFGM FRIO',
    '3|REUNIÓN DPTO|SALA|',
  ]);
});

test('formato del centro: asignatura y aula en una línea, grupo debajo; GUARD y GR_ son guardias', async () => {
  const { tipoGuardia } = await import('../../src/nucleo/seneca/horarioSeneca.ts');
  const t = pagina().filter((x) => x.y < 136);
  const horas = [['8:30', '9:30'], ['10:30', '11:30'], ['11:30', '12:00']];
  horas.forEach(([a, b], i) => { t.push({ s: a, x: 34, y: 136 + i * 40 }, { s: b, x: 34, y: 144 + i * 40 }); });
  const casilla = (col: number, fila: number, lineas: string[][]) =>
    lineas.forEach((l, k) => l.forEach((s, j) => t.push({ s, x: COL[col] + j * 40, y: 136 + fila * 40 + k * 8 })));
  casilla(0, 0, [['MET', 'CM1'], ['1°FRI', 'CME']]);
  casilla(1, 0, [['CONFI', 'CM2'], ['2ºCAL', 'CME']]);
  casilla(4, 1, [['GUARD'], ['GUAR']]);
  casilla(0, 2, [['GR_B3'], ['GR_B3']]);
  casilla(2, 1, [['M55']]);
  const r = interpretarPagina(t)!;
  const resumen = r.tramos.map((x) => [x.dia, x.desde, x.asignatura, x.aula, x.grupos.join('+'), tipoGuardia(x)].join('|'));
  assert.deepEqual(resumen, [
    '1|08:30|MET|CM1|1°FRI CME|',
    '2|08:30|CONFI|CM2|2ºCAL CME|',
    '3|10:30|M55|||',
    '5|10:30|GUARD|GUAR||GUARDIA',
    '1|11:30|GR_B3|GR_B3||GUARDIA_RECREO',
  ]);
});

test('una página sin "Profesor:" no es un horario', () => {
  assert.equal(interpretarPagina([{ s: 'Otra cosa', x: 10, y: 10 }]), null);
});

test('correspondencia de docentes y grupos con la app', () => {
  const profes = [{ email: 'ana@g.educaand.es', nombre: 'Pérez Ficticio, Ana' }, { email: 'luis@g.educaand.es', nombre: 'Luis Gómez Inventado' }];
  assert.equal(buscarDocente('PÉREZ FICTICIO,ANA', profes), 'ana@g.educaand.es');
  assert.equal(buscarDocente('GÓMEZ INVENTADO,LUIS', profes), 'luis@g.educaand.es');
  assert.equal(buscarDocente('OTRA PERSONA,EVA', profes), '');
  const grupos = ['1ESO_A', '2BACH_B', '1_INF'];
  assert.equal(grupoAutomatico('1ºESO A', grupos), '1ESO_A');
  assert.equal(grupoAutomatico('2º BACH-B', grupos), '2BACH_B');
  assert.equal(grupoAutomatico('3ºESO C', grupos), '', 'no existe en la app');
  assert.equal(grupoAutomatico('1ºFPB PCP', grupos), '1_INF', 'FP Básica de Informática');
  assert.equal(grupoAutomatico('2ºFPB PCP', grupos), '', '2_INF no existe en esta lista');
  assert.equal(grupoAutomatico('1°FRI CME', ['1_FRIO', '2_CALOR']), '1_FRIO', 'ciclo de frío');
  assert.equal(grupoAutomatico('2ºCAL CME', ['1_FRIO', '2_CALOR']), '2_CALOR', 'ciclo de calor');
  assert.equal(grupoAutomatico('1°ESO A', grupos), '1ESO_A', 'con el signo de grado');
});

test('grupos que solo cuentan para horarios: Avanza21, autismo y PTVAL', () => {
  const grupos = ['1ESO_A', 'AVANZA21', 'AUTISMO', 'PTVAL'];
  assert.equal(grupoAutomatico('AVANZA21', grupos), 'AVANZA21');
  assert.equal(grupoAutomatico('Avanza 21', grupos), 'AVANZA21');
  assert.equal(grupoAutomatico('AUTISMO', grupos), 'AUTISMO');
  // Como los escribe Séneca en el centro: «AVANZ», «AEE» (aula de autismo) y «PTVAL»
  assert.equal(grupoAutomatico('AVANZ', grupos), 'AVANZA21');
  assert.equal(grupoAutomatico('AEE', grupos), 'AUTISMO');
  assert.equal(grupoAutomatico('AEEA', grupos), 'AUTISMO');
  assert.equal(grupoAutomatico('AEA-A EE', grupos), 'AUTISMO', 'grupo del aula de autismo en el horario de su docente');
  assert.equal(grupoAutomatico('AULA TEA', grupos), 'AUTISMO');
  assert.equal(grupoAutomatico('PTVAL', grupos), 'PTVAL');
  assert.equal(grupoAutomatico('1ºPTVAL A', grupos), 'PTVAL');
  assert.equal(grupoAutomatico('PTVAL', ['1ESO_A']), '', 'fuera de la lista no se asigna');
  // En el formato del centro (dos líneas: «MAT  AE1» y debajo el grupo) se reconocen como grupo aunque no lleven «1º»
  const t: { s: string; x: number; y: number }[] = [
    { s: 'Profesor: FICTICIA PRUEBA,EVA', x: 20, y: 10 },
    { s: 'Lunes', x: 100, y: 30 }, { s: 'Martes', x: 200, y: 30 }, { s: 'Miércoles', x: 300, y: 30 }, { s: 'Jueves', x: 400, y: 30 },
    { s: '8:30', x: 20, y: 50 }, { s: '9:30', x: 20, y: 56 },
    { s: 'MAT AE1', x: 96, y: 50 }, { s: 'PTVAL', x: 96, y: 55 },
    { s: 'LEN AE2', x: 196, y: 50 }, { s: 'AVANZ', x: 196, y: 55 },
    { s: 'AUT AE3', x: 296, y: 50 }, { s: 'AEE', x: 296, y: 55 },
    { s: 'MEDIO AEE', x: 396, y: 50 }, { s: 'AEA-A EE', x: 396, y: 55 },
  ];
  const r = interpretarPagina(t)!;
  assert.deepEqual(r.tramos.map((x) => [x.dia, x.asignatura, x.aula, x.grupos.join('+')].join('|')),
    ['1|MAT|AE1|PTVAL', '2|LEN|AE2|AVANZ', '3|AUT|AE3|AEE', '4|MEDIO AEE||AEA-A EE']);
});

// Cuadrante de guardias FICTICIO que imita el PDF «Horarios de grupos» del grupo GUARDIA (letra de ancho fijo, 4,8 por letra)
function cuadranteFicticio(): Texto[][] {
  const w = (s: string) => s.length * 4.8;
  const t = (s: string, x: number, y: number): Texto => ({ s, x, y, w: w(s) });
  const p1: Texto[] = [
    t('IES Blas Infante', 36, 15), t('HORARIOS DE GRUPOS', 190, 48), t('Grupo:', 26.4, 64), t('GUARDIA', 60.1, 64),
    t('Lunes', 98.4, 104), t('Martes', 196.8, 104), t('Miérc.', 297.6, 104), t('Jueves', 398.3, 104), t('Viernes', 496.8, 104),
    t('8:30', 31.2, 120), t('9:30', 31.2, 128),
    t('GUARD', 64.9, 120), t('PEREZ MAT', 64.9, 128), t('GUARD', 64.9, 136), t('EVA', 64.9, 144), t('LEN', 93.7, 144),
    t('GUARD', 165.5, 120), t('PEREZ MAT', 165.5, 128),
    t('9:30', 31.2, 208), t('10:30', 31.2, 216),
    t('GUARD', 266.5, 208), t('EVA', 266.5, 216), t('LEN', 295.2, 216),
    t('Profesores:', 26.4, 755),
    t('PEREZ MAT', 36, 763), t('PÉREZ FICTICIO, ANA', 132.1, 763), t('EVA', 256.8, 763), t('LEN', 285.6, 763),
    t('INVENTADA', 352.9, 763), t('SANZ,', 401, 763), t('EVA', 430, 763),
  ];
  const p2: Texto[] = [
    t('IES Blas Infante', 36, 15), t('Grupo:', 26.4, 48), t('GUARDIA', 60.1, 48),
    t('LUIS_ ING', 36, 56), t('LUIS GÓMEZ INVENTADO MAR', 132.1, 56),
    t('Asignaturas:', 26.4, 64), t('GUARD', 36, 72), t('GUARDIA', 93.5, 72),
  ];
  return [p1, p2];
}

test('cuadrante de guardias de Séneca: guardias por docente y leyenda en dos páginas', () => {
  const c = interpretarCuadranteGuardias(cuadranteFicticio())!;
  assert.deepEqual(c.guardias.map((g) => [g.clave, g.dia, g.desde, g.hasta].join('|')), [
    'PEREZ MAT|1|08:30|09:30', 'EVA LEN|1|08:30|09:30', 'PEREZ MAT|2|08:30|09:30', 'EVA LEN|3|09:30|10:30',
  ]);
  assert.deepEqual(c.nombres, { 'PEREZ MAT': 'PÉREZ FICTICIO, ANA', 'EVA LEN': 'INVENTADA SANZ, EVA', 'LUIS_ ING': 'LUIS GÓMEZ INVENTADO MAR' });
  assert.equal(interpretarCuadranteGuardias([cuadranteFicticio()[0].map((x) => (x.s === 'GUARDIA' ? { ...x, s: '1ºESO A' } : x))]), null, 'otro grupo no es el cuadrante');
});

test('nombre cortado de la leyenda → docente', () => {
  const nombres = ['PÉREZ FICTICIO,ANA', 'INVENTADA SANZ,EVA MARÍA', 'GÓMEZ INVENTADO,LUIS MARTÍN', 'Pérez Ficticio, Antonio'];
  assert.equal(buscarPorNombreCortado('INVENTADA SANZ, EVA MAR', nombres), 1, 'cortado a 23 letras');
  assert.equal(buscarPorNombreCortado('LUIS MARTÍN GÓMEZ INVEN', nombres), 2, 'con el nombre delante');
  assert.equal(buscarPorNombreCortado('PÉREZ FICTICIO, AN', nombres), -1, 'dos posibles: no se elige');
  assert.equal(buscarPorNombreCortado('PEREZ FICTICIO , ANA', nombres), 0, 'espacios raros junto a la coma');
});


test('desdobles: grupo propio con su nombre de Séneca (04/12/2026)', () => {
  assert.equal(grupoPropio('  1ºA_D   ESO '), 'G:1ºA_D ESO');
  assert.equal(grupoPropio('<b>3CDIV/4ADIV ESO</b>'), 'G:b3CDIV/4ADIV ESO/b');
  assert.equal(grupoPropio(''), '');
  assert.ok(esGrupoPropio('G:1ºA_D ESO') && !esGrupoPropio('1ESO_A') && !esGrupoPropio('GUARDIA'));
});
