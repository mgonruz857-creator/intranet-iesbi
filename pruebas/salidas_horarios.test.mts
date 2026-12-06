// Salidas al baño con los horarios actuales del panel (lector de Séneca, grupos propios/desdobles «G:…»,
// grupos solo de horario Avanza21/autismo/PTVAL, guardias y sustituciones), en el servidor único. Datos ficticios.
const { madrid } = await import('./salidas/simulador.mjs');
const { crearServidorUnico } = await import('./unico/entorno.mts');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra ? ' → ' + extra : ''}`); };

const ADMIN = 'mgonruz857@g.educaand.es', ANA = 'ana.prueba@g.educaand.es', BEA = 'bea.prueba@g.educaand.es',
  TIT = 'titular.prueba@g.educaand.es', SUS = 'sustituto.prueba@g.educaand.es', CAR = 'carlos.prueba@g.educaand.es', MAR = 'marta.prueba@g.educaand.es';
const prof = (id: string, email: string, rol = 'ROLE_DOCENTE', extra = {}) =>
  ({ id_profesor: id, email, nombre: 'N' + id, apellidos: 'A' + id, rol, estado: 'ACTIVO', ...extra });
const GRUPOS = ['1ESO_A', '2ESO_B', '3ESO_C', '4ESO_A', '1BACH_A', '2BACH_B', '1_INF', '2_INF', '1_FRIO', '2_CALOR'];
const alumnos: any[] = [];
GRUPOS.forEach((g) => { for (let i = 1; i <= 3; i++) alumnos.push({ id_alumno: `${g}-${i}`, nombre: 'Al' + i, apellidos: 'FICTICIO ' + g, grupo: g, estado: 'ACTIVO' }); });

const { srv } = crearServidorUnico({
  profesores: [prof('p1', ADMIN, 'ROLE_CONVIVENCIA_ADMIN'), prof('p2', ANA, 'ROLE_DOCENTE', { tutor_de_grupo: '4ESO_A' }),
    prof('p3', BEA), prof('p4', TIT), prof('p5', SUS), prof('p6', CAR, 'ROLE_DOCENTE', { tutor_de_grupo: '1BACH_A' }),
    { id_profesor: 'p7', email: MAR, nombre: 'Marta', apellidos: 'de la Torre Ruiz', rol: 'ROLE_DOCENTE', estado: 'ACTIVO' }],
  alumnos, sanciones: [], compensaciones: [], audit_logs: [],
});
const post = (o: any) => srv.post(o);
const entrar = (email: string) => post({ accion: 'login', email, clave: 'clave2026' }).token;
const tAdmin = entrar(ADMIN), tAna = entrar(ANA), tBea = entrar(BEA), tTit = entrar(TIT), tSus = entrar(SUS), tCar = entrar(CAR), tMar = entrar(MAR);
srv.props.set('ID_HOJA_SALIDAS', 'hoja-salidas');
srv.ctx.salidasConfigurarHoja();
const sal = (accion: string, token: string, datos: any = {}) => post({ modulo: 'salidas', accion, token, ...datos });
const LUNES = '2026-11-23', MARTES = '2026-11-24';
const reloj = (fecha: string, hora: string) =>
  srv.props.set('RELOJ_PRUEBAS', JSON.stringify({ real: Date.now(), ficticio: madrid(fecha, hora).getTime() }));

console.log('== Horario del lunes de Ana (como lo deja el lector de Séneca en el panel)');
let r = post({ accion: 'guardarHorarios', token: tAdmin, filas: [
  [ANA, 1, '08:30', '09:30', '1ESO_A', 'A01'],
  [ANA, 1, '09:30', '10:30', 'G:1ºA_D ESO', 'A02'],    // desdoble (grupo propio)
  [ANA, 1, '10:30', '11:30', '2ESO_B', 'B01'],
  [ANA, 1, '11:30', '12:00', 'GUARDIA_RECREO', ''],
  [ANA, 1, '12:00', '13:00', 'AVANZA21', 'C01'],        // grupo solo de horario
  [ANA, 1, '13:00', '14:00', 'GUARDIA', ''],
  [ANA, 1, '14:00', '15:00', '1_INF', 'T01'],
  [BEA, 1, '10:30', '11:30', '2BACH_B', 'A10'],
  [BEA, 1, '13:00', '14:00', '1_FRIO', 'T02'],
  [TIT, 2, '10:30', '11:30', '3ESO_C', 'B05'],
] });
ok('se guardan los horarios (con desdoble y grupo solo de horario)', r.ok, JSON.stringify(r));

const estado = (t: string, fecha: string, hora: string, grupo = '') => { reloj(fecha, hora); return sal('estado', t, grupo ? { grupo } : {}); };

console.log('== Grupo que propone Salidas según la hora');
r = estado(tAna, LUNES, '08:45');
ok('1ª hora → 1º ESO A (edificio B), hora sin salidas', r.ok && r.grupo === '1ESO_A' && r.edificio === 'B' && r.franja.restringida === true, JSON.stringify({ g: r.grupo, e: r.edificio, f: r.franja }));
r = estado(tAna, LUNES, '09:45');
ok('2ª hora en un desdoble → no propone un grupo que no es el suyo (ni su tutoría)', r.ok && r.grupo_horario === '' && r.grupo === '', JSON.stringify({ g: r.grupo, gh: r.grupo_horario }));
r = estado(tAna, LUNES, '10:45');
ok('3ª hora → 2º ESO B (edificio A), hora recomendada', r.ok && r.grupo === '2ESO_B' && r.edificio === 'A' && r.franja.preferente === true);
r = estado(tAna, LUNES, '11:40');
ok('recreo → sin grupo propuesto', r.ok && r.franja.bloque === 'RECREO' && r.grupo === '', JSON.stringify({ g: r.grupo, f: r.franja.bloque }));
r = estado(tAna, LUNES, '12:15');
ok('4ª hora en Avanza21 → no propone su tutoría', r.ok && r.grupo === '' && !(r.grupos || []).includes('AVANZA21'), JSON.stringify({ g: r.grupo }));
r = estado(tAna, LUNES, '13:15');
ok('5ª hora de guardia → no propone su tutoría', r.ok && r.grupo === '', JSON.stringify({ g: r.grupo }));
r = estado(tAna, LUNES, '13:15', '3ESO_C');
ok('...pero puede elegir a mano el grupo que cubre', r.ok && r.grupo === '3ESO_C' && r.alumnos.length === 3);
r = estado(tAna, LUNES, '14:15');
ok('6ª hora → 1º FP Básica (edificio A)', r.ok && r.grupo === '1_INF' && r.edificio === 'A');
r = estado(tAna, MARTES, '10:45');
ok('hora libre en su horario → que elija él (no su tutoría)', r.ok && r.grupo === '', JSON.stringify({ g: r.grupo }));
r = estado(tAna, MARTES, '10:45', '4ESO_A');
ok('...y si elige su tutoría, se le abre', r.ok && r.grupo === '4ESO_A' && r.edificio === 'A');
r = estado(tCar, MARTES, '10:45');
ok('quien no tiene horario cargado → su tutoría, como antes', r.ok && r.grupo === '1BACH_A' && r.edificio === 'B', JSON.stringify({ g: r.grupo }));
ok('la lista de grupos es la de Convivencia (sin desdobles ni grupos solo de horario)', GRUPOS.every((g) => r.grupos.includes(g))
  && !r.grupos.some((g: string) => /^G:|AVANZA|AUTISMO|PTVAL|GUARDIA/.test(g)), JSON.stringify(r.grupos));

console.log('== Edificios');
const edif: Record<string, string> = {};
GRUPOS.forEach((g) => { edif[g] = estado(tBea, MARTES, '10:45', g).edificio; });
ok('A = 2º y 4º ESO, 2º Bach y 1º FP Básica; B = el resto', JSON.stringify(edif) === JSON.stringify({
  '1ESO_A': 'B', '2ESO_B': 'A', '3ESO_C': 'B', '4ESO_A': 'A', '1BACH_A': 'B', '2BACH_B': 'A', '1_INF': 'A', '2_INF': 'B', '1_FRIO': 'B', '2_CALOR': 'B' }), JSON.stringify(edif));

console.log('== Normas al autorizar');
const aut = (t: string, alumno: string, grupo: string, extra: any = {}) => sal('autorizar', t, { alumno, grupo, ...extra });
reloj(LUNES, '08:45');
r = aut(tAna, '1ESO_A-1', '1ESO_A');
ok('1ª hora sin excepción → no', !r.ok && r.codigo === 'ERROR_HORA_NO_PERMITIDA');
r = aut(tAna, '1ESO_A-1', '1ESO_A', { excepcion_hora: true, justificacion: 'Se encuentra mal' });
ok('1ª hora con excepción y motivo → sí', r.ok, JSON.stringify(r));
const salidaPrimera = r.exit_id;
ok('regreso', sal('regreso', tAna, { exit_id: salidaPrimera }).ok);
reloj(LUNES, '09:45');
r = aut(tAna, '1ESO_A-1', '1ESO_A', { justificacion: 'Otra vez' });
ok('2ª salida del mismo alumno en el tramo → pide justificación especial', !r.ok && r.codigo === 'DUPLICADO' && r.previous_teacher === ANA, JSON.stringify(r));
ok('...y dice quién la autorizó con nombre y primer apellido, no con el correo', r.previous_teacher_nombre === 'Np2 Ap2' && /autorizó Np2 Ap2\)/.test(r.mensaje), JSON.stringify(r));
r = sal('estado', tAna, { grupo: '1ESO_A' });
ok('la lista del grupo también lleva el nombre de quien autorizó', r.alumnos.find((a: any) => a.id === '1ESO_A-1').salidas[0].docente_nombre === 'Np2 Ap2');
r = aut(tAna, '1ESO_A-1', '1ESO_A', { justificacion: 'Otra vez', justificacion_excepcional: 'Indispuesto, avisada la familia' });
ok('...y con ella se autoriza', r.ok && r.is_override === true);
sal('regreso', tAna, { exit_id: r.exit_id });
reloj(LUNES, '10:45');
r = aut(tAna, '2ESO_B-1', '2ESO_B');
ok('3ª hora: salida directa (edificio A, 1 fuera)', r.ok, JSON.stringify(r));
r = aut(tBea, '2BACH_B-1', '2BACH_B');
ok('otro grupo del edificio A (2 fuera)', r.ok);
r = sal('estado', tAna, { grupo: '2ESO_B' });
ok('la tarjeta de «Fuera del aula» lleva nombre y primer apellido', r.activas.some((x: any) => x.docente_corto === 'Np3 Ap3') && r.activas.some((x: any) => x.docente_corto === 'Np2 Ap2'), JSON.stringify(r.activas.map((x: any) => x.docente_corto)));
r = aut(tBea, '4ESO_A-1', '4ESO_A');
ok('un tercero del edificio A → espera (máximo 2)', !r.ok && r.codigo === 'ERROR_EDIFICIO_LLENO', JSON.stringify(r));
r = aut(tBea, '3ESO_C-1', '3ESO_C');
ok('...mientras el edificio B sí puede', r.ok, JSON.stringify(r));
r = aut(tAna, '2ESO_B-2', '2ESO_B');
ok('máximo 1 fuera por grupo', !r.ok);
reloj(LUNES, '11:40');
r = aut(tAna, '2ESO_B-2', '2ESO_B');
ok('recreo → no', !r.ok && r.codigo === 'ERROR_RECREO_ACTIVE');
reloj(LUNES, '12:15');
r = estado(tAna, LUNES, '12:15', '2ESO_B');
ok('al acabar el tramo 1 se cierran solas las salidas sin regreso', r.ok && r.activas.length === 0, JSON.stringify(r.activas));
r = aut(tAna, '1ESO_A-1', '1ESO_A', { justificacion: 'Lo necesita' });
ok('4ª hora sin excepción → no', !r.ok && r.codigo === 'ERROR_HORA_NO_PERMITIDA');
reloj(LUNES, '13:15');
r = aut(tAna, '1ESO_A-1', '1ESO_A');
ok('5ª hora: el alumno que salió dos veces antes del recreo puede salir en el tramo 2', r.ok, JSON.stringify(r));
r = aut(tMar, '2ESO_B-3', '2ESO_B');
r = sal('estado', tAna, { grupo: '2ESO_B' });
ok('primer apellido con partículas: «Marta de la Torre»', r.activas.some((x: any) => x.docente_corto === 'Marta de la Torre'), JSON.stringify(r.activas.map((x: any) => x.docente_corto)));
r = aut(tAna, 'AVANZA21-1', 'AVANZA21');
ok('no hay alumnado de grupos solo de horario', !r.ok && r.codigo === 'ERROR_ALUMNO_NO_ENCONTRADO');

console.log('== Sustituciones');
r = post({ accion: 'gestionarSustitucion', token: tAdmin, operacion: 'iniciar', titular: TIT, email: SUS });
ok('se registra la sustitución', r.ok, JSON.stringify(r));
r = estado(tSus, MARTES, '10:45');
ok('el sustituto ve el grupo del horario del titular (3º ESO C)', r.ok && r.grupo === '3ESO_C', JSON.stringify({ g: r.grupo }));
r = estado(tTit, MARTES, '10:45');
ok('el titular de baja no entra', !r.ok);

srv.props.delete('RELOJ_PRUEBAS');
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo correcto');
if (fallos) process.exit(1);
