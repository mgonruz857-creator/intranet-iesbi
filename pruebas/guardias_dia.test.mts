// Guardias 1.11.0: no repetir guardia en el mismo día, sin dejar de ser justo por franja (09/12/2026). Datos ficticios.
const { crearServidor } = await import('./convivencia/simulador.mts');
const { generarServidorAppsScript } = await import('../src/modulos/convivencia/services/appsScriptServidor.ts');
// @ts-ignore simulador en JavaScript
const { crearEntorno } = await import('./salidas/simulador.mjs');

let fallos = 0;
const ok = (t: string, c: boolean, extra = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLO'} ${t}${extra ? ' → ' + extra : ''}`); };
const D = (n: string) => n + '.prueba@g.educaand.es';
const ADMIN = 'mgonruz857@g.educaand.es', JEFA = D('jefa');
// ANA tiene guardia a 1ª y 3ª los lunes; BEA solo a 3ª. Faltan F1 (1ª) y F3 (3ª).
const ANA = D('ana'), BEA = D('bea'), F1 = D('falta1'), F3 = D('falta3');
// Simulación: cinco de guardia de 1ª a 6ª los martes y ausencias al azar
const G = ['g1', 'g2', 'g3', 'g4', 'g5'].map(D), FALTAN = ['m1', 'm2', 'm3', 'm4'].map(D);
const prof = (id: string, email: string, rol = 'ROLE_DOCENTE') => ({ id_profesor: id, email, nombre: 'N' + id, apellidos: 'A' + id, rol, estado: 'ACTIVO' });
const todos = [ADMIN, JEFA, ANA, BEA, F1, F3, ...G, ...FALTAN];
const conv = crearServidor(generarServidorAppsScript(), {
  profesores: todos.map((e, i) => prof('p' + i, e, e === ADMIN ? 'ROLE_CONVIVENCIA_ADMIN' : 'ROLE_DOCENTE')),
  alumnos: [], sanciones: [], compensaciones: [], audit_logs: [],
});
conv.ctx.crearSecretoIntranet();
const secreto = conv.props.get('SECRETO_INTRANET')!;
const login = (email: string) => conv.post({ accion: 'login', email, clave: 'clave2026' }).token;
const tAdmin = login(ADMIN);
conv.post({ accion: 'guardarPermisos', token: tAdmin, email: JEFA, permisos: { guardias: 'JEFATURA' } });
const H = [['08:30', '09:30'], ['09:30', '10:30'], ['10:30', '11:30'], ['12:00', '13:00'], ['13:00', '14:00'], ['14:00', '15:00']];
const filas: any[] = [
  [F1, 1, '08:30', '09:30', '1ESO_B', 'B1'], [F3, 1, '10:30', '11:30', '1ESO_C', 'B2'],
  [ANA, 1, '08:30', '09:30', 'GUARDIA', ''], [ANA, 1, '10:30', '11:30', 'GUARDIA', ''], [BEA, 1, '10:30', '11:30', 'GUARDIA', ''],
];
G.forEach((g) => H.forEach(([d, h]) => filas.push([g, 2, d, h, 'GUARDIA', ''])));
FALTAN.forEach((m, i) => H.forEach(([d, h], k) => filas.push([m, 2, d, h, ['1ESO_A', '2ESO_B', '1BACH_A', '2ESO_A'][(i + k) % 4], 'A' + i])));
let r = conv.post({ accion: 'guardarHorarios', token: tAdmin, filas });
ok('horario ficticio guardado', r.ok, JSON.stringify(r).slice(0, 120));

const gua = crearEntorno({}, { codigo: 'guardias', urlFetch: (_u: string, p: any) => ({ codigo: 200, texto: JSON.stringify(conv.post(JSON.parse(p.payload))) }) });
gua.props.SECRETO_INTRANET = secreto;
gua.props.URL_SERVIDOR_CENTRAL = 'https://script.google.com/macros/s/central-ficticio/exec';
const pedir = (req: any) => gua.pedir(req, new Date('2026-09-14T07:00:00Z'));
const vale = conv.post({ accion: 'valeIntranet', token: login(JEFA), destino: 'guardias' }).vale;
const tJefa = pedir({ accion: 'entrarConVale', vale }).token;
const falta = (email: string, fecha: string, horas: { desde: string; hasta: string; grupo: string }[]) =>
  pedir({ accion: 'registrarAusencia', token: tJefa, email, fecha, motivo: 'x', horas: horas.map((h) => ({ ...h, aula: 'A' })) });
const quien = (fecha: string, email: string, desde: string) =>
  pedir({ accion: 'dia', token: tJefa, fecha }).guardias.find((g: any) => g.ausenteEmail === email && g.desde === desde)?.asignada;
const H1 = { desde: '08:30', hasta: '09:30', grupo: '1ESO_B' }, H3 = { desde: '10:30', hasta: '11:30', grupo: '1ESO_C' };

console.log('== Mismo día: no repite si hay otro libre');
falta(F1, '2026-09-21', [H1]); falta(F3, '2026-09-21', [H3]);
ok('a 1ª cubre Ana (la única)', quien('2026-09-21', F1, '08:30') === ANA);
ok('a 3ª cubre Bea aunque Ana va antes por orden y van igualadas en la franja', quien('2026-09-21', F3, '10:30') === BEA);

console.log('== Pero la franja sigue siendo justa (margen de 2)');
// Tres lunes en que Ana falta todo el día: Bea cubre 3ª sola → Bea lleva 1 + 3 = 4 a 3ª y Ana 0
for (const f of ['2026-09-28', '2026-10-05', '2026-10-12']) { falta(ANA, f, [H1]); falta(F3, f, [H3]); }
const lunes = '2026-10-19';
falta(F1, lunes, [H1]); falta(F3, lunes, [H3]);
ok('Bea lleva 4 a 3ª y Ana 0: Ana repite en el día porque la diferencia pasa de 2', quien(lunes, F3, '10:30') === ANA);
const lunes2 = '2026-10-26';
falta(F1, lunes2, [H1]); falta(F3, lunes2, [H3]);
ok('con Bea 4 y Ana 1 (diferencia 3) Ana vuelve a repetir', quien(lunes2, F3, '10:30') === ANA);
const lunes3 = '2026-11-02';
falta(F1, lunes3, [H1]); falta(F3, lunes3, [H3]);
ok('con Bea 4 y Ana 2 (diferencia 2) ya no repite: va Bea', quien(lunes3, F3, '10:30') === BEA);

console.log('== Simulación de un curso: 5 de guardia los martes, 1-4 ausencias al azar');
let semilla = 7;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
let repeticiones = 0, evitables = 0;
const dias: string[] = [];
for (let d = new Date('2026-09-15T12:00:00Z'); d < new Date('2027-06-20T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7)) dias.push(d.toISOString().slice(0, 10));
for (const f of dias) {
  const n = 1 + Math.floor(azar() * 4);
  for (let i = 0; i < n; i++) {
    const m = FALTAN[i];
    const horas = H.filter(() => azar() < 0.6).map(([d, h], k) => ({ desde: d, hasta: h, grupo: ['1ESO_A', '2ESO_B', '1BACH_A', '2ESO_A'][(FALTAN.indexOf(m) + H.findIndex((x) => x[0] === d)) % 4] }));
    if (horas.length) falta(m, f, horas);
  }
  const gs = pedir({ accion: 'dia', token: tJefa, fecha: f }).guardias;
  const porDocente: Record<string, number> = {};
  gs.forEach((g: any) => { if (g.asignada) porDocente[g.asignada] = (porDocente[g.asignada] || 0) + 1; });
  const asignadas = gs.filter((g: any) => g.asignada).length;
  Object.values(porDocente).forEach((c) => { if (c > 1) repeticiones += c - 1; });
  // Repeticiones evitables: más docentes con 2+ que guardias «de sobra» (con 5 de guardia, hasta 5 guardias sin repetir)
  if (asignadas <= G.length && Object.values(porDocente).some((c) => c > 1)) evitables++;
}
// Justicia por franja: para cada día de la semana y hora, diferencia entre el que más y el que menos lleva
const cuenta: Record<string, Record<string, number>> = {};
for (const f of dias) {
  pedir({ accion: 'dia', token: tJefa, fecha: f }).guardias.forEach((g: any) => {
    if (!g.asignada) return;
    (cuenta[g.desde] = cuenta[g.desde] || Object.fromEntries(G.map((e) => [e, 0])))[g.asignada]++;
  });
}
const difs = Object.entries(cuenta).map(([h, c]) => [h, Math.max(...Object.values(c)) - Math.min(...Object.values(c))] as [string, number]);
ok('en cada franja, el que más y el que menos se llevan como mucho 3 guardias en todo el curso', difs.every(([, d]) => d <= 3), JSON.stringify(difs));
console.log(`     (${dias.length} martes; repeticiones en el día: ${repeticiones}; días con alguna repetición evitable en número: ${evitables})`);

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo correcto');
if (fallos) process.exit(1);
