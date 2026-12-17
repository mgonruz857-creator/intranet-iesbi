// Panel → Horario y normas (17/12/2026): horas de clase, recreo y normas de Salidas editables. Datos ficticios.
const { crearServidor } = await import('./convivencia/simulador.mts');
const { generarServidorAppsScript } = await import('../src/modulos/convivencia/services/appsScriptServidor.ts');
const { NORMAS_POR_DEFECTO, problemasNormas, limpiarNormas, aplicarNormasCentro, franjaHora, listaHoras } = await import('../src/nucleo/jornada.ts');
// @ts-ignore simulador en JavaScript
const { crearEntorno } = await import('./salidas/simulador.mjs');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra ? ' → ' + extra : ''}`); };
const copia = () => JSON.parse(JSON.stringify(NORMAS_POR_DEFECTO));

console.log('== Comprobación en la web');
ok('las de siempre están bien', problemasNormas(copia()).length === 0);
let n = copia(); n.horas[1].desde = '09:00';
ok('una hora que pisa la anterior', problemasNormas(n).some((p: string) => /empieza antes/.test(p)));
n = copia(); n.recreo = { desde: '11:00', hasta: '11:45' };
ok('un recreo que pisa una hora', problemasNormas(n).some((p: string) => /Recreo/.test(p)));
n = copia(); n.salidas.porEdificio = 0;
ok('cupo 0 no vale', problemasNormas(n).length === 1);
ok('limpiar acepta 8:30 y lo deja 08:30', limpiarNormas({ ...copia(), horas: copia().horas.map((h: any, i: number) => i ? h : { ...h, desde: '8:30' }) })?.horas[0].desde === '08:30');
ok('lista de horas', listaHoras([3, 5]) === '3ª y 5ª' && listaHoras([1, 2, 4]) === '1ª, 2ª y 4ª');

const ADMIN = 'mgonruz857@g.educaand.es', DOC = 'docente.uno@g.educaand.es';
const prof = (id: string, email: string, rol = 'ROLE_DOCENTE') => ({ id_profesor: id, email, nombre: 'N' + id, apellidos: 'A' + id, rol, estado: 'ACTIVO' });
const conv = crearServidor(generarServidorAppsScript(), {
  profesores: [prof('p1', ADMIN, 'ROLE_CONVIVENCIA_ADMIN'), prof('p2', DOC)],
  alumnos: [{ id_alumno: 'a1', nombre: 'Al', apellidos: 'FICTICIO', grupo: '1ESO_A', estado: 'ACTIVO' }],
  sanciones: [], compensaciones: [], audit_logs: [],
});
conv.ctx.crearSecretoIntranet();
const secreto = conv.props.get('SECRETO_INTRANET')!;
const tAdmin = conv.post({ accion: 'login', email: ADMIN, clave: 'clave2026' }).token;
const tDoc = conv.post({ accion: 'login', email: DOC, clave: 'clave2026' }).token;

console.log('== Servidor central');
let r = conv.post({ accion: 'panelLeer', token: tAdmin });
ok('sin guardar: normas null', r.ok && r.normas === null);
r = conv.post({ accion: 'guardarNormasCentro', token: tDoc, normas: copia() });
ok('un docente sin panel no puede', !r.ok);
n = copia(); n.horas[3].desde = '11:45';
r = conv.post({ accion: 'guardarNormasCentro', token: tAdmin, normas: n });
ok('rechaza un recreo pisado', !r.ok && /Recreo|empieza/.test(r.error || ''), r.error);
// Jornada nueva: todo 15 minutos antes, recreo 11:15-11:45, 1ª recomendada, 2 por grupo, 1 por edificio, 8 minutos
n = {
  horas: [
    { desde: '08:15', hasta: '09:15', salidas: 'RECOMENDADA' }, { desde: '09:15', hasta: '10:15', salidas: 'MOTIVO' },
    { desde: '10:15', hasta: '11:15', salidas: 'NO' }, { desde: '11:45', hasta: '12:45', salidas: 'MOTIVO' },
    { desde: '12:45', hasta: '13:45', salidas: 'RECOMENDADA' }, { desde: '13:45', hasta: '14:45', salidas: 'NO' },
  ],
  recreo: { desde: '11:15', hasta: '11:45' }, salidas: { porEdificio: 1, porAula: 2, minutos: 8 },
};
r = conv.post({ accion: 'guardarNormasCentro', token: tAdmin, normas: n });
ok('se guardan', r.ok && r.normas.recreo.desde === '11:15', r.error);
ok('el panel las recibe', conv.post({ accion: 'panelLeer', token: tAdmin }).normas.salidas.minutos === 8);
r = conv.post({ accion: 'leer', token: tDoc });
ok('la app del docente las recibe', r.data.normas_centro && r.data.normas_centro.horas[0].desde === '08:15');
conv.post({ accion: 'guardar', token: tAdmin, data: { ...conv.post({ accion: 'leer', token: tAdmin }).data, normas_centro: null } });
ok('«guardar» de la app no las cambia', !!conv.post({ accion: 'panelLeer', token: tAdmin }).normas);

console.log('== La web las usa (Excel de guardias sin hora escrita)');
aplicarNormasCentro(n, false);
ok('3ª hora = 10:15-11:15', JSON.stringify(franjaHora(3)) === JSON.stringify(['10:15', '11:15']));
aplicarNormasCentro(null, false);
ok('sin normas, las de siempre', JSON.stringify(franjaHora(3)) === JSON.stringify(['10:30', '11:30']));

console.log('== Salidas');
const cab = [['exit_id', 'date', 'student_id', 'classroom_id', 'teacher_email', 'start_time', 'end_time',
  'time_block', 'is_preferred_slot', 'justification', 'is_override', 'override_justification', 'status', 'closed_by']];
const salidas = (central: boolean) => {
  const e = crearEntorno({ Historico_Salidas: cab.map((x) => [...x]) },
    { urlFetch: (_u: string, params: any) => ({ codigo: 200, texto: JSON.stringify(conv.post(JSON.parse(params.payload))) }) });
  if (central) { e.props.SECRETO_INTRANET = secreto; e.props.URL_SERVIDOR_CENTRAL = 'https://script.google.com/macros/s/central-ficticio/exec'; }
  return e;
};
const a = (hhmm: string) => new Date(`2026-10-23T${hhmm}:00+02:00`); // viernes
let sal = salidas(true);
let ns = sal.ctx.normasSalidas_();
ok('cupos del Panel', ns.cupoEdificio === 1 && ns.cupoAula === 2 && ns.minutos === 8);
let f = sal.ctx.franjaDe_(a('08:20'));
ok('08:20 ya es 1ª hora y recomendada', f.bloque === 'BLOCK_1' && f.preferente === true && !f.restringida, JSON.stringify(f));
f = sal.ctx.franjaDe_(a('11:20'));
ok('11:20 es recreo', f.bloque === 'RECREO');
f = sal.ctx.franjaDe_(a('11:50'));
ok('11:50 es 4ª hora, bloque 2, con motivo', f.bloque === 'BLOCK_2' && !f.preferente && !f.restringida);
f = sal.ctx.franjaDe_(a('14:00'));
ok('6ª hora restringida', f.restringida === true);
ok('14:50 fuera de la jornada', sal.ctx.franjaDe_(a('14:50')).bloque === 'FUERA');
ok('fin de bloques', ns.finBloque.BLOCK_1 === 675 && ns.finBloque.BLOCK_2 === 885);
ok('textos', ns.textos.recomendadas === '1ª y 5ª' && ns.textos.restringidas === '3ª y 6ª' && ns.textos.recreo === '11:15 a 11:45' && ns.textos.jornada === 'de 08:15 a 14:45', JSON.stringify(ns.textos));

sal = salidas(false);
ns = sal.ctx.normasSalidas_();
ok('sin servidor central: las de siempre', ns.cupoEdificio === 2 && ns.cupoAula === 1 && ns.minutos === 5 && ns.textos.recomendadas === '3ª y 5ª');
f = sal.ctx.franjaDe_(a('08:40'));
ok('08:40 = 1ª restringida (como siempre)', f.restringida === true && f.bloque === 'BLOCK_1');

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo correcto');
process.exit(fallos ? 1 : 0);
