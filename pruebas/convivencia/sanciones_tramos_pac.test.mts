// Cambios del 05/12/2026 en Convivencia: tramos en los expedientes (fechas discontinuas y sanciones mixtas),
// 10 puntos al abrir el expediente (solo los nuevos), puntos de los ciclos de FP y asistencia al aula PAC.
const mk=()=>{const st=new Map<string,string>();return {getItem:(k:string)=>st.get(k)??null,setItem:(k:string,v:string)=>{st.set(k,String(v))},removeItem:(k:string)=>{st.delete(k)},clear:()=>st.clear(),key:()=>null,length:0}};
const g:any=globalThis; g.localStorage=mk(); g.sessionStorage=mk(); g.window=globalThis; g.CustomEvent=class{constructor(public type:string){}}; g.dispatchEvent=()=>true;
const { crearServidor } = await import('./simulador.mts');
const { generarServidorAppsScript } = await import('../../src/modulos/convivencia/services/appsScriptServidor.ts');
const ADMIN='mgonruz857@g.educaand.es', DOC='docente.prueba@g.educaand.es';
const srv = crearServidor(generarServidorAppsScript(), { profesores:[
  {id_profesor:'prof-01',email:ADMIN,nombre:'M',apellidos:'G',rol:'ROLE_CONVIVENCIA_ADMIN',estado:'ACTIVO'},
  {id_profesor:'prof-t3',email:DOC,nombre:'Dani',apellidos:'Docente',rol:'ROLE_DOCENTE',estado:'ACTIVO'}],
  alumnos:[{id_alumno:'a1',nombre:'Lucía',apellidos:'PRUEBA',grupo:'1ESO_A',puntos_actuales:10,estado:'ACTIVO'},
           {id_alumno:'b1',nombre:'Hugo',apellidos:'FICTICIO',grupo:'1ESO_B',puntos_actuales:10,estado:'ACTIVO'},
           {id_alumno:'c1',nombre:'Leo',apellidos:'INVENTADO',grupo:'1_FRIO',puntos_actuales:10,estado:'ACTIVO'}],
  sanciones:[], compensaciones:[], audit_logs:[] });
g.fetch = async (_u:string,o:any)=>({ok:true,status:200,text:async()=>JSON.stringify(srv.post(JSON.parse(o.body)))});
const { AuthService: A } = await import('../../src/modulos/convivencia/services/authService.ts') as any;
const { StorageService: S } = await import('../../src/modulos/convivencia/services/storageService.ts') as any;
const { GoogleDriveSyncService: G } = await import('../../src/modulos/convivencia/services/googleDriveSyncService.ts') as any;
const { confirmarAsistenciaPAC } = await import('../../src/modulos/convivencia/services/aulaPacSancion.ts') as any;
const { textoSancion } = await import('../../src/modulos/convivencia/utils/textoSancion.ts') as any;
const { calcularPuntosInfraccion } = await import('../../src/modulos/convivencia/data/rofCatalog.ts') as any;
const { calcularCarnet } = await import('../../src/modulos/convivencia/services/carnetPuntos.ts') as any;
let fallos=0; const ok=(t:string,c:boolean,x='')=>{ if(!c) fallos++; console.log(`${c?'OK   ':'FALLO'} ${t}${x?' → '+x:''}`); };
const entrar=async(email:string,clave:string)=>{ A.logout(); S.clearMemoryCacheForFreshLogin(); g.sessionStorage.clear(); g.localStorage.clear(); const r=await A.login(email,clave,true); await G.pullFromGoogleDrive({forceRefresh:true}); return r.user; };
const iso=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const hoy=iso(new Date()); const manana=iso(new Date(Date.now()+86400000)); const ayer=iso(new Date(Date.now()-86400000));
const parte=(al:string,pts:number,fecha=hoy,hora='09:00')=>S.imponerSancion({id_alumno:al,puntos_restados:pts,codigo_infraccion:'GRA-AGRESION',tipo_conducta:'GRAVE',fecha,hora_incidente:hora,nombre_profesor:'M',id_profesor:'prof-01',descripcion_hechos:'x',timestamp:new Date().toISOString(),derivado_pac:false,estado_pac:'NO_APLICA'},ADMIN);
const puntos=(id:string)=>S.getAlumnos().find((a:any)=>a.id_alumno===id).puntos_actuales;

console.log('== Puntos de los ciclos de FP (la FP Básica y la ESO no cambian)');
ok('ciclo: leve 4', calcularPuntosInfraccion('LEV-PERTURBACION','1_FRIO')===4 && calcularPuntosInfraccion('LEV-COLABORACION','2_CALOR')===4);
ok('ciclo: grave 10 (también las de 5)', calcularPuntosInfraccion('GRA-ACTIVIDADES','1_CALOR')===10 && calcularPuntosInfraccion('GRA-SALUD','2_FRIO',5)===10);
ok('ciclo: móvil entregado 0', calcularPuntosInfraccion('GRA-MOVIL-USO','1_FRIO')===0);
ok('FP Básica sigue igual (leve +4)', calcularPuntosInfraccion('LEV-PERTURBACION','1_INF')===6);
ok('ESO sigue igual', calcularPuntosInfraccion('LEV-PERTURBACION','1ESO_A')===2 && calcularPuntosInfraccion('GRA-ACTIVIDADES','1ESO_A')===5);

