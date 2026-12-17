// Panel → Grupos (17/12/2026): grupos del centro editables; Salidas (edificio) y Guardias (conflictivos) los usan.
// Datos ficticios.
const { crearServidor } = await import('./convivencia/simulador.mts');
const { generarServidorAppsScript } = await import('../src/modulos/convivencia/services/appsScriptServidor.ts');
const { GRUPOS_POR_DEFECTO } = await import('../src/nucleo/grupos.ts');
// @ts-ignore simulador en JavaScript
const { crearEntorno } = await import('./salidas/simulador.mjs');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra ? ' → ' + extra : ''}`); };

const ADMIN = 'mgonruz857@g.educaand.es', DOC = 'docente.uno@g.educaand.es';
const prof = (id: string, email: string, rol = 'ROLE_DOCENTE') =>
  ({ id_profesor: id, email, nombre: 'N' + id, apellidos: 'A' + id, rol, estado: 'ACTIVO' });
const al = (id: string, grupo: string, estado = 'ACTIVO') => ({ id_alumno: id, nombre: 'Al' + id, apellidos: 'FICTICIO', grupo, estado });
const conv = crearServidor(generarServidorAppsScript(), {
  profesores: [prof('p1', ADMIN, 'ROLE_CONVIVENCIA_ADMIN'), prof('p2', DOC)],
  alumnos: [al('a1', '1ESO_A'), al('a2', '1ESO_A'), al('a3', '2BACH_D', 'BAJA'), al('a4', '3ESO_B')],
  sanciones: [], compensaciones: [], audit_logs: [],
});
conv.ctx.crearSecretoIntranet();
const secreto = conv.props.get('SECRETO_INTRANET')!;
const tAdmin = conv.post({ accion: 'login', email: ADMIN, clave: 'clave2026' }).token;
const loginDoc = conv.post({ accion: 'login', email: DOC, clave: 'clave2026' });
const tDoc = loginDoc.token;
const copia = () => GRUPOS_POR_DEFECTO.map((g: any) => ({ ...g, seneca: [...g.seneca] }));

console.log('== Sin guardar nunca');
let r = conv.post({ accion: 'panelLeer', token: tAdmin });
ok('el panel recibe grupos null (se usan los de siempre)', r.ok && r.grupos === null);
ok('y el alumnado de alta por grupo', r.alumnosPorGrupo['1ESO_A'] === 2 && r.alumnosPorGrupo['3ESO_B'] === 1 && !r.alumnosPorGrupo['2BACH_D']);
ok('la app del docente recibe grupos_centro null', 'grupos_centro' in (loginDoc.data || {}) && loginDoc.data.grupos_centro === null);

console.log('== Quién puede guardar y qué se rechaza');
r = conv.post({ accion: 'guardarGrupos', token: tDoc, grupos: copia() });
ok('un docente sin panel no puede', !r.ok);
r = conv.post({ accion: 'guardarGrupos', token: tAdmin, grupos: [...copia(), { ...copia()[0] }] });
ok('rechaza códigos repetidos', !r.ok && /repetido/i.test(r.error || ''), r.error);
r = conv.post({ accion: 'guardarGrupos', token: tAdmin, grupos: [...copia(), { codigo: '1eso e', etiqueta: 'X', etapa: 'ESO' }] });
ok('rechaza códigos raros', !r.ok);
r = conv.post({ accion: 'guardarGrupos', token: tAdmin, grupos: copia().map((g: any) => g.codigo === '1ESO_A' ? { ...g, activo: false } : g) });
ok('no deja retirar un grupo con alumnado de alta', !r.ok && /alumnos de alta/.test(r.error || ''), r.error);

console.log('== Guardar: grupo nuevo, grupo retirado, edificio y conflictivo cambiados');
const lista = copia().map((g: any) => {
  if (g.codigo === '2BACH_D') return { ...g, activo: false };       // solo tiene alumnado de baja: se puede retirar
  if (g.codigo === '1ESO_B') return { ...g, conflictivo: true, edificio: 'A' };
  if (g.codigo === '3ESO_A') return { ...g, conflictivo: false };
  return g;
});
lista.push({ codigo: '1ESO_E', etiqueta: '1º ESO E', etapa: 'ESO', descripcion: '', edificio: 'A', conflictivo: false, activo: true, seneca: ['1ºE ESO'] });
lista.push({ codigo: '1_DAM', etiqueta: '1º DAM', etapa: 'CICLOS', descripcion: '', edificio: 'B', conflictivo: true, activo: true, seneca: [] });
r = conv.post({ accion: 'guardarGrupos', token: tAdmin, grupos: lista });
ok('se guardan', r.ok && r.grupos.length === GRUPOS_POR_DEFECTO.length + 2, r.error);
r = conv.post({ accion: 'panelLeer', token: tAdmin });
ok('el panel los recibe', r.grupos.some((g: any) => g.codigo === '1ESO_E') && r.grupos.find((g: any) => g.codigo === '2BACH_D').activo === false);
r = conv.post({ accion: 'guardarGrupos', token: tAdmin, grupos: lista.filter((g: any) => g.codigo !== '1_DAM') });
ok('un grupo guardado no se puede borrar (solo retirar)', !r.ok && /retírelo/.test(r.error || ''), r.error);
r = conv.post({ accion: 'leer', token: tDoc });
ok('la app del docente recibe los grupos', Array.isArray(r.data.grupos_centro) && r.data.grupos_centro.some((g: any) => g.codigo === '1_DAM'));
r = conv.post({ accion: 'guardar', token: tAdmin, data: { ...conv.post({ accion: 'leer', token: tAdmin }).data, grupos_centro: [] } });
ok('«guardar» de la app no los cambia', conv.post({ accion: 'panelLeer', token: tAdmin }).grupos.length === lista.length);

console.log('== Guardias usa los conflictivos del Panel');
const gua = crearEntorno({}, {
  codigo: 'guardias',
  urlFetch: (_u: string, params: any) => ({ codigo: 200, texto: JSON.stringify(conv.post(JSON.parse(params.payload))) }),
});
gua.props.SECRETO_INTRANET = secreto;
gua.props.URL_SERVIDOR_CENTRAL = 'https://script.google.com/macros/s/central-ficticio/exec';
const gp = gua.ctx.central_().grupos;
ok('recibe los grupos del centro', !!gp && gp['1ESO_E'] && gp['1ESO_E'].edificio === 'A');
const es = (g: string) => gua.ctx.esConflictivo_(g, gp);
ok('1º ESO B pasa a conflictivo', es('1ESO_B') === true);
ok('3º ESO A deja de serlo', es('3ESO_A') === false);
ok('el ciclo nuevo 1º DAM es conflictivo', es('1_DAM') === true);
ok('4º ESO A sigue siéndolo', es('4ESO_A') === true);
ok('un desdoble nunca lo es', es('G:1ºA_D ESO') === false);
ok('sin grupos del Panel, la regla de siempre', gua.ctx.esConflictivo_('3ESO_A', null) === true && gua.ctx.esConflictivo_('1ESO_B', null) === false);

console.log('== Salidas usa el edificio del Panel');
const sal = crearEntorno({
  Historico_Salidas: [['exit_id', 'date', 'student_id', 'classroom_id', 'teacher_email', 'start_time', 'end_time',
    'time_block', 'is_preferred_slot', 'justification', 'is_override', 'override_justification', 'status', 'closed_by']],
}, { urlFetch: (_u: string, params: any) => ({ codigo: 200, texto: JSON.stringify(conv.post(JSON.parse(params.payload))) }) });
sal.props.SECRETO_INTRANET = secreto;
sal.props.URL_SERVIDOR_CENTRAL = 'https://script.google.com/macros/s/central-ficticio/exec';
ok('1º ESO B pasa al edificio A', sal.ctx.edificioDe_('1ESO_B') === 'A');
ok('1º ESO E (nuevo) en el A', sal.ctx.edificioDe_('1ESO_E') === 'A');
ok('1º ESO A sigue en el B', sal.ctx.edificioDe_('1ESO_A') === 'B');
ok('2º ESO A sigue en el A', sal.ctx.edificioDe_('2ESO_A') === 'A');

console.log('== El cambio de curso conserva los grupos');
r = conv.post({ accion: 'cambiarCurso', token: tAdmin, nuevo: '2027/2028', confirmacion: '2027/2028' });
ok('curso cambiado', r.ok, r.error);
ok('los grupos siguen', conv.post({ accion: 'panelLeer', token: tAdmin }).grupos.length === lista.length);

console.log('== Orden en las listas (un grupo nuevo, junto a los de su curso)');
{
  const { aplicarGruposCentro, LISTA_GRUPOS_OFICIALES } = await import('../src/nucleo/grupos.ts');
  const nuevos = [...copia(), { codigo: '1ESO_E', etiqueta: '1º ESO E', etapa: 'ESO', descripcion: '', edificio: 'B', conflictivo: false, activo: true, seneca: [] },
    { codigo: '2BACH_E', etiqueta: '2º BACH E', etapa: 'BACHILLERATO', descripcion: '', edificio: 'A', conflictivo: false, activo: true, seneca: [] }];
  aplicarGruposCentro(nuevos, false);
  const cod = LISTA_GRUPOS_OFICIALES.map((g: any) => g.codigo);
  ok('1º ESO E justo detrás de 1º ESO D', cod.indexOf('1ESO_E') === cod.indexOf('1ESO_D') + 1, cod.join(','));
  ok('2º BACH E justo detrás de 2º BACH D', cod.indexOf('2BACH_E') === cod.indexOf('2BACH_D') + 1);
  ok('2º ESO A sigue detrás del bloque de 1º', cod.indexOf('2ESO_A') === cod.indexOf('1ESO_E') + 1);
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo correcto');
process.exit(fallos ? 1 : 0);
