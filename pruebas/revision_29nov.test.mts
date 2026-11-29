// Arreglos de la revisión del 29/11/2026 (centro ficticio, solo datos inventados):
// código de primer acceso, partes tramitados, partes no válidos, contraseñas y módulos apagados en el servidor.
import { execSync } from 'node:child_process';
const { crearServidor } = await import('./convivencia/simulador.mts');
const { generarServidorAppsScript } = await import('../src/modulos/convivencia/services/appsScriptServidor.ts');
const { DATOS, CUENTAS } = await import('./usuarios/centro.mts');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra && !c ? ' → ' + extra : ''}`); };
const srv = crearServidor(generarServidorAppsScript(), JSON.parse(JSON.stringify(DATOS)), { codigosAutomaticos: false });
const post = (o: any) => srv.post(o);
const db = () => JSON.parse(srv.archivos['DB']);

console.log('== 1. Primer acceso con código');
const codigoAdmin = srv.ctx.crearCodigoPrimerAcceso(CUENTAS.admin);   // como restablecerClaveAdministrador
const tAdmin = post({ accion: 'login', email: CUENTAS.admin, clave: 'Infante2026', codigo: codigoAdmin }).token;
ok('el administrador entra con su código', !!tAdmin);
let r = post({ accion: 'login', email: CUENTAS.lucia, clave: 'Intruso123' });
ok('sin código nadie estrena una cuenta ajena', !r.ok && r.codigo === 'SIN_CODIGO', JSON.stringify(r));
ok('...y no queda contraseña puesta', !srv.props.get('CLAVE_' + CUENTAS.lucia));
const rc = post({ accion: 'restablecerClave', token: tAdmin, email: CUENTAS.lucia });
ok('Jefatura crea el código desde el panel (6 cifras)', rc.ok && /^\d{6}$/.test(rc.codigo), JSON.stringify(rc));
r = post({ accion: 'login', email: CUENTAS.lucia, clave: 'Intruso123', codigo: '000000' === rc.codigo ? '111111' : '000000' });
ok('con un código equivocado no entra y cuenta como intento fallido', !r.ok && r.codigo === 'CLAVE_INCORRECTA' && /quedan 4/.test(r.error), r.error);
r = post({ accion: 'login', email: CUENTAS.lucia, clave: 'Intruso123', codigo: '' });
ok('si no escribe el código se le pide', !r.ok && r.codigo === 'FALTA_CODIGO');
r = post({ accion: 'login', email: CUENTAS.lucia, clave: 'corta1', codigo: rc.codigo });
ok('contraseña nueva de menos de 8 caracteres: rechazada', !r.ok && r.codigo === 'CLAVE_DEBIL');
r = post({ accion: 'login', email: CUENTAS.lucia, clave: 'Lucia2026', codigo: ' ' + rc.codigo.slice(0, 3) + ' ' + rc.codigo.slice(3) });
ok('con su código (aunque lo escriba con espacios) fija su contraseña y entra', r.ok && r.primerAcceso === true, JSON.stringify(r).slice(0, 200));
ok('el código solo sirve una vez', !srv.props.get('CODIGO_' + CUENTAS.lucia));
ok('después entra con su contraseña, sin código', post({ accion: 'login', email: CUENTAS.lucia, clave: 'Lucia2026' }).ok);
srv.props.set('CODIGO_' + CUENTAS.javier, JSON.stringify({ codigo: '123456', fecha: '2026-01-01T00:00:00Z' }));
ok('un código de hace más de 30 días ya no vale', post({ accion: 'login', email: CUENTAS.javier, clave: 'Javier2026', codigo: '123456' }).codigo === 'SIN_CODIGO');
ok('un docente no puede crear códigos', !post({ accion: 'restablecerClave', token: post({ accion: 'login', email: CUENTAS.lucia, clave: 'Lucia2026' }).token, email: CUENTAS.javier }).ok);
const entrar = (email: string) => {
  const c = post({ accion: 'restablecerClave', token: tAdmin, email }).codigo;
  return post({ accion: 'login', email, clave: 'Prueba2026', codigo: c }).token;
};

console.log('== 2. Cambiar la contraseña cierra las otras sesiones');
const tCarmen1 = entrar(CUENTAS.carmen);
const tCarmen2 = post({ accion: 'login', email: CUENTAS.carmen, clave: 'Prueba2026' }).token;
const cc = post({ accion: 'cambiarClave', token: tCarmen2, actual: 'Prueba2026', nueva: 'Nueva2026x' });
ok('la cambia y este equipo recibe una sesión nueva', cc.ok && !!cc.token);
ok('la sesión del otro equipo deja de valer', !post({ accion: 'leer', token: tCarmen1 }).ok);
ok('la sesión nueva sirve', post({ accion: 'leer', token: cc.token }).ok);
const tCarmen = cc.token;

console.log('== 3. Partes: datos revisados y tramitados solo por Jefatura');
const parte = { id_sancion: 'rv-1', id_alumno: 'al-0-1', fecha: '2026-11-20', timestamp: '2026-11-20T09:00:00Z', id_profesor: 'p3',
  nombre_profesor: 'x', puntos_restados: 2, codigo_infraccion: 'LEV-PERTURBACION', descripcion_hechos: 'Hechos ficticios',
  estado_tramitacion: 'RESUELTO', observaciones_tramitacion: 'puesto por el docente' };
const guardarDoc = (token: string, cambiar: (d: any) => void, ids: string[]) => {
  const d = post({ accion: 'leer', token }).data; cambiar(d); return post({ accion: 'guardar', token, data: { ...d, cambios: { sanciones: ids } } });
};
guardarDoc(tCarmen, (d) => d.sanciones.push({ ...parte }), ['rv-1']);
let p1 = db().sanciones.find((x: any) => x.id_sancion === 'rv-1');
ok('un parte nuevo siempre llega pendiente de Jefatura (sin tramitación inventada)', p1?.estado_tramitacion === 'PENDIENTE_NOTIFICACION' && !p1.observaciones_tramitacion);
for (const [t, cambio, m] of [['puntos negativos', { puntos_restados: -50 }, /puntos/], ['alumno inexistente', { id_alumno: 'no-existe' }, /alumno/],
  ['texto de 2 millones de letras', { descripcion_hechos: 'x'.repeat(2_000_000) }, /largo/]] as const) {
  const id = 'rv-mal-' + t.length;
  const g = guardarDoc(tCarmen, (d) => d.sanciones.push({ ...parte, id_sancion: id, ...cambio }), [id]);
  ok(`no se guarda un parte con ${t} (y se avisa)`, !db().sanciones.some((x: any) => x.id_sancion === id) && g.avisos.some((a: string) => m.test(a)), JSON.stringify(g.avisos));
}
guardarDoc(tCarmen, (d) => { const x = d.sanciones.find((s: any) => s.id_sancion === 'rv-1'); x.descripcion_hechos = 'Corregido por la autora'; x.estado_tramitacion = 'RESUELTO'; }, ['rv-1']);
p1 = db().sanciones.find((x: any) => x.id_sancion === 'rv-1');
ok('sin tramitar, la autora lo corrige, pero no puede marcarlo como tramitado', p1.descripcion_hechos === 'Corregido por la autora' && p1.estado_tramitacion === 'PENDIENTE_NOTIFICACION');
const viejo = JSON.parse(JSON.stringify(p1));
guardarDoc(tAdmin, (d) => { const x = d.sanciones.find((s: any) => s.id_sancion === 'rv-1'); x.estado_tramitacion = 'NOTIFICADO_TELEFONO'; x.observaciones_tramitacion = 'Familia avisada'; }, ['rv-1']);
let g = guardarDoc(tCarmen, (d) => { d.sanciones = d.sanciones.filter((s: any) => s.id_sancion !== 'rv-1').concat([{ ...viejo, puntos_restados: 0 }]); }, ['rv-1']);
p1 = db().sanciones.find((x: any) => x.id_sancion === 'rv-1');
ok('tramitado: la autora, con su copia antigua, no lo cambia ni borra lo de Jefatura', p1.puntos_restados === 2 && p1.estado_tramitacion === 'NOTIFICADO_TELEFONO' && p1.observaciones_tramitacion === 'Familia avisada');
ok('...y se le avisa', g.avisos.some((a: string) => /Jefatura/.test(a)), JSON.stringify(g.avisos));
g = guardarDoc(tCarmen, (d) => { d.deleted_sanciones = ['rv-1']; }, []);
ok('tramitado: la autora no lo puede borrar', db().sanciones.some((x: any) => x.id_sancion === 'rv-1') && g.avisos.length > 0);
guardarDoc(tCarmen, (d) => d.sanciones.push({ ...parte, id_sancion: 'rv-2' }), ['rv-2']);
guardarDoc(tCarmen, (d) => { d.deleted_sanciones = ['rv-2']; }, []);
ok('sin tramitar sí lo puede borrar', !db().sanciones.some((x: any) => x.id_sancion === 'rv-2'));
ok('...y queda anotado quién lo borró', db().audit_logs.some((l: any) => l.entidad === 'Parte/rv-2' && l.usuario_email === CUENTAS.carmen));
guardarDoc(tAdmin, (d) => { d.deleted_sanciones = ['rv-1']; }, []);
ok('Jefatura sí puede borrar un parte tramitado', !db().sanciones.some((x: any) => x.id_sancion === 'rv-1'));

console.log('== 4. Salidas y Guardias apagados también en el servidor del centro');
const gen = (entorno: string) => execSync(`npx tsx -e "import('./src/modulos/convivencia/services/appsScriptServidor.ts').then(m=>process.stdout.write(m.generarServidorAppsScript().match(/var MODULOS_ACTIVOS = [^;]*;/)[0]))"`,
  { env: { ...process.env, VITE_ENTORNO: entorno }, encoding: 'utf8' });
ok('PRUEBAS: los dos encendidos', gen('PRUEBAS') === 'var MODULOS_ACTIVOS = { salidas: true, guardias: true };', gen('PRUEBAS'));
ok('centro: los dos apagados (como en la portada)', gen('PRODUCCION') === 'var MODULOS_ACTIVOS = { salidas: false, guardias: false };', gen('PRODUCCION'));

console.log('== 5. «Mi perfil» desde la franja de la intranet');
const tLucia = post({ accion: 'login', email: CUENTAS.lucia, clave: 'Lucia2026' }).token;
const ficha = (e: string) => db().profesores.find((x: any) => x.email.toLowerCase() === e.toLowerCase());
const antesCarmen = JSON.stringify(ficha(CUENTAS.carmen));
let mp = post({ accion: 'guardarMiPerfil', token: tLucia, perfil: { nombre: 'Lucía', apellidos: 'Tutora Cambiada', departamento: 'Música', tutor_de_grupo: '1ESO_A' } });
ok('el docente cambia sus datos', mp.ok && ficha(CUENTAS.lucia).apellidos === 'Tutora Cambiada' && ficha(CUENTAS.lucia).departamento === 'Música', JSON.stringify(mp));
ok('...y recibe su ficha (sin datos de otros)', mp.usuario?.email?.toLowerCase() === CUENTAS.lucia.toLowerCase() && !mp.profesores);
mp = post({ accion: 'guardarMiPerfil', token: tLucia, perfil: { nombre: 'Lucía', apellidos: 'Tutora Cambiada', departamento: 'Música', tutor_de_grupo: '2ESO_A' } });
ok('no puede quedarse una tutoría que ya tiene otro docente', !mp.ok && /tutor/i.test(mp.mensaje) && ficha(CUENTAS.lucia).tutor_de_grupo === '1ESO_A', JSON.stringify(mp));
mp = post({ accion: 'guardarMiPerfil', token: tLucia, perfil: { nombre: 'Lucía', apellidos: 'Tutora Cambiada', departamento: 'Música', tutor_de_grupo: '4ESO_B' } });
ok('sí una tutoría libre (queda anotado que la asignó ella)', mp.ok && ficha(CUENTAS.lucia).tutor_de_grupo === '4ESO_B' && ficha(CUENTAS.lucia).tutoria_asignada_por === 'DOCENTE');
ok('...y en el registro de actividad', db().audit_logs.some((l: any) => l.entidad === 'Docente/Tutoria' && l.usuario_email.toLowerCase() === CUENTAS.lucia.toLowerCase()));
mp = post({ accion: 'guardarMiPerfil', token: tLucia, perfil: { nombre: '', apellidos: 'x' } });
ok('nombre vacío: rechazado', !mp.ok);
mp = post({ accion: 'guardarMiPerfil', token: tLucia, perfil: { nombre: 'Lucía', apellidos: 'x', email: CUENTAS.carmen, rol: 'ROLE_ADMIN' } as any });
ok('no puede cambiar su rol ni tocar a otro docente', ficha(CUENTAS.lucia).rol === 'ROLE_DOCENTE' && JSON.stringify(ficha(CUENTAS.carmen)) === antesCarmen);
ok('sin sesión no se guarda nada', !post({ accion: 'guardarMiPerfil', token: 'falso', perfil: { nombre: 'a', apellidos: 'b' } }).ok);

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo correcto');
process.exit(fallos ? 1 : 0);
