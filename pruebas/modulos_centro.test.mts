// Panel → Módulos (17/12/2026): encender y apagar Salidas y Guardias desde el panel. Datos ficticios.
const { crearServidorUnico } = await import('./unico/entorno.mts');
const { aplicarModulosCentro, moduloEncendido, MODULOS, MODULOS_POR_DEFECTO } = await import('../src/nucleo/modulos.ts');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra ? ' → ' + extra : ''}`); };

const ADMIN = 'mgonruz857@g.educaand.es', ANA = 'ana.prueba@g.educaand.es';
const prof = (id: string, email: string, rol = 'ROLE_DOCENTE') => ({ id_profesor: id, email, nombre: 'N' + id, apellidos: 'A' + id, rol, estado: 'ACTIVO' });
const { srv } = crearServidorUnico({
  profesores: [prof('p1', ADMIN, 'ROLE_CONVIVENCIA_ADMIN'), prof('p2', ANA)],
  alumnos: [], sanciones: [], compensaciones: [], audit_logs: [],
});
srv.props.set('ID_HOJA_GUARDIAS', 'hoja-guardias');
srv.props.set('ID_HOJA_SALIDAS', 'hoja-salidas');
srv.ctx.guardiasConfigurarHoja();
srv.ctx.salidasConfigurarHoja();
const post = (o: any) => srv.post(o);
const tAdmin = post({ accion: 'login', email: ADMIN, clave: 'clave2026' }).token;
const tAna = post({ accion: 'login', email: ANA, clave: 'clave2026' }).token;
const apagado = (modulo: string) => post({ modulo, accion: 'entrarUnico', token: tAna }).codigo === 'MODULO_APAGADO';

console.log('== Sin tocar nunca el panel (PRUEBAS: todos encendidos)');
let r = post({ accion: 'perfilIntranet', token: tAna });
ok('perfilIntranet dice qué módulos están encendidos', r.ok && r.modulos.salidas === true && r.modulos.guardias === true, JSON.stringify(r.modulos));
ok('se entra en salidas y guardias', !apagado('salidas') && !apagado('guardias'));

console.log('== Guardar');
r = post({ accion: 'guardarModulos', token: tAna, modulos: { salidas: false, guardias: true } });
ok('un docente sin panel no puede', !r.ok);
r = post({ accion: 'guardarModulos', token: tAdmin, modulos: { salidas: false } });
ok('hay que decir los dos', !r.ok);
r = post({ accion: 'guardarModulos', token: tAdmin, modulos: { salidas: false, guardias: true } });
ok('se apaga Salidas', r.ok && r.modulos.salidas === false && r.modulos.guardias === true, JSON.stringify(r));
ok('el servidor ya no atiende Salidas', apagado('salidas'));
ok('Guardias sigue', !apagado('guardias'));
ok('el panel lo ve', post({ accion: 'panelLeer', token: tAdmin }).modulos.salidas === false);
ok('la app del docente lo recibe con sus datos', post({ accion: 'leer', token: tAna }).data.modulos_centro.salidas === false);
ok('queda anotado quién lo hizo', JSON.stringify(post({ accion: 'leer', token: tAdmin }).data.audit_logs || []).includes('salidas apagado'));
r = post({ accion: 'guardarModulos', token: tAdmin, modulos: { salidas: true, guardias: true } });
ok('se vuelve a encender', r.ok && !apagado('salidas'));

console.log('== Portada (web)');
const salidas = MODULOS.find((m: any) => m.id === 'salidas')!;
aplicarModulosCentro({ salidas: false, guardias: true }, false);
ok('apagado: «Próximamente»', salidas.disponible === false && moduloEncendido('guardias') === true);
const { disponible } = salidas;
ok('también al desestructurar (como hace la portada)', disponible === false);
aplicarModulosCentro(null, false);
ok('sin dato del servidor, lo de siempre', salidas.disponible === MODULOS_POR_DEFECTO.salidas);

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo correcto');
process.exit(fallos ? 1 : 0);