console.log('== Expediente: vuelve a 10 puntos al abrirlo');
await entrar(ADMIN,'admin2026');
parte('a1',10,ayer,'09:00');
ok('a 0 puntos y pendiente de expediente', puntos('a1')===0 && S.getAlumnosPendientesDeExpediente().some((a:any)=>a.id_alumno==='a1'));
const e1 = S.crearExpediente({id_alumno:'a1',conducta_art37:1,fecha_desde:hoy,fecha_hasta:manana,dias_acude:'',modalidad:'AULA_CONVIVENCIA',
  tramos:[{desde:hoy,hasta:hoy,modalidad:'AULA_CONVIVENCIA'},{desde:manana,hasta:manana,modalidad:'EXPULSION'}],tareas_pac:'Ficha de reflexión',fecha_documento:hoy},ADMIN);
ok('al abrir el expediente recupera los 10 puntos', puntos('a1')===10 && !S.getAlumnosPendientesDeExpediente().some((a:any)=>a.id_alumno==='a1'));
ok('el historial lo muestra como movimiento', S.getMovimientosPorAlumno('a1').some((m:any)=>m.tipo==='EXPEDIENTE_SANCION' && m.saldo_resultante===10));
const al = S.getAlumnos().find((a:any)=>a.id_alumno==='a1');
const viejo = { id_expediente:'exp-viejo', id_alumno:'a1', fecha_creacion:new Date().toISOString(), creado_por:ADMIN, timestamp:'', conducta_art37:1, fecha_desde:hoy, fecha_hasta:hoy, dias_acude:'', modalidad:'EXPULSION', fecha_documento:hoy, tramites:{}, completado:false };
ok('un expediente anterior (sin la marca) no cambia los puntos', calcularCarnet('a1',[{id_sancion:'s',id_alumno:'a1',fecha:ayer,hora_incidente:'09:00',puntos_restados:10}],[],hoy,'1ESO_A',[viejo]).saldo===0);
parte('a1',3,hoy,'23:59');
ok('un parte posterior resta desde 10', puntos('a1')===7);
parte('b1',10,ayer);
const eb = S.crearExpediente({id_alumno:'b1',conducta_art37:1,fecha_desde:hoy,fecha_hasta:hoy,dias_acude:'',modalidad:'EXPULSION',fecha_documento:hoy},ADMIN);
ok('b1 a 10 al abrir', puntos('b1')===10);
S.eliminarExpediente(eb.id_expediente,ADMIN);
ok('si se borra el expediente, vuelve a 0', puntos('b1')===0);

console.log('== Tramos en el parte de sanción');
const t = textoSancion(S.getExpedientes().find((e:any)=>e.id_expediente===e1.id_expediente), al);
ok('el texto recoge los dos tramos y sus modalidades', /permanecerá en el aula de Convivencia/.test(t) && /será expulsado\/a a casa/.test(t) && / y el /.test(t), t);
ok('un solo tramo: texto de siempre', textoSancion({...viejo, fecha_hasta:manana}, al).startsWith('El/La alumno/a Lucía PRUEBA desde el '));
let p = await G.pushToGoogleDrive(); ok('se guarda en el servidor con sus tramos', p.success && JSON.parse(srv.archivos['DB']).expedientes_sancion.some((e:any)=>e.tramos?.length===2));

console.log('== Aula PAC: el profesorado de guardia confirma por horas');
await entrar(DOC,'dani2026');
const visto = S.getExpedientes().find((e:any)=>e.id_expediente===e1.id_expediente);
ok('el docente ve el expediente de hoy en el aula con tareas y fechas', !!visto && visto.tareas_pac==='Ficha de reflexión' && visto.tramos?.length===2);
ok('...pero no la conducta ni los trámites', !visto.conducta_art37 && !Object.keys(visto.tramites||{}).length);
ok('el docente calcula bien los puntos (10 - 3 = 7)', S.calcularSaldoAlumno('a1').saldoActual===7);
let r = await confirmarAsistenciaPAC(e1.id_expediente,'2',true);
ok('confirma "está" en 2ª hora', r.ok && S.getAsistenciaAulaPAC()[e1.id_expediente][`${hoy}|2`]?.presente===true);
r = await confirmarAsistenciaPAC(e1.id_expediente,'3',false);
ok('confirma "no está" en 3ª hora (queda su nombre)', r.ok && S.getAsistenciaAulaPAC()[e1.id_expediente][`${hoy}|3`]?.nombre==='Dani Docente');
r = await confirmarAsistenciaPAC(e1.id_expediente,'2',true,manana);
ok('no puede confirmar otro día', !r.ok);
r = await confirmarAsistenciaPAC(e1.id_expediente,'9',true);
ok('hora no válida', !r.ok);

console.log('== Jefatura ve la asistencia y al guardar no la pisa');
await entrar(ADMIN,'admin2026');
ok('Jefatura recibe la asistencia', S.getAsistenciaAulaPAC()[e1.id_expediente]?.[`${hoy}|2`]?.presente===true);
S.actualizarExpediente(e1.id_expediente,{tareas_pac:'Otra tarea'},ADMIN);
p = await G.pushToGoogleDrive();
const db = JSON.parse(srv.archivos['DB']);
ok('guardar el expediente no borra la asistencia', p.success && db.asistencia_aula_pac[e1.id_expediente][`${hoy}|3`]?.presente===false);
r = await confirmarAsistenciaPAC(e1.id_expediente,'3',null);
ok('Jefatura puede deshacer lo marcado por otro', r.ok && !S.getAsistenciaAulaPAC()[e1.id_expediente][`${hoy}|3`]);
const enCasa = { ...viejo, id_expediente:'x' };
void enCasa;
console.log(fallos?`\n${fallos} FALLOS`:'\nTodo correcto');
if (fallos) process.exit(1);
