// Cuadrante de guardias de Dirección (Excel por trimestre, 09/12/2026): lector, emparejar nombres, servidor central
// y Guardias usando el trimestre de cada fecha. Todo con datos ficticios.
const { crearServidor } = await import('./convivencia/simulador.mts');
const { generarServidorAppsScript } = await import('../src/modulos/convivencia/services/appsScriptServidor.ts');
const { leerCuadranteDireccion, emparejarNombre } = await import('../src/nucleo/seneca/cuadranteDireccion.ts');
const { crearCuadranteXlsx, cuadranteCentroFicticio } = await import('./cuadrante_ficticio.mts');
const { DATOS } = await import('./usuarios/centro.mts');
// @ts-ignore simulador en JavaScript
const { crearEntorno } = await import('./salidas/simulador.mjs');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra ? ' → ' + extra : ''}`); };

console.log('== Lector del Excel (formato del de Dirección)');
const tri = leerCuadranteDireccion(crearCuadranteXlsx(cuadranteCentroFicticio()));
ok('tres trimestres, en orden', tri.map((t: any) => t.numero).join() === '1,2,3', tri.map((t: any) => t.hoja).join());
const t1 = tri[0], t2 = tri[1], t3 = tri[2];
const celda = (t: any, nombre: string, dia: number, hora: number) => t.celdas.find((c: any) => c.nombre === nombre && c.dia === dia && c.hora === hora);
ok('una hora con su franja: 1ª = 08:30-09:30', celda(t1, 'Javi Joven', 1, 1)?.desde === '08:30' && celda(t1, 'Javi Joven', 1, 1)?.hasta === '09:30');
ok('4ª hora = 12:00-13:00 (después del recreo)', celda(t1, 'Lucía Tutora', 1, 4)?.desde === '12:00');
ok('«(PAC)» en azul: guardia en el aula PAC, sin «(PAC)» en el nombre', celda(t1, 'Carmen Veterana', 2, 1)?.tipo === 'GUARDIA_PAC');
ok('en rojo: guardia que se pierde ese trimestre', celda(t1, 'Antonio Guardia', 4, 2)?.tipo === 'PIERDE');
ok('lo demás: guardia normal', celda(t1, 'Elena Titular', 3, 1)?.tipo === 'GUARDIA');
ok('celda con dos nombres: se leen los dos, cada uno con su color',
  celda(t1, 'Rosa Jefatura', 3, 6)?.tipo === 'GUARDIA' && celda(t1, 'Carmen Veterana', 3, 6)?.tipo === 'PIERDE');
ok('la leyenda «En rojo…» no se toma por un docente', !t1.celdas.some((c: any) => /rojo/i.test(c.nombre)) && !t2.celdas.some((c: any) => /rojo/i.test(c.nombre)));
ok('2º trimestre: sin marcas de PAC, hereda las del 1º (mismas personas y franja)',
  celda(t2, 'Carmen Veterana', 2, 1)?.tipo === 'GUARDIA_PAC' && celda(t2, 'Carmen Veterana', 2, 1)?.pacHeredado === true
  && t2.celdas.filter((c: any) => c.tipo === 'GUARDIA_PAC').length === t1.celdas.filter((c: any) => c.tipo === 'GUARDIA_PAC').length);
ok('2º trimestre: sus propias guardias en rojo', celda(t2, 'Javi Joven', 1, 1)?.tipo === 'PIERDE' && celda(t2, 'Antonio Guardia', 4, 2)?.tipo === 'GUARDIA');
ok('3º trimestre igual', celda(t3, 'Javi Joven', 1, 1)?.tipo === 'GUARDIA' && celda(t3, 'Lucía Tutora', 2, 6)?.tipo === 'PIERDE');
let error = '';
try { leerCuadranteDireccion(crearCuadranteXlsx([{ nombre: 'Hoja', horas: {} }])); } catch (e: any) { error = e.message; }
ok('un Excel sin cuadrante da un aviso claro', /LUNES/.test(error), error);

console.log('== Emparejar nombres con el profesorado');
const docs = DATOS.profesores.map((p: any) => ({ email: p.email, nombre: p.nombre, apellidos: p.apellidos }));
const em = (n: string) => emparejarNombre(n, docs).split('.')[0];
ok('diminutivo: «Javi Joven» → Javier Joven', em('Javi Joven') === 'javier');
ok('errata de una letra: «Carmen Veteranna» → Carmen Veterana', em('Carmen Veteranna') === 'carmen');
ok('nombre que no es de nadie: sin docente', emparejarNombre('Pablo Desconocido', docs) === '');
const otros = [
  { email: 'a@x', nombre: 'María Jesús', apellidos: 'Pérez Gómez' }, { email: 'b@x', nombre: 'Francisco', apellidos: 'Durán Mena' },
  { email: 'c@x', nombre: 'Laura', apellidos: 'Álvarez Ruiz' }, { email: 'd@x', nombre: 'Laura', apellidos: 'Álvarez Soto' },
  { email: 'e@x', nombre: 'Antonio', apellidos: 'Gutiérrez Luna' }, { email: 'f@x', nombre: 'María José', apellidos: 'Ruiz Torres' },
  { email: 'g@x', nombre: 'José Vicente', apellidos: 'Angulo Paz' }, { email: 'h@x', nombre: 'Inmaculada', apellidos: 'Jiménez Ortiz' },
  { email: 'i@x', nombre: 'Dolores', apellidos: 'Jiménez Vela' }, { email: 'j@x', nombre: 'Toñi', apellidos: 'Caballero Ríos' },
  { email: 'k@x', nombre: 'Miguel Ángel', apellidos: 'Crespín Alba' }];
const casos: [string, string][] = [['Susi Pérez', 'a@x'], ['Paco Durán', 'b@x'], ['Laura Álvarez FOL', ''], ['Laura Álvarez (ING)', ''],
  ['Antonio Guitérrez', 'e@x'], ['Mª José Ruiz', 'f@x'], ['M.José Ruiz ', 'f@x'], ['Jose V Angulo', 'g@x'], ['José Vicente Angulo', 'g@x'],
  ['Inma Jiménez', 'h@x'], ['Loles Jiménez', 'i@x'], ['Toñi Caballero', 'j@x'], ['Miguel A Crespín', 'k@x'], ['Alicia Historia', '']];
for (const [n, e] of casos) ok(`«${n}» → ${e || 'sin docente (se elige a mano)'}`, emparejarNombre(n, otros) === e, emparejarNombre(n, otros));

console.log('== Servidor central');
const D = (n: string) => n + '.prueba@g.educaand.es';
const ADMIN = 'mgonruz857@g.educaand.es', JEFA = D('jefa'), DOC = D('doc'), FALTA = D('falta'), FALTA2 = D('falta2');
const SENECA = D('seneca'), NORMAL = D('normal'), PAC = D('pac');
const prof = (id: string, email: string, rol = 'ROLE_DOCENTE') => ({ id_profesor: id, email, nombre: 'N' + id, apellidos: 'A' + id, rol, estado: 'ACTIVO' });
const conv = crearServidor(generarServidorAppsScript(), {
  profesores: [prof('p0', ADMIN, 'ROLE_CONVIVENCIA_ADMIN'), prof('p1', JEFA), prof('p2', DOC), prof('p3', FALTA), prof('p4', FALTA2),
    prof('p5', SENECA), prof('p6', NORMAL), prof('p7', PAC)],
  alumnos: [], sanciones: [], compensaciones: [], audit_logs: [],
});
conv.ctx.crearSecretoIntranet();
const secreto = conv.props.get('SECRETO_INTRANET')!;
const login = (email: string) => conv.post({ accion: 'login', email, clave: 'clave2026' }).token;
const tAdmin = login(ADMIN), tDoc = login(DOC);
conv.post({ accion: 'guardarPermisos', token: tAdmin, email: JEFA, permisos: { guardias: 'JEFATURA' } });
// Séneca: SENECA de guardia los lunes a 1ª, y guardia de recreo de NORMAL
let r = conv.post({ accion: 'guardarHorarios', token: tAdmin, filas: [
  [FALTA, 1, '08:30', '09:30', '1ESO_B', 'B02'], [FALTA2, 1, '08:30', '09:30', '2ESO_A', 'B03'],
  [SENECA, 1, '08:30', '09:30', 'GUARDIA', ''], [NORMAL, 1, '11:30', '12:00', 'GUARDIA_RECREO', '']] });
ok('horario de Séneca guardado', r.ok, JSON.stringify(r));
const cuadrante = {
  archivo: 'EQUIPOS DE GUARDIA FICTICIO.xlsx',
  trimestres: [
    // 1er trimestre: a 1ª del lunes, NORMAL de guardia, PAC en el aula PAC y SENECA la pierde (rojo)
    { nombre: '1º trimestre', desde: '2026-09-15', filas: [[NORMAL, 1, '08:30', '09:30', 'GUARDIA'], [PAC, 1, '08:30', '09:30', 'GUARDIA_PAC'],
      [SENECA, 1, '08:30', '09:30', 'PIERDE'], ['no.existe@g.educaand.es', 1, '08:30', '09:30', 'GUARDIA'], [NORMAL, 9, '08:30', '09:30', 'GUARDIA']] },
    // 2º trimestre: SENECA sí la hace
    { nombre: '2º trimestre', desde: '2027-01-08', filas: [[SENECA, 1, '08:30', '09:30', 'GUARDIA'], [PAC, 1, '08:30', '09:30', 'GUARDIA_PAC']] },
  ],
  sinDocente: ['Pablo Desconocido'],
  correspondencias: { 'Paco Normal': NORMAL },
};
r = conv.post({ accion: 'guardarCuadranteGuardias', token: tDoc, ...cuadrante });
ok('un docente no puede guardar el cuadrante', !r.ok && r.codigo === 'PROHIBIDO');
r = conv.post({ accion: 'guardarCuadranteGuardias', token: tAdmin, ...cuadrante, trimestres: [{ nombre: 'x', desde: '', filas: [] }] });
ok('sin fecha de inicio no se guarda', !r.ok);
r = conv.post({ accion: 'guardarCuadranteGuardias', token: tAdmin, ...cuadrante });
ok('el administrador del panel lo guarda (sin filas de docentes que no existen ni días imposibles)', r.ok && r.guardias === 5 && r.trimestres === 2, JSON.stringify(r));
let panel = conv.post({ accion: 'panelLeer', token: tAdmin });
ok('el panel lo lee, con las perdidas y los nombres sin docente', panel.cuadranteGuardias?.trimestres?.[0]?.filas?.length === 3
  && panel.cuadranteGuardias.sinDocente.join() === 'Pablo Desconocido' && panel.correspondencias['Paco Normal'] === NORMAL);
const firmar = (modulo: string) => {
  const crypto = require('crypto');
  const datos = JSON.stringify({ modulo, exp: Date.now() + 60000, n: Math.random() });
  return { datos, firma: crypto.createHmac('sha256', secreto).update(datos).digest('base64') };
};
const { createRequire } = await import('module');
const require = createRequire(import.meta.url);
r = conv.post({ accion: 'datosCentro', peticion: firmar('guardias') });
ok('Guardias recibe el cuadrante sin las guardias perdidas', r.ok && r.cuadranteGuardias.trimestres[0].filas.length === 2
  && !r.cuadranteGuardias.trimestres[0].filas.some((f: any) => f[4] === 'PIERDE'));
r = conv.post({ accion: 'datosCentro', peticion: firmar('salidas') });
ok('Salidas no lo recibe', r.ok && r.cuadranteGuardias === undefined);
r = conv.post({ accion: 'guardar', token: tAdmin, data: { ...JSON.parse(conv.drive.archivos['DB']), cuadrante_guardias: null } });
ok('«guardar» de convivencia no lo puede cambiar', !!JSON.parse(conv.drive.archivos['DB']).cuadrante_guardias);

console.log('== Guardias usa el trimestre de cada fecha');
const gua = crearEntorno({}, {
  codigo: 'guardias',
  urlFetch: (_url: string, params: any) => ({ codigo: 200, texto: JSON.stringify(conv.post(JSON.parse(params.payload))) }),
});
gua.props.SECRETO_INTRANET = secreto;
gua.props.URL_SERVIDOR_CENTRAL = 'https://script.google.com/macros/s/central-ficticio/exec';
const AHORA = new Date('2026-11-19T10:00:00Z');
const pedir = (req: any) => gua.pedir(req, AHORA);
const entrar = (email: string) => {
  const vale = conv.post({ accion: 'valeIntranet', token: login(email), destino: 'guardias' }).vale;
  return pedir({ accion: 'entrarConVale', vale }).token;
};
const tJefa = entrar(JEFA);
const ausencia = (email: string, fecha: string, grupo = '1ESO_B') =>
  pedir({ accion: 'registrarAusencia', token: tJefa, email, fecha, motivo: 'x', horas: [{ desde: '08:30', hasta: '09:30', grupo, aula: 'B02' }] });
const LUNES1 = '2026-11-23', LUNES2 = '2027-01-11';
r = ausencia(FALTA, LUNES1);
let dia = pedir({ accion: 'dia', token: tJefa, fecha: LUNES1 });
const g1 = dia.guardias.find((g: any) => g.ausenteEmail === FALTA);
ok('1er trimestre: cubre quien está en el cuadrante (no el de Séneca, que la pierde)', g1?.asignada === NORMAL, g1?.asignada);
r = ausencia(FALTA2, LUNES1, '2ESO_A');
dia = pedir({ accion: 'dia', token: tJefa, fecha: LUNES1 });
ok('el del aula PAC no cubre ausencias: el segundo grupo queda sin cubrir', r.ok && r.sinCubrir === 1, JSON.stringify(r));
const f1 = dia.cuadrante.find((f: any) => f.desde === '08:30');
ok('cuadrante del día: el del aula PAC aparece marcado y el que la pierde no aparece',
  f1?.docentes.some((d: any) => d.email === PAC && d.pac === true) && f1?.docentes.some((d: any) => d.email === NORMAL && !d.pac)
  && !f1?.docentes.some((d: any) => d.email === SENECA), JSON.stringify(f1));
ok('la guardia de recreo sigue saliendo del horario de Séneca', dia.cuadrante.some((f: any) => f.recreo && f.docentes.some((d: any) => d.email === NORMAL)));
const h1 = gua.ctx.horario_(LUNES1);
ok('Mi horario: la del aula PAC sale como tal', h1[PAC].some((t: any) => t[3] === 'GUARDIA_PAC') && !h1[SENECA].some((t: any) => t[3] === 'GUARDIA'));
const tPac = entrar(PAC);
const diaPac = pedir({ accion: 'dia', token: tPac, fecha: LUNES1 });
ok('el docente del aula PAC ve su franja', diaPac.ok && diaPac.cuadrante.length === 1 && diaPac.cuadrante[0].docentes.some((d: any) => d.email === PAC && d.pac));
r = ausencia(FALTA, LUNES2);
dia = pedir({ accion: 'dia', token: tJefa, fecha: LUNES2 });
ok('2º trimestre (desde el 8 de enero): cubre el que el 1º la perdía', dia.guardias.find((g: any) => g.ausenteEmail === FALTA)?.asignada === SENECA);
ok('entre trimestres (vacaciones) vale el último que empezó', gua.ctx.trimestre_(gua.ctx.central_(), '2026-12-28').desde === '2026-09-15'
  && gua.ctx.trimestre_(gua.ctx.central_(), '2026-09-01').desde === '2026-09-15');

console.log('== Sustituciones y quitar el cuadrante');
r = conv.post({ accion: 'gestionarSustitucion', token: tAdmin, operacion: 'iniciar', titular: NORMAL, email: D('sustituto'), nombre: 'Sus', apellidos: 'Tituto' });
ok('NORMAL de baja, le sustituye otro', r.ok, JSON.stringify(r));
gua.ctx.limpiarCache();
const LUNES3 = '2026-11-30';
ausencia(FALTA, LUNES3);
dia = pedir({ accion: 'dia', token: tJefa, fecha: LUNES3 });
ok('el sustituto hereda las guardias del cuadrante del titular', dia.guardias.find((g: any) => g.ausenteEmail === FALTA)?.asignada === D('sustituto'));
r = conv.post({ accion: 'guardarCuadranteGuardias', token: tAdmin, borrar: true });
ok('se puede quitar', r.ok && !conv.post({ accion: 'panelLeer', token: tAdmin }).cuadranteGuardias);
gua.ctx.limpiarCache();
const LUNES4 = '2026-12-14';
ausencia(FALTA, LUNES4);
dia = pedir({ accion: 'dia', token: tJefa, fecha: LUNES4 });
ok('sin cuadrante, Guardias vuelve a las guardias del horario de Séneca', dia.guardias.find((g: any) => g.ausenteEmail === FALTA)?.asignada === SENECA);

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo correcto');
if (fallos) process.exit(1);
