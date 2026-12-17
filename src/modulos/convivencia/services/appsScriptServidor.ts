/**
 * Programa del servidor (Google Apps Script) de SIGC-BI, versión 2.
 *
 * Se genera con los datos del entorno (src/config/entorno.ts) y se pega en
 * script.google.com. Novedades frente a la versión 1:
 *  - Toda petición de datos exige una sesión iniciada (token).
 *  - Las contraseñas se comprueban aquí, se guardan con sal y nunca se devuelven.
 *  - Bloqueo de 15 minutos tras 5 intentos fallidos.
 *  - El profesorado sin privilegios solo recibe lo imprescindible y solo puede
 *    crear/modificar sus propios partes y el estado del Aula PAC.
 *  - Ya no se puede guardar mediante GET.
 *  - Las contraseñas antiguas (SHA-256 sin sal de la versión 1) se aceptan una vez
 *    y se convierten automáticamente al nuevo formato.
 *
 * Importante: el código del servidor no usa comillas invertidas ni "${" para poder
 * vivir dentro de esta plantilla.
 */

import { CARPETA_DRIVE_ID, ARCHIVO_DB_DRIVE, ES_ENTORNO_PRUEBAS, URL_APP } from '../config/entorno';
import { SALIDAS_EN_EL_CENTRO, GUARDIAS_EN_EL_CENTRO } from '../../../config/modulosCentro';

export const ADMIN_INICIAL = 'mgonruz857@g.educaand.es';

const PLANTILLA = String.raw`/**
 * =========================================================================
 * SIGC-BI · Servidor de datos v2 (Google Apps Script)
 * Entorno: __ENTORNO__
 * Carpeta de Drive: __CARPETA_ID__
 * Archivo de datos: __ARCHIVO_DB__
 * =========================================================================
 * Publicación: Implementar > Nueva implementación > Aplicación web
 *   - Ejecutar como: Yo
 *   - Quién tiene acceso: Cualquier persona
 *     (la seguridad la pone este programa: sin sesión iniciada no devuelve datos)
 */

var CARPETA_ID = '__CARPETA_ID__';
var ARCHIVO_DB = '__ARCHIVO_DB__';
var ADMIN_INICIAL = '__ADMIN_INICIAL__';

var DURACION_SESION_SEG = 21600;   // 6 horas (máximo de CacheService), se renueva con el uso
var MAX_INTENTOS = 5;
var BLOQUEO_SEG = 900;             // 15 minutos
var ITERACIONES_HASH_V1 = 400;   // solo para comprobar claves guardadas con la primera versión del servidor
var TROZO_CACHE = 45000;           // caracteres por trozo (límite de 100 KB por valor, con tildes)
// En PRUEBAS se puede crear la base de datos si no existe; en PRODUCCIÓN nunca (si no se encuentra
// el archivo es que algo va mal, y crear uno vacío haría creer que se han perdido los datos)
var PERMITIR_BD_NUEVA = __PERMITIR_BD_NUEVA__;
// Archivos leídos en esta ejecución (para la migración: duplicados con el mismo nombre)
var ARCHIVOS_LEIDOS = [];

// ------------------------------------------------------------------ Emergencia (solo desde el editor)

/**
 * Si el administrador olvida su contraseña: abrir este proyecto en script.google.com,
 * elegir esta función en el desplegable de arriba y pulsar "Ejecutar".
 * En su próximo acceso a la app escribirá dos veces una contraseña nueva.
 * Solo puede ejecutarla quien tenga acceso a este proyecto de Apps Script.
 */
function restablecerClaveAdministrador() {
  asegurarMigracion();
  var email = norm(ADMIN_INICIAL);
  propiedades().deleteProperty('CLAVE_' + email);
  invalidarSesiones(email);
  CacheService.getScriptCache().remove('FALLOS_' + email);
  var db = leerDb();
  if (claveAntigua(db, email)) {
    borrarClaveAntigua(db, email);
    escribirDb(db);
  }
  var codigo = crearCodigoPrimerAcceso(email);
  Logger.log('Contraseña de ' + email + ' restablecida. En el próximo acceso a la app escriba este código de primer acceso: ' +
    codigo + ' (vale ' + DIAS_CODIGO + ' días) y una contraseña nueva.');
}

// ------------------------------------------------------------------ Paso desde la app de convivencia antigua

var ARCHIVO_MIGRACION = 'MIGRACION_DESDE_CONVIVENCIA.json';

/** Cuántos elementos tiene cada apartado del archivo de datos (sin mostrar ningún dato). */
function recuentoApartados(db) {
  var r = {};
  for (var k in db) {
    if (Object.prototype.toString.call(db[k]) === '[object Array]') r[k] = db[k].length;
    else if (db[k] && typeof db[k] === 'object') r[k] = Object.keys(db[k]).length;
  }
  return r;
}

function resumenSha256(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(function (b) { var h = (b & 255).toString(16); return h.length === 1 ? '0' + h : h; }).join('');
}

/**
 * EDITOR, una sola vez, el día del cambio (después de ejecutar intranetExportar en la app antigua).
 * 1) Comprueba que la copia del archivo de datos es idéntica al original y compara los recuentos.
 * 2) Pasa las contraseñas del profesorado (y la clave con la que están cifradas), para que todos
 *    entren con la de siempre.
 * 3) Manda a la papelera el archivo de paso, que lleva esas contraseñas cifradas.
 * No escribe nada en el archivo de datos.
 */
function importarDesdeConvivencia() {
  var props = propiedades();
  var paso = archivoEnCarpeta(ARCHIVO_MIGRACION);
  if (!paso) {
    Logger.log('No está el archivo ' + ARCHIVO_MIGRACION + ' en la carpeta. Primero hay que ejecutar intranetExportar en la app antigua.');
    return;
  }
  var m = JSON.parse(paso.getBlob().getDataAsString());

  // 1) El archivo de datos
  var archivos = DriveApp.getFolderById(CARPETA_ID).getFilesByName(ARCHIVO_DB);
  var lista = [];
  while (archivos.hasNext()) lista.push(archivos.next());
  if (lista.length !== 1) {
    Logger.log('PARADO: en la carpeta hay ' + lista.length + ' archivos llamados ' + ARCHIVO_DB + ' (tiene que haber exactamente 1). No se ha cambiado nada.');
    return;
  }
  var bytes = lista[0].getBlob().getBytes();
  var identico = resumenSha256(bytes) === m.sha256;
  var copia = recuentoApartados(JSON.parse(lista[0].getBlob().getDataAsString()));
  Logger.log(identico ? 'DATOS: la copia es IDÉNTICA al original (byte a byte).'
                      : 'AVISO: la copia NO es idéntica al original. Revise los recuentos de abajo antes de seguir.');
  var claves = {};
  Object.keys(m.recuento || {}).concat(Object.keys(copia)).forEach(function (k) { claves[k] = true; });
  var distintos = 0;
  Object.keys(claves).sort().forEach(function (k) {
    var a = (m.recuento || {})[k], b = copia[k];
    if (a !== b) distintos++;
    Logger.log((a === b ? '   ok  ' : '  ¡¡ DISTINTO !!  ') + k + ': original ' + a + ' · copia ' + b);
  });
  if (!identico || distintos) {
    Logger.log('PARADO: no se han pasado las contraseñas. Avise antes de seguir.');
    return;
  }

  // 2) Las contraseñas
  var origen = m.propiedades || {};
  var nuevas = Object.keys(origen).filter(function (k) { return k.indexOf('CLAVE_') === 0; });
  var yaAqui = Object.keys(props.getProperties()).filter(function (k) { return k.indexOf('CLAVE_') === 0; });
  if (yaAqui.length && origen.SECRETO_SERVIDOR && props.getProperty('SECRETO_SERVIDOR') &&
      props.getProperty('SECRETO_SERVIDOR') !== origen.SECRETO_SERVIDOR) {
    Logger.log('PARADO: alguien ya ha entrado en la intranet nueva (' + yaAqui.length + ' contraseña(s) creadas aquí). Avise antes de seguir.');
    return;
  }
  var poner = {};
  if (origen.SECRETO_SERVIDOR) poner.SECRETO_SERVIDOR = origen.SECRETO_SERVIDOR;
  nuevas.forEach(function (k) { poner[k] = origen[k]; });
  // Partes que cada tutor/a ya ha visto (así no le salen todos como nuevos)
  Object.keys(origen).forEach(function (k) { if (k.indexOf('TUT_VISTOS_') === 0) poner[k] = origen[k]; });
  props.setProperties(poner, false);
  var enArchivo = Object.keys(JSON.parse(lista[0].getBlob().getDataAsString()).credenciales_profesores || {}).length;
  Logger.log('CONTRASEÑAS: pasadas ' + nuevas.length + ' guardadas en el servidor antiguo' +
    (enArchivo ? ' y ' + enArchivo + ' que van dentro del archivo de datos' : '') + '.');
  Logger.log('Profesorado en el archivo: ' + (copia.profesores || 0) + '. Quien no tuviera contraseña la elegirá al entrar por primera vez.');

  // 3) Fuera el archivo de paso
  paso.setTrashed(true);
  props.setProperty('IMPORTADO_DESDE_CONVIVENCIA', new Date().toISOString());
  Logger.log('TERMINADO. El archivo de paso se ha enviado a la papelera.');
}

/**
 * Comprobación de los datos (solo cuenta; no modifica nada ni muestra datos personales).
 * Elegir "diagnosticoDatos" en el desplegable de arriba, pulsar "Ejecutar" y mirar el
 * "Registro de ejecución".
 */
function diagnosticoDatos() {
  var db = leerDbDeDrive(true);
  var borrados = {};
  db.deleted_sanciones.forEach(function (id) { borrados[id] = true; });
  var activos = db.sanciones.filter(function (x) { return x && x.id_sancion && !borrados[x.id_sancion]; });
  var sinteticos = activos.filter(function (x) {
    return String(x.id_sancion).indexOf('snc-rec-') === 0 || String(x.id_sancion).indexOf('snc-v2-') === 0 ||
      String(x.descripcion_hechos || '').indexOf('Incidencia registrada según tipificación ROF') === 0;
  }).length;
  var porExp = {}, expRepetidos = 0;
  activos.forEach(function (x) {
    var k = String(x.numero_expediente || '') + '|' + x.id_alumno;
    if (x.numero_expediente) { if (porExp[k]) expRepetidos++; porExp[k] = true; }
  });
  var porMes = {}, porSemana = {};
  activos.forEach(function (x) {
    var f = String(x.fecha || '').substring(0, 10);
    porMes[f.substring(0, 7) || 'sin fecha'] = (porMes[f.substring(0, 7) || 'sin fecha'] || 0) + 1;
    var d = new Date(f + 'T12:00:00');
    if (!isNaN(d.getTime())) {
      var lunes = new Date(d.getTime() - ((d.getDay() + 6) % 7) * 86400000);
      var k2 = Utilities.formatDate(lunes, 'Europe/Madrid', 'yyyy-MM-dd');
      porSemana[k2] = (porSemana[k2] || 0) + 1;
    }
  });
  var saldos = (db.saldos_antes_v2 && db.saldos_antes_v2.saldos) || {};
  var numSaldos = 0, saldosNoNumero = 0, menos10 = 0;
  for (var id in saldos) {
    numSaldos++;
    var v = Number(saldos[id]);
    if (isNaN(v) || saldos[id] === null || saldos[id] === '') saldosNoNumero++;
    else if (v < 10) menos10++;
  }
  var mig = db.migracion_v2 || {};
  var lineas = [
    'Partes en el archivo (todos): ' + db.sanciones.length,
    'Partes activos: ' + activos.length + ' (copias automáticas de la v1 entre ellos: ' + sinteticos + ')',
    'Marcados como borrados (lista de borrados): ' + db.deleted_sanciones.length,
    'Partes borrados por revisar guardados al actualizar: ' + ((mig.partes_marcados_borrados || []).length),
    'Partes que comparten número de expediente con otro del mismo alumno: ' + expRepetidos,
    'Alumnado: ' + db.alumnos.length + ' · Profesorado: ' + db.profesores.length,
    'Saldos anotados de la v1: ' + numSaldos + ' (sin número: ' + saldosNoNumero + ', por debajo de 10: ' + menos10 + ')',
    'Copias de seguridad: ' + ((mig.copias || []).join(', ') || 'ninguna'),
    'Partes por mes: ' + JSON.stringify(porMes),
    'Partes por semana (lunes): ' + JSON.stringify(porSemana),
  ];
  lineas.forEach(function (l) { Logger.log(l); });
  return lineas.join('\n');
}

/**
 * Recuperación de partes perdidos (desde el editor). Lee los archivos de la carpeta cuyo nombre
 * empieza por RECUPERAR_PARTES_ (con una lista "partes") y los pone en el informe de Jefatura como
 * "partes borrados por revisar". NO recupera ninguno: Jefatura decide en la app con «Recuperar».
 * Después renombra cada archivo a PROCESADO_... para no leerlo dos veces.
 */
function prepararPartesParaRevisar() {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 30000);
  try {
    var db = leerDbDeDrive();
    var activos = {};
    db.sanciones.forEach(function (x) { if (x && x.id_sancion) activos[x.id_sancion] = true; });
    if (!db.migracion_v2) db.migracion_v2 = { fecha: new Date().toISOString(), copias: [] };
    var lista = db.migracion_v2.partes_marcados_borrados || [];
    var ya = {};
    lista.forEach(function (x) { if (x && x.id_sancion) ya[x.id_sancion] = true; });
    var archivos = DriveApp.getFolderById(CARPETA_ID).getFiles();
    var leidos = 0, anadidos = 0, yaActivos = 0;
    var procesados = [];
    while (archivos.hasNext()) {
      var f = archivos.next();
      var nombre = f.getName();
      if (nombre.indexOf('RECUPERAR_PARTES_') !== 0) continue;
      var d = decodificarDb(f.getBlob().getDataAsString());
      leidos++;
      (Array.isArray(d.partes) ? d.partes : []).forEach(function (x) {
        if (!x || !x.id_sancion) return;
        if (activos[x.id_sancion]) { yaActivos++; return; }
        if (ya[x.id_sancion]) return;
        lista.push(x);
        ya[x.id_sancion] = true;
        anadidos++;
      });
      procesados.push(f);
    }
    db.migracion_v2.partes_marcados_borrados = lista;
    if (anadidos) escribirDb(db);
    procesados.forEach(function (f) { f.setName('PROCESADO_' + f.getName()); });
    var r = 'Archivos leídos: ' + leidos + ' · Partes añadidos al informe para revisar: ' + anadidos +
      ' · Ya estaban activos: ' + yaActivos + ' · Total por revisar: ' + lista.length;
    Logger.log(r);
    return r;
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ Textos de partes reconstruidos

var TEXTO_RECONSTRUIDO = 'Incidencia registrada según tipificación ROF';
var ARCHIVO_TEXTOS = 'RECUPERACION_TEXTOS_PARTES.json';

function esReconstruido(x) {
  return !!x && (String(x.id_sancion || '').indexOf('snc-rec-') === 0 ||
    String(x.descripcion_hechos || '').indexOf(TEXTO_RECONSTRUIDO) === 0);
}

function claveParte(x) {
  return String(x.numero_expediente || '').trim() + '|' + String(x.id_alumno || '');
}

function archivoEnCarpeta(nombre) {
  var it = DriveApp.getFolderById(CARPETA_ID).getFilesByName(nombre);
  return it.hasNext() ? it.next() : null;
}

/**
 * PASO 1 (desde el editor; SOLO LEE). Busca en las versiones anteriores del archivo de datos el
 * texto original de los partes que la versión 1 reconstruyó ("Incidencia registrada según
 * tipificación ROF..."). Empareja por número de expediente y alumno/a. No modifica ningún parte:
 * deja lo encontrado en RECUPERACION_TEXTOS_PARTES.json. Si se acaba el tiempo, se vuelve a ejecutar
 * y continúa donde lo dejó.
 */
function buscarTextosEnVersiones() {
  var inicio = new Date().getTime();
  var f = archivoDb();
  if (!f) { Logger.log('No se encuentra el archivo de datos.'); return; }
  var cab = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  var base = 'https://www.googleapis.com/drive/v3/files/' + f.getId() + '/revisions';

  var versiones = [], pagina = '';
  do {
    var r = UrlFetchApp.fetch(base + '?pageSize=200&fields=nextPageToken,revisions(id,modifiedTime,size)' +
      (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), { headers: cab, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) {
      Logger.log('No se pueden leer las versiones (' + r.getResponseCode() + '): ' + r.getContentText().substring(0, 400));
      Logger.log('Si el mensaje habla de "Drive API" sin activar: en el editor, "Servicios" (+) > Drive API > Añadir, y volver a ejecutar.');
      return;
    }
    var j = JSON.parse(r.getContentText());
    versiones = versiones.concat(j.revisions || []);
    pagina = j.nextPageToken || '';
  } while (pagina);
  versiones.sort(function (a, b) { return String(a.modifiedTime).localeCompare(String(b.modifiedTime)); });

  var db = leerDbDeDrive();
  var objetivos = {};
  db.sanciones.forEach(function (x) { if (esReconstruido(x)) objetivos[claveParte(x)] = x.id_sancion; });
  var totalObjetivos = Object.keys(objetivos).length;

  var fp = archivoEnCarpeta(ARCHIVO_TEXTOS);
  var progreso = fp ? JSON.parse(fp.getBlob().getDataAsString()) : { leidas: {}, textos: {} };
  var leidasAhora = 0, terminado = true;
  for (var i = 0; i < versiones.length; i++) {
    var v = versiones[i];
    if (progreso.leidas[v.id]) continue;
    if (new Date().getTime() - inicio > 270000) { terminado = false; break; }
    try {
      var rv = UrlFetchApp.fetch(base + '/' + v.id + '?alt=media', { headers: cab, muteHttpExceptions: true });
      if (rv.getResponseCode() === 200) {
        var d = decodificarDb(rv.getContentText());
        d.sanciones.forEach(function (x) {
          if (!x || esReconstruido(x)) return;
          var texto = String(x.descripcion_hechos || '').trim();
          var id = objetivos[claveParte(x)];
          if (id && texto) progreso.textos[id] = { texto: texto, version: v.modifiedTime, id_original: x.id_sancion };
        });
      }
    } catch (e) {
      // versión ilegible: se salta
    }
    progreso.leidas[v.id] = v.modifiedTime;
    leidasAhora++;
  }
  var contenido = JSON.stringify(progreso);
  if (fp) fp.setContent(contenido);
  else DriveApp.getFolderById(CARPETA_ID).createFile(ARCHIVO_TEXTOS, contenido, MimeType.PLAIN_TEXT);

  var primera = versiones.length ? versiones[0].modifiedTime : '-';
  var ultima = versiones.length ? versiones[versiones.length - 1].modifiedTime : '-';
  Logger.log('Versiones en Drive: ' + versiones.length + ' (de ' + primera + ' a ' + ultima + ')');
  Logger.log('Versiones leídas ahora: ' + leidasAhora + ' · en total: ' + Object.keys(progreso.leidas).length);
  Logger.log('Partes reconstruidos: ' + totalObjetivos + ' · texto original encontrado: ' + Object.keys(progreso.textos).length);
  Logger.log(terminado ? 'Búsqueda terminada. No se ha modificado ningún parte.'
                       : 'Se acabó el tiempo: vuelva a ejecutar buscarTextosEnVersiones para continuar.');
}

/**
 * PASO 2 (desde el editor; solo tras revisar el paso 1). Pone el texto original encontrado en cada
 * parte reconstruido. Solo cambia la descripción de los hechos; nada más del parte.
 */
function aplicarTextosRecuperados() {
  var fp = archivoEnCarpeta(ARCHIVO_TEXTOS);
  if (!fp) { Logger.log('Primero hay que ejecutar buscarTextosEnVersiones.'); return; }
  var progreso = JSON.parse(fp.getBlob().getDataAsString());
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 30000);
  try {
    var db = leerDbDeDrive();
    var n = 0;
    db.sanciones.forEach(function (x) {
      var t = progreso.textos[x.id_sancion];
      if (t && esReconstruido(x) && String(x.descripcion_hechos || '').indexOf(TEXTO_RECONSTRUIDO) === 0) {
        x.descripcion_hechos = t.texto;
        x.texto_recuperado_de_version = t.version;
        n++;
      }
    });
    if (n) {
      registrarAuditoria(db, norm(ADMIN_INICIAL), 'Partes/TextosRecuperados',
        'Texto original de ' + n + ' parte(s) reconstruido(s) recuperado de versiones anteriores del archivo.');
    }
    Logger.log('Partes con el texto original recuperado: ' + n);
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ Copias de seguridad diarias

/**
 * De lunes a viernes hacia las 22:00 se guarda una copia del archivo de datos en la subcarpeta
 * COPIAS_SEGURIDAD (COPIA_DIARIA_aaaa-mm-dd.json). Se conservan las 14 más recientes; las anteriores
 * van a la papelera de Drive. NO se copia si el archivo no se puede leer o tiene muchos menos partes
 * que la última copia (así una copia mala nunca sustituye a las buenas); en ese caso la tarea termina con
 * error y Google avisa por correo. Ejecutada a mano desde el editor, copia siempre (si el archivo se lee).
 * Activación (una vez, desde el editor): activarCopiasDiarias. Para pararlo: desactivarCopiasDiarias.
 * Ver las copias: listarCopiasDiarias. Restaurar una: escribir su fecha en FECHA_COPIA_A_RESTAURAR,
 * guardar y ejecutar restaurarCopiaDiaria.
 */
var CARPETA_COPIAS = 'COPIAS_SEGURIDAD';
var PREFIJO_COPIA = 'COPIA_DIARIA_';
var COPIAS_A_CONSERVAR = 14;
var HORA_COPIA = 22;
var FECHA_COPIA_A_RESTAURAR = '';   // p. ej. '2026-10-21' (solo para restaurarCopiaDiaria)

function carpetaCopias() {
  var principal = DriveApp.getFolderById(CARPETA_ID);
  var it = principal.getFoldersByName(CARPETA_COPIAS);
  return it.hasNext() ? it.next() : principal.createFolder(CARPETA_COPIAS);
}

/** Copias diarias de la más reciente a la más antigua: [{ f, fecha }] */
function copiasDiarias(carpeta) {
  var lista = [], it = carpeta.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    var m = /^COPIA_DIARIA_(\d{4}-\d{2}-\d{2})\.json$/.exec(String(f.getName()).split('/').pop());
    if (m) lista.push({ f: f, fecha: m[1] });
  }
  lista.sort(function (a, b) { return b.fecha.localeCompare(a.fecha); });
  return lista;
}

function partesActivos(d) {
  var borrados = {};
  (d.deleted_sanciones || []).forEach(function (id) { borrados[id] = true; });
  return d.sanciones.filter(function (x) { return x && x.id_sancion && !borrados[x.id_sancion]; }).length;
}

/** Lo ejecuta Google cada día hacia las 22:00 (y se puede ejecutar a mano). */
function copiaSeguridadDiaria(e) {
  var hoy = hoyMadrid();
  var automatico = !!(e && e.triggerUid);
  if (automatico && !esLaborable(hoy)) return;
  // Si no se puede copiar, la tarea automática termina con error para que Google avise por correo
  var noCopiar = function (motivo) {
    Logger.log('NO se hace la copia: ' + motivo + ' Se conservan las copias anteriores.');
    if (automatico) throw new Error('Copia de seguridad NO realizada: ' + motivo);
  };
  var f = archivoDb();
  if (!f) return noCopiar('no se encuentra el archivo de datos.');
  var texto = f.getBlob().getDataAsString();
  var d;
  try { d = decodificarDb(texto); } catch (err) {
    return noCopiar('el archivo de datos no se puede leer (vacío o dañado).');
  }
  var partes = partesActivos(d);
  var carpeta = carpetaCopias();
  var copias = copiasDiarias(carpeta).filter(function (c) { return c.fecha !== hoy; });
  // (a mano se copia siempre: quien la ejecuta ya ha revisado los datos)
  // Tras un cambio de curso los partes vuelven a cero: no es un borrado por error
  var trasCambioCurso = !!(d.fecha_cambio_curso && copias.length && String(d.fecha_cambio_curso).slice(0, 10) >= copias[0].fecha);
  if (automatico && copias.length && !trasCambioCurso) {
    var anteriores = -1;
    try { anteriores = partesActivos(decodificarDb(copias[0].f.getBlob().getDataAsString())); } catch (err2) { /* se copia igualmente */ }
    if (anteriores >= 0 && anteriores - partes >= 10 && partes < anteriores * 0.8) {
      return noCopiar('el archivo tiene ' + partes + ' partes y la copia del ' + copias[0].fecha + ' tenía ' + anteriores +
        '. Revise si se han borrado partes por error; si es correcto, ejecute copiaSeguridadDiaria a mano.');
    }
  }
  var nombre = PREFIJO_COPIA + hoy + '.json';
  var existente = carpeta.getFilesByName(nombre);
  if (existente.hasNext()) existente.next().setContent(texto);
  else carpeta.createFile(nombre, texto, MimeType.PLAIN_TEXT);
  var todas = copiasDiarias(carpeta);
  todas.slice(COPIAS_A_CONSERVAR).forEach(function (c) { c.f.setTrashed(true); });
  Logger.log('Copia de seguridad guardada: ' + nombre + ' (' + partes + ' partes, ' + d.alumnos.length + ' alumnos). Copias conservadas: ' +
    Math.min(todas.length, COPIAS_A_CONSERVAR) + '.');
}

/** EDITOR: activa la copia diaria (lunes a viernes, 22:00) y hace la primera ahora. */
function activarCopiasDiarias() {
  borrarTareas('copiaSeguridadDiaria');
  ScriptApp.newTrigger('copiaSeguridadDiaria').timeBased().everyDays(1).atHour(HORA_COPIA).inTimezone('Europe/Madrid').create();
  copiaSeguridadDiaria();
  Logger.log('Copias diarias activadas: de lunes a viernes entre las ' + HORA_COPIA + ':00 y las ' + (HORA_COPIA + 1) +
    ':00, en la carpeta ' + CARPETA_COPIAS + ' (se conservan ' + COPIAS_A_CONSERVAR + ').');
}

/** EDITOR: desactiva la copia diaria (no borra las copias). */
function desactivarCopiasDiarias() {
  borrarTareas('copiaSeguridadDiaria');
  Logger.log('Copias diarias desactivadas. Las copias guardadas se conservan.');
}

/** EDITOR (SOLO LEE): lista las copias guardadas. */
function listarCopiasDiarias() {
  var copias = copiasDiarias(carpetaCopias());
  if (!copias.length) { Logger.log('No hay copias diarias todavía.'); return; }
  copias.forEach(function (c) {
    var info = '';
    try { var d = decodificarDb(c.f.getBlob().getDataAsString()); info = partesActivos(d) + ' partes, ' + d.alumnos.length + ' alumnos'; }
    catch (e) { info = 'NO SE PUEDE LEER'; }
    Logger.log(c.fecha + ' · ' + info);
  });
}

/**
 * EDITOR: sustituye el archivo de datos por la copia de la fecha escrita en FECHA_COPIA_A_RESTAURAR.
 * ATENCIÓN: se pierde lo registrado después de esa copia (salvo lo que los dispositivos tengan pendiente
 * de enviar). Antes guarda en COPIAS_SEGURIDAD una copia del estado actual (COPIA_ANTES_DE_RESTAURAR_...).
 */
function restaurarCopiaDiaria() {
  if (!FECHA_COPIA_A_RESTAURAR) {
    Logger.log('Escriba la fecha de la copia en la línea  var FECHA_COPIA_A_RESTAURAR = \'aaaa-mm-dd\';  guarde y vuelva a ejecutar. Copias disponibles:');
    listarCopiasDiarias();
    return;
  }
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 30000);
  try {
    var carpeta = carpetaCopias();
    var it = carpeta.getFilesByName(PREFIJO_COPIA + FECHA_COPIA_A_RESTAURAR + '.json');
    if (!it.hasNext()) { Logger.log('No hay copia del ' + FECHA_COPIA_A_RESTAURAR + '. No se ha cambiado nada.'); listarCopiasDiarias(); return; }
    var texto = it.next().getBlob().getDataAsString();
    var d;
    try { d = decodificarDb(texto); } catch (e) { Logger.log('Esa copia no se puede leer. No se ha cambiado nada.'); return; }
    var f = archivoDb();
    if (!f) { Logger.log('No se encuentra el archivo de datos.'); return; }
    var actual = f.getBlob().getDataAsString();
    var sello = Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd_HH-mm');
    if (actual) carpeta.createFile('COPIA_ANTES_DE_RESTAURAR_' + sello + '.json', actual, MimeType.PLAIN_TEXT);
    f.setContent(texto);
    comprobarEscritura(f, texto);
    var cache = CacheService.getScriptCache();
    ['DB2_N', 'DB2_FECHA', 'DB2_VERIF'].forEach(function (k) { cache.remove(k); });
    Logger.log('RESTAURADA la copia del ' + FECHA_COPIA_A_RESTAURAR + ': ' + partesActivos(d) + ' partes, ' + d.alumnos.length + ' alumnos.' +
      (actual ? ' El estado anterior se ha guardado como COPIA_ANTES_DE_RESTAURAR_' + sello + '.json.' : ''));
    Logger.log('Vuelva a dejar la línea FECHA_COPIA_A_RESTAURAR vacía (\'\') y guarde.');
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ Restaurar el archivo de datos (solo desde el editor)

/** Versiones guardadas por Drive del archivo de datos, de la más reciente a la más antigua. */
function listarVersionesDatos(f) {
  var cab = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  var base = 'https://www.googleapis.com/drive/v3/files/' + f.getId() + '/revisions';
  var versiones = [], pagina = '';
  do {
    var r = UrlFetchApp.fetch(base + '?pageSize=200&fields=nextPageToken,revisions(id,modifiedTime,size)' +
      (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), { headers: cab, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) {
      Logger.log('No se pueden leer las versiones (' + r.getResponseCode() + '): ' + r.getContentText().substring(0, 300));
      Logger.log('Si el mensaje habla de "Drive API" sin activar: en el editor, "Servicios" (+) > Drive API > Añadir, y volver a ejecutar.');
      return null;
    }
    var j = JSON.parse(r.getContentText());
    versiones = versiones.concat(j.revisions || []);
    pagina = j.nextPageToken || '';
  } while (pagina);
  versiones.sort(function (a, b) { return String(b.modifiedTime).localeCompare(String(a.modifiedTime)); });
  return { lista: versiones, base: base, cab: cab };
}

/** Lee una versión: { ok, texto, partes, alumnos, profesores, expedientes } */
function leerVersionDatos(vs, v) {
  try {
    var rv = UrlFetchApp.fetch(vs.base + '/' + v.id + '?alt=media', { headers: vs.cab, muteHttpExceptions: true });
    if (rv.getResponseCode() !== 200) return { ok: false };
    var texto = rv.getContentText();
    var d = decodificarDb(texto);
    var borrados = {};
    (d.deleted_sanciones || []).forEach(function (id) { borrados[id] = true; });
    return { ok: true, texto: texto,
      partes: d.sanciones.filter(function (x) { return x && x.id_sancion && !borrados[x.id_sancion]; }).length,
      alumnos: d.alumnos.length, profesores: d.profesores.length, expedientes: (d.expedientes_sancion || []).length };
  } catch (e) { return { ok: false }; }
}

function fechaVersion(v) { return Utilities.formatDate(new Date(v.modifiedTime), 'Europe/Madrid', 'dd/MM/yyyy HH:mm:ss'); }

/** EDITOR (SOLO LEE): muestra las últimas versiones del archivo de datos y si se pueden leer. */
function revisarVersionesDatos() {
  var f = archivoDb();
  if (!f) { Logger.log('No se encuentra el archivo de datos.'); return; }
  Logger.log('Archivo de datos actual: ' + f.getSize() + ' bytes, modificado ' +
    Utilities.formatDate(f.getLastUpdated(), 'Europe/Madrid', 'dd/MM/yyyy HH:mm:ss'));
  var vs = listarVersionesDatos(f);
  if (!vs) return;
  Logger.log('Versiones guardadas por Drive: ' + vs.lista.length + '. Las 8 más recientes:');
  vs.lista.slice(0, 8).forEach(function (v) {
    var info = leerVersionDatos(vs, v);
    Logger.log(fechaVersion(v) + ' · ' + (v.size || 0) + ' bytes · ' + (info.ok
      ? 'BIEN: ' + info.partes + ' partes, ' + info.alumnos + ' alumnos, ' + info.profesores + ' profesores, ' + info.expedientes + ' expedientes'
      : 'NO SE PUEDE LEER'));
  });
}

/**
 * EDITOR: si el archivo de datos actual NO se puede leer (vacío o dañado), lo sustituye por la versión
 * más reciente que sí se lee bien. Antes guarda en la carpeta una copia de esa versión.
 * Si el archivo actual se lee bien, no hace nada.
 */
function restaurarUltimaVersionValida() {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 30000);
  try {
    var f = archivoDb();
    if (!f) { Logger.log('No se encuentra el archivo de datos.'); return; }
    try {
      decodificarDb(f.getBlob().getDataAsString());
      Logger.log('El archivo de datos actual se lee bien: NO se restaura nada.');
      return;
    } catch (e) { /* ilegible: seguir */ }
    var vs = listarVersionesDatos(f);
    if (!vs) return;
    for (var i = 0; i < vs.lista.length && i < 30; i++) {
      var v = vs.lista[i];
      var info = leerVersionDatos(vs, v);
      if (!info.ok) { Logger.log('Versión de ' + fechaVersion(v) + ': no se puede leer, se descarta.'); continue; }
      var sello = Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd_HH-mm');
      DriveApp.getFolderById(CARPETA_ID).createFile('COPIA_RESTAURACION_' + sello + '.json', info.texto, MimeType.PLAIN_TEXT);
      f.setContent(info.texto);
      comprobarEscritura(f, info.texto);
      var cache = CacheService.getScriptCache();
      ['DB2_N', 'DB2_FECHA', 'DB2_VERIF'].forEach(function (k) { cache.remove(k); });
      Logger.log('RESTAURADO el archivo de datos con la versión de ' + fechaVersion(v) + ': ' + info.partes + ' partes, ' +
        info.alumnos + ' alumnos, ' + info.profesores + ' profesores, ' + info.expedientes + ' expedientes.');
      Logger.log('Copia de esa versión guardada como COPIA_RESTAURACION_' + sello + '.json. Ya se puede entrar en la app.');
      return;
    }
    Logger.log('No se ha encontrado ninguna versión que se pueda leer. No se ha cambiado nada.');
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ Aviso de partes nuevos en la tutoría

/**
 * Para cada tutor/a se guarda qué partes de su grupo ha visto ya en «Mi Tutoría» (propiedad
 * TUT_VISTOS_<correo>: grupo y el final de cada identificador, para que quepa). La app muestra un
 * aviso con los partes de su grupo que aún no ha visto. La primera vez (o si cambia de grupo) todos
 * los partes que ya existen se dan por vistos.
 */
function claveVisto(id) { return String(id || '').slice(-10); }

function partesDeGrupo(db, grupo) {
  var delGrupo = {};
  db.alumnos.forEach(function (a) { if (a && a.grupo === grupo && a.estado !== 'BAJA') delGrupo[a.id_alumno] = true; });
  return db.sanciones.filter(function (x) { return x && x.id_sancion && delGrupo[x.id_alumno]; });
}

function leerVistos(email) {
  try { return JSON.parse(propiedades().getProperty('TUT_VISTOS_' + email) || 'null'); } catch (e) { return null; }
}

function guardarVistos(email, grupo, claves) {
  propiedades().setProperty('TUT_VISTOS_' + email, JSON.stringify({ grupo: grupo, v: claves }));
}

function tutoriaVistos(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  var grupo = s.prof.tutor_de_grupo || '';
  if (!grupo) return { ok: true, grupo: '', vistos: [] };
  var guardado = leerVistos(s.email);
  if (!guardado || guardado.grupo !== grupo) {
    var todos = partesDeGrupo(db, grupo).map(function (x) { return claveVisto(x.id_sancion); });
    guardarVistos(s.email, grupo, todos);
    return { ok: true, grupo: grupo, vistos: todos };
  }
  return { ok: true, grupo: grupo, vistos: guardado.v || [] };
}

function marcarTutoriaVista(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  var grupo = s.prof.tutor_de_grupo || '';
  if (!grupo) return { ok: true, grupo: '', vistos: [] };
  var guardado = leerVistos(s.email);
  var antes = {};
  if (guardado && guardado.grupo === grupo) (guardado.v || []).forEach(function (k) { antes[k] = true; });
  var nuevos = {};
  (Array.isArray(req.ids) ? req.ids.slice(0, 3000) : []).forEach(function (id) { nuevos[claveVisto(id)] = true; });
  // Solo partes que existen y son de su grupo (así la lista no crece con borrados ni ajenos)
  var claves = [];
  partesDeGrupo(db, grupo).forEach(function (x) {
    var k = claveVisto(x.id_sancion);
    if (antes[k] || nuevos[k]) claves.push(k);
  });
  // Partes vistos en el dispositivo que aún no están en el servidor (recién puestos); los de otros grupos no
  var existentes = {};
  db.sanciones.forEach(function (x) { if (x && x.id_sancion) existentes[claveVisto(x.id_sancion)] = true; });
  Object.keys(nuevos).forEach(function (k) { if (!existentes[k] && claves.indexOf(k) < 0) claves.push(k); });
  guardarVistos(s.email, grupo, claves);
  return { ok: true, grupo: grupo, vistos: claves };
}

// ------------------------------------------------------------------ Aula PAC: alumnado sancionado
//
// Desde el 05/12/2026 un expediente de sanción puede tener varios tramos (fechas discontinuas, sanciones
// mixtas aula/casa). Los días de un tramo en el aula (AULA_CONVIVENCIA = aula PAC), el profesorado de guardia
// confirma en cada hora (1ª a 6ª) si el alumno está o no. Se guarda aparte del expediente
// (asistencia_aula_pac, solo la cambia esta acción), para que Jefatura, al editar el expediente, no lo pise.

var HORAS_AULA_PAC = ['1', '2', '3', '4', '5', '6'];

function tramosExpediente(e) {
  var t = (Array.isArray(e.tramos) && e.tramos.length) ? e.tramos : [{ desde: e.fecha_desde, hasta: e.fecha_hasta, modalidad: e.modalidad }];
  return t.filter(function (x) { return x && x.desde && x.hasta; });
}

function enAulaPACElDia(e, dia) {
  return tramosExpediente(e).some(function (t) { return t.modalidad === 'AULA_CONVIVENCIA' && t.desde <= dia && dia <= t.hasta; });
}

function hoyMadrid() {
  return Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd');
}

/** { id_expediente, hora: '1'..'6', presente: true | false | null (deshacer), fecha (solo Jefatura) } */
function asistenciaAulaPAC(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 25000);
  try {
    var db = leerDb(true);
    var s = sesion(req.token, db);
    var dia = hoyMadrid();
    if (req.fecha && req.fecha !== dia) {
      if (!s.admin) fallo('PROHIBIDO', 'Solo se puede confirmar la asistencia de hoy.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.fecha))) fallo('DATOS', 'Fecha no válida.');
      dia = String(req.fecha);
    }
    var hora = String(req.hora || '');
    if (HORAS_AULA_PAC.indexOf(hora) < 0) fallo('DATOS', 'Hora no válida.');
    var exp = null;
    (db.expedientes_sancion || []).forEach(function (e) { if (e && e.id_expediente === req.id_expediente) exp = e; });
    if (!exp) fallo('NO_ENCONTRADO', 'El expediente ya no existe.');
    if (!enAulaPACElDia(exp, dia)) fallo('DATOS', 'Este alumno/a no tiene sanción en el aula PAC ese día.');
    var todo = db.asistencia_aula_pac || {};
    var delExp = todo[exp.id_expediente] || {};
    var clave = dia + '|' + hora;
    var previo = delExp[clave];
    if (req.presente === null || req.presente === undefined) {
      if (previo && previo.por !== s.email && !s.admin) fallo('PROHIBIDO', 'Solo quien lo marcó o Jefatura puede deshacerlo.');
      delete delExp[clave];
    } else {
      delExp[clave] = { presente: !!req.presente, por: s.email,
        nombre: ((s.prof.nombre || '') + ' ' + (s.prof.apellidos || '')).trim(), fecha: new Date().toISOString() };
    }
    todo[exp.id_expediente] = delExp;
    db.asistencia_aula_pac = todo;
    escribirDb(db);
    return { ok: true, id_expediente: exp.id_expediente, asistencia: delExp, timestamp: db.timestamp };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ Resumen diario para tutores

/**
 * De lunes a viernes a las 8:30, cada tutor/a con partes NUEVOS de su grupo recibe un correo con el
 * número de partes, el día y el grupo (sin ningún dato del alumnado) y un enlace a la app. Quien no
 * tenga partes nuevos no recibe nada. "Nuevo" = no incluido en ningún resumen anterior: el del lunes
 * recoge los del viernes y el fin de semana; los que lleguen tarde van en el resumen siguiente.
 *
 * Activación (una sola vez, desde el editor): elegir activarResumenDiario y pulsar "Ejecutar";
 * Google pedirá permiso para enviar correos y programar tareas. Para pararlo: desactivarResumenDiario.
 * Para ver qué se enviaría hoy SIN enviar nada: probarResumenTutores.
 */
var URL_APP = '__URL_APP__';
var ES_PRUEBAS = __ES_PRUEBAS__;          // en PRUEBAS todos los correos van solo al administrador
var HORA_RESUMEN = 8, MINUTO_RESUMEN = 30;
var ARCHIVO_CONTROL_RESUMEN = 'CONTROL_RESUMEN_TUTORES.json';

function hoyMadrid() { return Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd'); }

/** 0 = domingo ... 6 = sábado, de una fecha 'yyyy-MM-dd' */
function diaSemana(f) {
  var p = f.split('-');
  return new Date(Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10))).getUTCDay();
}
function esLaborable(f) { var d = diaSemana(f); return d >= 1 && d <= 5; }
var NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** '2026-10-16' -> 'viernes 16/10' */
function nombreDia(f) { var p = f.split('-'); return NOMBRES_DIA[diaSemana(f)] + ' ' + p[2] + '/' + p[1]; }
function fechaDelParte(x) {
  var f = String(x.fecha || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(f)) return f;
  var t = String(x.timestamp || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

function leerControlResumen() {
  var f = archivoEnCarpeta(ARCHIVO_CONTROL_RESUMEN);
  if (!f) return null;
  try { return { f: f, d: JSON.parse(f.getBlob().getDataAsString()) }; } catch (e) { return { f: f, d: { avisados: [] } }; }
}

function guardarControlResumen(control, datos) {
  var texto = JSON.stringify(datos);
  if (control && control.f) control.f.setContent(texto);
  else DriveApp.getFolderById(CARPETA_ID).createFile(ARCHIVO_CONTROL_RESUMEN, texto, MimeType.PLAIN_TEXT);
}

/** Partes nuevos agrupados por tutor/a: [{ email, nombre, grupo, n, fechas }] */
function calcularResumenTutores(db, avisados) {
  var ya = {};
  (avisados || []).forEach(function (id) { ya[id] = true; });
  var grupoDe = {};
  db.alumnos.forEach(function (a) { if (a && a.id_alumno && a.estado !== 'BAJA') grupoDe[a.id_alumno] = a.grupo || ''; });
  var porGrupo = {}, fechasGrupo = {};
  db.sanciones.forEach(function (x) {
    if (!x || !x.id_sancion || ya[x.id_sancion]) return;
    var g = grupoDe[x.id_alumno];
    if (!g) return;
    porGrupo[g] = (porGrupo[g] || 0) + 1;
    var f = fechaDelParte(x);
    fechasGrupo[g] = fechasGrupo[g] || {};
    fechasGrupo[g][f] = true;
  });
  var lista = [];
  db.profesores.forEach(function (p) {
    if (!p || !p.email || p.estado === 'INACTIVO' || !p.tutor_de_grupo) return;
    var n = porGrupo[p.tutor_de_grupo];
    if (n) lista.push({ email: norm(p.email), nombre: String(p.nombre || '').trim(), grupo: p.tutor_de_grupo, n: n,
                        fechas: Object.keys(fechasGrupo[p.tutor_de_grupo] || {}).sort() });
  });
  return lista;
}

function escaparHtml(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function textoResumen(t) {
  var partes = t.n === 1 ? '1 parte' : t.n + ' partes';
  var saludo = t.nombre ? 'Hola, ' + t.nombre + ':' : 'Hola:';
  var fechas = (t.fechas || []).filter(function (f) { return f; });
  var enTutoria = ' en su tutoría (' + t.grupo + ').';
  var frase;
  if (fechas.length === 1 && fechas.length === (t.fechas || []).length) {
    frase = 'El ' + nombreDia(fechas[0]) + ' se registr' + (t.n === 1 ? 'ó ' : 'aron ') + partes + enTutoria;
  } else if (fechas.length) {
    frase = 'Desde el ' + nombreDia(fechas[0]) + ' se ha' + (t.n === 1 ? '' : 'n') + ' registrado ' + partes + enTutoria;
  } else {
    frase = 'Desde el último aviso se ha' + (t.n === 1 ? '' : 'n') + ' registrado ' + partes + enTutoria;
  }
  var cierre = 'Puede consultarlos en la app, en la sección «Mi Tutoría»:';
  return {
    asunto: 'SIGC-BI · ' + (t.n === 1 ? '1 parte nuevo' : t.n + ' partes nuevos') + ' en su tutoría (' + t.grupo + ')',
    texto: saludo + '\n\n' + frase + '\n' + cierre + '\n' + URL_APP +
      '\n\nEste correo no contiene datos del alumnado. Se envía de forma automática solo cuando hay partes nuevos.\nIES Blas Infante · Convivencia',
    html: '<p>' + escaparHtml(saludo) + '</p><p>' + escaparHtml(frase) + '<br>' + escaparHtml(cierre) + '</p>' +
      '<p><a href="' + URL_APP + '" style="display:inline-block;padding:10px 18px;background:#1d4ed8;color:#fff;text-decoration:none;border-radius:6px">Abrir la app de Convivencia</a></p>' +
      '<p style="color:#666;font-size:12px">Este correo no contiene datos del alumnado. Se envía de forma automática solo cuando hay partes nuevos.<br>IES Blas Infante · Convivencia</p>'
  };
}

/**
 * Lo ejecuta Google a las 8:30 de lunes a viernes (tarea programada). También se puede ejecutar a mano desde el editor:
 * a mano se envía siempre (aunque ya se haya enviado hoy), pero solo de los partes aún no avisados.
 * Si el correo de una tutoría no sale, sus partes siguen pendientes para el siguiente envío.
 */
function enviarResumenTutores(e) {
  var automatico = !!(e && e.triggerUid);
  if (automatico) borrarTareas('enviarResumenTutores');   // la tarea de hoy era de un solo uso
  var props = propiedades();
  var hoy = hoyMadrid();
  if (automatico && (props.getProperty('RESUMEN_ULTIMO_DIA') === hoy || !esLaborable(hoy))) return;
  var db = leerDbDeDrive();
  var control = leerControlResumen();
  if (!control) {                                 // sin control: no se avisa del histórico
    guardarControlResumen(null, { avisados: db.sanciones.map(function (x) { return x.id_sancion; }), creado: new Date().toISOString() });
    props.setProperty('RESUMEN_ULTIMO_DIA', hoy);
    return;
  }
  var lista = calcularResumenTutores(db, control.d.avisados);
  var enviados = 0, gruposFallidos = {}, errores = [];
  lista.forEach(function (t) {
    var m = textoResumen(t);
    try {
      MailApp.sendEmail({
        to: ES_PRUEBAS ? ADMIN_INICIAL : t.email,
        subject: (ES_PRUEBAS ? '[PRUEBAS · para ' + t.email + '] ' : '') + m.asunto,
        body: m.texto, htmlBody: m.html, name: 'SIGC-BI · IES Blas Infante'
      });
      enviados++;
    } catch (err) {
      gruposFallidos[t.grupo] = true;
      errores.push(t.email + ': ' + err);
    }
  });
  // Quedan como avisados los partes activos ahora, salvo los de las tutorías cuyo correo no salió
  var grupoDe = {};
  db.alumnos.forEach(function (a) { if (a && a.id_alumno) grupoDe[a.id_alumno] = a.grupo || ''; });
  var yaAvisados = {};
  (control.d.avisados || []).forEach(function (id) { yaAvisados[id] = true; });
  var avisados = db.sanciones.filter(function (x) { return yaAvisados[x.id_sancion] || !gruposFallidos[grupoDe[x.id_alumno]]; })
    .map(function (x) { return x.id_sancion; });
  guardarControlResumen(control, { avisados: avisados, ultimo_envio: new Date().toISOString(), correos: enviados });
  props.setProperty('RESUMEN_ULTIMO_DIA', hoy);
  Logger.log('Resumen enviado a ' + enviados + ' tutor/a(s).');
  if (errores.length) {
    Logger.log('NO se han podido enviar ' + errores.length + ' correo(s); sus partes quedan pendientes para el próximo envío.');
    errores.forEach(function (x) { Logger.log('  ' + x); });
    if (String(errores[0]).indexOf('send_mail') >= 0) {
      Logger.log('Falta el permiso para enviar correos: ejecute activarResumenDiario y, en la ventana de Google, marque TODAS las casillas.');
    }
  }
}

/** Cada día (hacia las 6-7 h) deja programado el envío de las 8:30, solo de lunes a viernes. */
function programarResumenDiario() {
  borrarTareas('enviarResumenTutores');
  var ahora = new Date();
  if (!esLaborable(hoyMadrid())) return;
  var hoy = hoyMadrid().split('-');
  // 8:30 en hora de Madrid (la del proyecto puede ser otra): se calcula con el desfase actual
  var desfase = parseInt(Utilities.formatDate(ahora, 'Europe/Madrid', 'Z'), 10);   // p. ej. 200 = +02:00
  var minutosUtc = HORA_RESUMEN * 60 + MINUTO_RESUMEN - (Math.floor(desfase / 100) * 60 + desfase % 100);
  var cuando = new Date(Date.UTC(parseInt(hoy[0], 10), parseInt(hoy[1], 10) - 1, parseInt(hoy[2], 10), 0, minutosUtc));
  if (cuando.getTime() > ahora.getTime() + 60000) {
    ScriptApp.newTrigger('enviarResumenTutores').timeBased().at(cuando).create();
  }
}

function borrarTareas(funcion) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === funcion) ScriptApp.deleteTrigger(t);
  });
}

/** EDITOR: activa el resumen diario. Los partes que ya existen hoy no se avisan. */
function activarResumenDiario() {
  if (ScriptApp.requireScopes) {   // vuelve a pedir los permisos que falten (casillas sin marcar)
    ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, ['https://www.googleapis.com/auth/script.send_mail',
      'https://www.googleapis.com/auth/script.scriptapp']);
  }
  borrarTareas('programarResumenDiario');
  ScriptApp.newTrigger('programarResumenDiario').timeBased().everyDays(1).atHour(6).inTimezone('Europe/Madrid').create();
  if (!leerControlResumen()) {
    var db = leerDbDeDrive();
    guardarControlResumen(null, { avisados: db.sanciones.map(function (x) { return x.id_sancion; }), creado: new Date().toISOString() });
  }
  propiedades().deleteProperty('RESUMEN_ULTIMO_DIA');
  programarResumenDiario();
  Logger.log('Resumen diario activado: de lunes a viernes a las ' + HORA_RESUMEN + ':' + MINUTO_RESUMEN + ' (hora de Madrid).' +
    (ES_PRUEBAS ? ' Entorno de PRUEBAS: los correos llegan solo a ' + ADMIN_INICIAL + '.' : ''));
}

/** EDITOR: desactiva el resumen diario. */
function desactivarResumenDiario() {
  borrarTareas('programarResumenDiario');
  borrarTareas('enviarResumenTutores');
  Logger.log('Resumen diario desactivado.');
}

/** EDITOR: muestra a quién se enviaría ahora el resumen, SIN enviar nada. */
function probarResumenTutores() {
  var control = leerControlResumen();
  if (!control) { Logger.log('El resumen no está activado (ejecute activarResumenDiario).'); return; }
  var lista = calcularResumenTutores(leerDbDeDrive(), control.d.avisados);
  if (!lista.length) { Logger.log('Ahora mismo no hay partes nuevos para ninguna tutoría: no se enviaría ningún correo.'); return; }
  lista.forEach(function (t) { Logger.log(t.grupo + ': ' + t.n + ' parte(s) → ' + t.email); });
  var tareas = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  Logger.log('Tareas programadas: ' + (tareas.join(', ') || 'ninguna'));
}

// ------------------------------------------------------------------ Entrada

function doGet(e) {
  return salida({ ok: true, servicio: 'SIGC-BI', version: 2 });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return salida({ ok: false, error: 'Petición no válida.' });
  }
  // Servidor único: peticiones de los módulos que viven en este mismo proyecto (salidas, guardias)
  if (req.modulo) {
    try {
      return salida(atenderModulo(req));
    } catch (err) {
      console.error(err && err.stack || err);
      return salida({ ok: false, codigo: (err && err.codigo) || 'ERROR_INTERNO',
        mensaje: (err && err.codigo) ? err.message : 'Error inesperado del servidor: ' + ((err && err.message) || err) });
    }
  }
  try {
    asegurarMigracion();
    switch (req.accion) {
      case 'estadoCuenta': return salida(estadoCuenta(req));
      case 'login': return salida(login(req));
      case 'logout': cerrarSesion(req.token); return salida({ ok: true });
      case 'leer': return salida(leer(req));
      case 'guardar': return salida(guardar(req));
      case 'cambiarClave': return salida(cambiarClave(req));
      case 'restablecerClave': return salida(restablecerClave(req));
      case 'estadoClaves': return salida(estadoClaves(req));
      case 'tutoriaVistos': return salida(tutoriaVistos(req));
      case 'marcarTutoriaVista': return salida(marcarTutoriaVista(req));
      case 'asistenciaAulaPAC': return salida(asistenciaAulaPAC(req));
      case 'valeIntranet': return salida(valeIntranet(req));
      case 'perfilIntranet': return salida(perfilIntranet(req));
      case 'guardarMiPerfil': return salida(guardarMiPerfil(req));
      case 'panelLeer': return salida(panelLeer(req));
      case 'guardarPermisos': return salida(guardarPermisos(req));
      case 'guardarGrupos': return salida(guardarGrupos(req));
      case 'guardarNormasCentro': return salida(guardarNormasCentro(req));
      case 'guardarModulos': return salida(guardarModulos(req));
      case 'guardarHorarios': return salida(guardarHorarios(req));
      case 'resolverHorarioPendiente': return salida(resolverHorarioPendiente(req));
      case 'guardarCuadranteGuardias': return salida(guardarCuadranteGuardias(req));
      case 'gestionarSustitucion': return salida(gestionarSustitucion(req));
      case 'cambiarCurso': return salida(cambiarCurso(req));
      case 'leerCursoArchivado': return salida(leerCursoArchivado(req));
      case 'datosCentro': return salida(datosCentro(req));
      default: return salida({ ok: false, error: 'Acción desconocida.' });
    }
  } catch (err) {
    if (err && err.codigo) return salida({ ok: false, codigo: err.codigo, error: err.message });
    return salida({ ok: false, error: 'Error del servidor: ' + err });
  }
}

function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Espera su turno para escribir (un solo turno para todo el servidor). Si hay demasiada cola, en lugar del
 * error técnico de Google («Lock timeout») se devuelve un aviso claro; lo pendiente se reenvía solo.
 */
function esperarTurno(lock, ms) {
  if (!lock.tryLock(ms)) fallo('OCUPADO', 'Hay mucha gente usando la intranet a la vez. Vuelva a intentarlo en unos segundos.');
}

function fallo(codigo, mensaje) {
  var e = new Error(mensaje);
  e.codigo = codigo;
  throw e;
}

function norm(email) {
  return String(email || '').toLowerCase().trim();
}

// ------------------------------------------------------------------ Base de datos

function vacia() {
  return { profesores: [], alumnos: [], sanciones: [], compensaciones: [], audit_logs: [], expedientes_sancion: [],
           deleted_sanciones: [], deleted_alumnos: [], deleted_profesores: [], deleted_expedientes: [],
           timestamp: new Date().toISOString() };
}

function asegurarListas(db) {
  ['profesores', 'alumnos', 'sanciones', 'compensaciones', 'audit_logs', 'expedientes_sancion',
   'deleted_sanciones', 'deleted_alumnos', 'deleted_profesores', 'deleted_expedientes'].forEach(function (k) {
    if (!Array.isArray(db[k])) db[k] = [];
  });
  return db;
}

function cacheLeer() {
  var cache = CacheService.getScriptCache();
  var n = parseInt(cache.get('DB2_N') || '0', 10);
  if (!n) return null;
  var claves = [];
  for (var i = 0; i < n; i++) claves.push('DB2_' + i);
  var trozos = cache.getAll(claves);
  var texto = '';
  for (var j = 0; j < n; j++) {
    if (trozos['DB2_' + j] === undefined) return null;
    texto += trozos['DB2_' + j];
  }
  return texto;
}

function cacheGuardar(texto) {
  var cache = CacheService.getScriptCache();
  try {
    var valores = {};
    var n = Math.ceil(texto.length / TROZO_CACHE);
    for (var i = 0; i < n; i++) valores['DB2_' + i] = texto.substring(i * TROZO_CACHE, (i + 1) * TROZO_CACHE);
    valores['DB2_N'] = String(n);
    cache.putAll(valores, 1800);
  } catch (e) {
    cache.remove('DB2_N');
  }
}

/** Archivo principal de datos (se recuerda su identificador para no buscarlo en cada petición). */
function archivoDb() {
  var cache = CacheService.getScriptCache();
  var id = cache.get('DB2_ID');
  if (id) {
    try { return DriveApp.getFileById(id); } catch (e) { cache.remove('DB2_ID'); }
  }
  var archivos = DriveApp.getFolderById(CARPETA_ID).getFilesByName(ARCHIVO_DB);
  if (!archivos.hasNext()) return null;
  var f = archivos.next();
  cache.put('DB2_ID', f.getId(), 21600);
  return f;
}

function fechaArchivo(f) {
  try { return String(DriveApp.getFileById(f.getId()).getLastUpdated().getTime()); } catch (e) { return ''; }
}

/**
 * ¿Sigue valiendo la copia en caché? Se comprueba la fecha de modificación del archivo en Drive
 * (como mucho cada 15 s, o siempre si "forzar"), por si alguien lo ha cambiado por fuera de este
 * servidor (otra versión de la app, una restauración manual...). Así nunca se pisa un cambio externo.
 */
function cacheVigente() {
  var cache = CacheService.getScriptCache();
  if (cache.get('DB2_VERIF')) return true;
  var marca = cache.get('DB2_FECHA');
  var f = archivoDb();
  if (!f || !marca) return false;
  if (fechaArchivo(f) !== marca) return false;
  cache.put('DB2_VERIF', '1', 15);
  return true;
}

function anotarFechaCache(f) {
  if (!f) return;
  var cache = CacheService.getScriptCache();
  cache.put('DB2_FECHA', fechaArchivo(f), 1800);
  cache.put('DB2_VERIF', '1', 15);
}

function leerDb(forzarLectura) {
  // Lecturas normales: copia en caché si sigue siendo la del archivo. Guardados (con el bloqueo
  // puesto): siempre del archivo, para no partir nunca de una copia antigua.
  if (!forzarLectura && cacheVigente()) {
    var texto = cacheLeer();
    if (texto) return JSON.parse(texto);
  }
  // La fecha se toma ANTES de leer el contenido: si alguien guarda entre medias, la fecha anotada
  // será la antigua y la siguiente comprobación volverá a leer el archivo.
  var f = archivoDb();
  var fecha = f ? fechaArchivo(f) : '';
  var db = leerDbDeDrive();
  cacheGuardar(JSON.stringify(db));
  var cache = CacheService.getScriptCache();
  if (fecha) {
    cache.put('DB2_FECHA', fecha, 1800);
    cache.put('DB2_VERIF', '1', 15);
  } else {
    cache.remove('DB2_FECHA');
  }
  return db;
}

/**
 * Interpreta el contenido del archivo de datos. Admite los formatos que guardaba la versión 1
 * ("data=..." y "%7B..."). Si no se entiende, se DETIENE todo: nunca se sigue con una base vacía.
 */
function decodificarDb(contenido) {
  var t = String(contenido || '').trim();
  var d = null;
  try {
    if (t.indexOf('data=') === 0) d = JSON.parse(decodeURIComponent(t.substring(5).replace(/\+/g, ' ')));
    else if (t.indexOf('%7B') === 0 || t.indexOf('%7b') === 0) d = JSON.parse(decodeURIComponent(t.replace(/\+/g, ' ')));
    else d = JSON.parse(t);
  } catch (e) {
    d = null;
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    fallo('BD_ILEGIBLE', 'No se puede leer el archivo de datos de Drive. No se ha modificado nada. Avise al administrador.');
  }
  return asegurarListas(d);
}

/** Lee el archivo de Drive sin usar la caché (si hay varios con el mismo nombre, une su contenido). */
function leerDbDeDrive(sinFiltrarBorrados) {
  var archivos = DriveApp.getFolderById(CARPETA_ID).getFilesByName(ARCHIVO_DB);
  var lista = [];
  while (archivos.hasNext()) {
    var f = archivos.next();
    lista.push({ f: f, d: decodificarDb(f.getBlob().getDataAsString()) });
  }
  ARCHIVOS_LEIDOS = lista.map(function (x) { return x.f; });
  if (!lista.length) {
    if (!PERMITIR_BD_NUEVA) {
      fallo('BD_NO_ENCONTRADA', 'No se encuentra el archivo de datos en la carpeta de Drive. No se ha modificado nada. Avise al administrador.');
    }
    return vacia();
  }
  // Como la versión 1: la base es el archivo con más partes; del resto se añade lo que falte
  lista.sort(function (a, b) { return b.d.sanciones.length - a.d.sanciones.length; });
  var db = lista[0].d;
  CacheService.getScriptCache().put('DB2_ID', lista[0].f.getId(), 21600);
  for (var i = 1; i < lista.length; i++) {
    var d = lista[i].d;
    [['sanciones', 'id_sancion'], ['alumnos', 'id_alumno'], ['compensaciones', 'id_compensacion'],
     ['expedientes_sancion', 'id_expediente'], ['profesores', 'email']].forEach(function (par) {
      var k = par[0], idk = par[1];
      var vistos = {};
      db[k].forEach(function (x) { if (x && x[idk]) vistos[norm(x[idk])] = true; });
      d[k].forEach(function (x) { if (x && x[idk] && !vistos[norm(x[idk])]) { db[k].push(x); vistos[norm(x[idk])] = true; } });
    });
    ['deleted_sanciones', 'deleted_alumnos', 'deleted_profesores', 'deleted_expedientes'].forEach(function (k) {
      db[k] = unirTombstones(db[k], d[k]);
    });
  }
  if (sinFiltrarBorrados) return db;
  var borradas = {};
  db.deleted_sanciones.forEach(function (id) { borradas[id] = true; });
  db.sanciones = db.sanciones.filter(function (s) { return s && s.id_sancion && !borradas[s.id_sancion]; });
  return db;
}

function escribirDb(db) {
  db.timestamp = new Date().toISOString();
  (db.profesores || []).forEach(function (p) { delete p.password_hash; delete p.requiere_cambio_clave; });
  delete db.reset_credenciales_emails;
  var texto = JSON.stringify(db);
  var f = archivoDb();
  if (f) {
    f.setContent(texto);
    comprobarEscritura(f, texto);
  } else f = DriveApp.getFolderById(CARPETA_ID).createFile(ARCHIVO_DB, texto, MimeType.PLAIN_TEXT);
  cacheGuardar(texto);
  anotarFechaCache(f);
  limpiarCachesModulos();
}

/**
 * Comprueba que Drive ha guardado de verdad el contenido (el 21/10/2026 el archivo quedó con 0 bytes).
 * Si ha quedado vacío, lo vuelve a escribir una vez; si sigue vacío, da error para que la app
 * conserve los cambios y los reenvíe.
 */
function comprobarEscritura(f, texto) {
  var vacio = function () {
    try {
      var g = DriveApp.getFileById(f.getId());
      if (g.getSize() > 0) return false;
      return String(g.getBlob().getDataAsString() || '').length === 0;   // confirmar antes de repetir
    } catch (e) { return false; }
  };
  if (!vacio()) return;
  f.setContent(texto);
  if (vacio()) fallo('ESCRITURA_FALLIDA', 'Google Drive no ha guardado los datos. Sus cambios siguen en este dispositivo y se reenviarán.');
}

// ------------------------------------------------------------------ Paso de la versión 1 a la 2 (una sola vez)

/**
 * La primera vez que se usa este servidor:
 *  1) guarda en la carpeta una COPIA DE SEGURIDAD exacta del archivo de datos;
 *  2) pasa las contraseñas de la versión 1 a un único sitio, respetando los restablecimientos;
 *  3) anota el saldo que cada alumno/a tenía en la versión 1 (para el informe de Jefatura).
 */
function asegurarMigracion() {
  var props = propiedades();
  if (props.getProperty('MIGRACION_V2')) return;
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 30000);
  try {
    if (props.getProperty('MIGRACION_V2')) return;
    var carpeta = DriveApp.getFolderById(CARPETA_ID);
    var archivos = carpeta.getFilesByName(ARCHIVO_DB);
    var originales = [];
    while (archivos.hasNext()) originales.push(archivos.next().getBlob().getDataAsString());
    if (!originales.length && !PERMITIR_BD_NUEVA) {
      fallo('BD_NO_ENCONTRADA', 'No se encuentra el archivo de datos en la carpeta de Drive. No se ha modificado nada. Avise al administrador.');
    }
    if (originales.length) {
      var db = leerDbDeDrive(true);
      if (!db.migracion_v2) {
        var ahora = new Date();
        var sello = Utilities.formatDate(ahora, 'Europe/Madrid', 'yyyy-MM-dd_HH-mm');
        var copias = [];
        originales.forEach(function (texto, i) {
          var nombre = 'COPIA_SEGURIDAD_ANTES_V2_' + sello + (i ? '_' + (i + 1) : '') + '.json';
          carpeta.createFile(nombre, texto, MimeType.PLAIN_TEXT);
          copias.push(nombre);
        });
        migrarClavesV1(db);
        // Partes que la versión 1 marcó como borrados pero seguían en el archivo (por eso a veces
        // aparecían y otras no). Siguen borrados; se guarda una copia para que Jefatura decida
        // en el informe si recupera alguno.
        var marcados = {};
        db.deleted_sanciones.forEach(function (id) { marcados[id] = true; });
        var borradosPresentes = db.sanciones.filter(function (x) { return x && marcados[x.id_sancion]; });
        db.sanciones = db.sanciones.filter(function (x) { return x && x.id_sancion && !marcados[x.id_sancion]; });
        var saldos = {};
        db.alumnos.forEach(function (a) {
          if (a && a.id_alumno) saldos[a.id_alumno] = Number(a.puntos_actuales);
        });
        db.saldos_antes_v2 = { fecha: ahora.toISOString(), saldos: saldos };
        db.migracion_v2 = { fecha: ahora.toISOString(), copias: copias, partes_marcados_borrados: borradosPresentes };
        var duplicados = ARCHIVOS_LEIDOS.slice();
        escribirDb(db);
        // Si había varios archivos con el mismo nombre, su contenido ya está unido en el principal
        // (y todos tienen copia de seguridad): se renombran para que no se vuelvan a leer
        var principal = archivoDb();
        duplicados.forEach(function (f) {
          if (principal && f.getId() !== principal.getId()) f.setName('DUPLICADO_ANTIGUO_' + sello + '_' + ARCHIVO_DB);
        });
      }
    }
    props.setProperty('MIGRACION_V2', new Date().toISOString());
  } finally {
    lock.releaseLock();
  }
}

/**
 * La versión 1 guardaba el resumen de cada contraseña en dos sitios (credenciales_profesores y
 * profesores[].password_hash) y marcaba los restablecimientos en reset_credenciales_emails o
 * requiere_cambio_clave. Se unifica todo en credenciales_profesores; si los dos sitios no
 * coinciden se aceptan ambos en el primer acceso (luego se guarda solo la contraseña nueva).
 */
function migrarClavesV1(db) {
  var resets = {};
  (db.reset_credenciales_emails || []).forEach(function (e) { resets[norm(e)] = true; });
  var claves = {};
  var origen = db.credenciales_profesores || {};
  for (var k in origen) { if (origen[k] && !resets[norm(k)]) claves[norm(k)] = origen[k]; }
  var alternativas = {};
  (db.profesores || []).forEach(function (p) {
    if (!p || !p.email) return;
    var e = norm(p.email);
    if (resets[e] || p.requiere_cambio_clave === true) { delete claves[e]; return; }
    if (p.password_hash) {
      if (!claves[e]) claves[e] = p.password_hash;
      else if (claves[e] !== p.password_hash) alternativas[e] = p.password_hash;
    }
  });
  db.credenciales_profesores = claves;
  db.credenciales_v1_alternativas = alternativas;
}

// ------------------------------------------------------------------ Profesorado y claves

function buscarProfesor(db, email) {
  var e = norm(email);
  var lista = db.profesores || [];
  for (var i = 0; i < lista.length; i++) {
    if (lista[i] && norm(lista[i].email) === e) return lista[i];
  }
  if (e === norm(ADMIN_INICIAL)) {
    return { id_profesor: 'prof-01', email: e, nombre: 'Administrador', apellidos: '', departamento: 'Convivencia',
             rol: 'ROLE_CONVIVENCIA_ADMIN', estado: 'ACTIVO' };
  }
  return null;
}

function esAdmin(p) {
  return !!p && (p.rol === 'ROLE_CONVIVENCIA_ADMIN' || norm(p.email) === norm(ADMIN_INICIAL));
}

function perfilPublico(p) {
  return { id_profesor: p.id_profesor, email: p.email, nombre: p.nombre, apellidos: p.apellidos,
           departamento: p.departamento, rol: p.rol, tutor_de_grupo: p.tutor_de_grupo,
           tutoria_asignada_por: p.tutoria_asignada_por, estado: p.estado, motivo_baja: p.motivo_baja };
}

function propiedades() { return PropertiesService.getScriptProperties(); }

/**
 * Clave secreta del servidor (se crea sola la primera vez). Se guarda en las propiedades
 * del script, que solo puede ver el propietario del proyecto, igual que las contraseñas.
 */
function secretoServidor() {
  var p = propiedades();
  var s = p.getProperty('SECRETO_SERVIDOR');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('SECRETO_SERVIDOR', s);
  }
  return s;
}

/** Cifrado de contraseñas: HMAC-SHA256 con sal propia y secreto del servidor (rápido en Apps Script). */
function hashClave(clave, sal) {
  return Utilities.base64Encode(
    Utilities.computeHmacSha256Signature(sal + '|' + clave, secretoServidor() + sal, Utilities.Charset.UTF_8));
}

/** Formato de la primera versión del servidor v2 (lento): solo para comprobar y convertir. */
function hashClaveLento(clave, sal) {
  var v = sal + '|' + clave;
  for (var i = 0; i < ITERACIONES_HASH_V1; i++) {
    v = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v + sal, Utilities.Charset.UTF_8));
  }
  return v;
}

function sha256Hex(texto) {
  // Igual que la versión 1 de la app: cada carácter se toma como un byte (charCode & 255)
  var entrada = [];
  for (var i = 0; i < texto.length; i++) { var c = texto.charCodeAt(i) & 255; entrada.push(c > 127 ? c - 256 : c); }
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, entrada);
  return bytes.map(function (b) { var h = (b & 255).toString(16); return h.length === 1 ? '0' + h : h; }).join('');
}

/** Comprueba una contraseña contra lo guardado; si estaba en el formato lento, la convierte. */
function claveCorrecta(email, clave, guardada) {
  if (guardada.v === 3) return hashClave(clave, guardada.sal) === guardada.hash;
  if (hashClaveLento(clave, guardada.sal) !== guardada.hash) return false;
  fijarClave(email, clave);
  return true;
}

function claveGuardada(email) {
  var r = propiedades().getProperty('CLAVE_' + norm(email));
  return r ? JSON.parse(r) : null;
}

function claveAntigua(db, email) {
  var c = db.credenciales_profesores || {};
  for (var k in c) { if (norm(k) === norm(email)) return c[k]; }
  return null;
}

/** Contraseña de la versión 1 correcta: se admite cualquiera de los resúmenes que la v1 tenía guardados. */
function claveAntiguaCorrecta(db, email, clave) {
  var h = sha256Hex(String(clave || '').trim());
  if (h === claveAntigua(db, email)) return true;
  var alt = (db.credenciales_v1_alternativas || {})[norm(email)];
  return !!alt && h === alt;
}

function borrarClaveAntigua(db, email) {
  for (var k in (db.credenciales_profesores || {})) { if (norm(k) === norm(email)) delete db.credenciales_profesores[k]; }
  if (db.credenciales_v1_alternativas) delete db.credenciales_v1_alternativas[norm(email)];
}

function fijarClave(email, clave) {
  var sal = Utilities.getUuid();
  propiedades().setProperty('CLAVE_' + norm(email),
    JSON.stringify({ v: 3, sal: sal, hash: hashClave(clave, sal), fecha: new Date().toISOString() }));
}

function tieneClave(db, email) {
  return !!claveGuardada(email) || !!claveAntigua(db, email);
}

function validarComplejidad(clave) {
  var c = String(clave || '');
  if (c.length < 8) fallo('CLAVE_DEBIL', 'La contraseña debe tener al menos 8 caracteres.');
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñÜü]/.test(c) || !/[0-9]/.test(c)) {
    fallo('CLAVE_DEBIL', 'La contraseña debe combinar letras y números (por ejemplo: infante26).');
  }
}

// ------------------------------------------------------------------ Sesiones

// Al restablecer una contraseña se cambia la "generación" de sesiones de esa cuenta:
// las sesiones abiertas antes dejan de valer
function generacionSesiones(email) {
  return propiedades().getProperty('GEN_' + norm(email)) || '0';
}

function invalidarSesiones(email) {
  propiedades().setProperty('GEN_' + norm(email), String(new Date().getTime()));
}

function crearSesion(email) {
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('SES_' + token, norm(email) + '|' + generacionSesiones(email), DURACION_SESION_SEG);
  return token;
}

function cerrarSesion(token) {
  if (token) CacheService.getScriptCache().remove('SES_' + token);
}

function sesion(token, db) {
  if (!token) fallo('NO_AUTH', 'Debe iniciar sesión.');
  var cache = CacheService.getScriptCache();
  var valor = cache.get('SES_' + token);
  if (!valor) fallo('NO_AUTH', 'La sesión ha caducado. Vuelva a iniciar sesión.');
  var partes = String(valor).split('|');
  var email = partes[0];
  if (partes.length > 1 && partes[1] !== generacionSesiones(email)) {
    cerrarSesion(token);
    fallo('NO_AUTH', 'Su contraseña se ha restablecido. Vuelva a iniciar sesión.');
  }
  var p = buscarProfesor(db, email);
  if (!p || p.estado === 'INACTIVO') { cerrarSesion(token); fallo('NO_AUTH', 'Su cuenta ya no tiene acceso.'); }
  if (sustitucionDeTitular(db, email)) { cerrarSesion(token); fallo('NO_AUTH', 'Su cuenta está de baja temporal mientras dura su sustitución.'); }
  cache.put('SES_' + token, valor, DURACION_SESION_SEG);
  return { email: norm(email), prof: p, admin: esAdmin(p) };
}

// ------------------------------------------------------------------ Acceso único de la intranet

// Este servidor identifica al profesorado de toda la intranet. Con la sesión abierta aquí, la app
// pide un "vale" de un solo uso para otro módulo (salidas, guardias); el servidor de ese módulo lo
// comprueba con la misma clave secreta (SECRETO_INTRANET en las propiedades de ambos scripts)
// y abre su propia sesión sin pedir otra contraseña. El vale caduca a los 2 minutos.
var MODULOS_INTRANET = ['salidas', 'guardias'];
var VALIDEZ_VALE_MS = 120000;

function valeIntranet(req) {
  var secreto = propiedades().getProperty('SECRETO_INTRANET');
  if (!secreto) fallo('SIN_ACCESO_UNICO', 'El acceso único de la intranet no está configurado en el servidor de convivencia.');
  var db = leerDb();
  var s = sesion(req.token, db);
  var destino = String(req.destino || '');
  if (MODULOS_INTRANET.indexOf(destino) < 0) fallo('DESTINO', 'Módulo desconocido.');
  var datos = JSON.stringify({ email: s.email, destino: destino, exp: new Date().getTime() + VALIDEZ_VALE_MS,
                               n: Utilities.getUuid() });
  var firma = Utilities.base64Encode(Utilities.computeHmacSha256Signature(datos, secreto));
  return { ok: true, vale: { datos: datos, firma: firma } };
}

/**
 * EDITOR (una sola vez): crea la clave secreta del acceso único y la muestra en el registro.
 * Esa misma clave se pega como propiedad SECRETO_INTRANET en el servidor de salidas (y en el de guardias).
 * Si se vuelve a ejecutar, la clave cambia y hay que pegarla de nuevo en los otros servidores.
 */
function crearSecretoIntranet() {
  var clave = (Utilities.getUuid() + Utilities.getUuid()).split('-').join('');
  propiedades().setProperty('SECRETO_INTRANET', clave);
  Logger.log('Clave del acceso único (cópiela en la propiedad SECRETO_INTRANET de los otros servidores): ' + clave);
}

// ------------------------------------------------------------------ Datos del centro (servidor central)

// Este servidor guarda los datos comunes de la intranet: profesorado y alumnado (como siempre),
// los horarios (leídos del PDF de Séneca en el Panel del centro) y los permisos de cada docente
// en cada módulo. Los horarios y permisos solo se cambian con sus acciones (nunca con "guardar").
var PERMISOS_MODULO = { salidas: ['DOCENTE', 'DIRECTIVO'], guardias: ['DOCENTE', 'JEFATURA'] };

function permisosDe(db, p) {
  var guardados = (db.permisos_intranet || {})[norm(p.email)] || {};
  var r = {
    // Al principio, los administradores de convivencia administran también el panel
    panel: guardados.panel !== undefined ? guardados.panel === true : esAdmin(p),
    convivencia: esAdmin(p) ? 'ADMIN' : 'DOCENTE'
  };
  for (var m in PERMISOS_MODULO) {
    r[m] = PERMISOS_MODULO[m].indexOf(guardados[m]) >= 0 ? guardados[m] : PERMISOS_MODULO[m][0];
  }
  return r;
}

function sesionPanel(req, db) {
  var s = sesion(req.token, db);
  if (!permisosDe(db, s.prof).panel) fallo('PROHIBIDO', 'Solo los administradores del panel pueden hacer esto.');
  return s;
}

/** Perfil y permisos del docente con sesión (la intranet decide qué apartados mostrar). */
function perfilIntranet(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  return { ok: true, usuario: perfilPublico(s.prof), permisos: permisosDe(db, s.prof), modulos: estadoModulos() };
}

/**
 * «Mi perfil» desde la franja de la intranet (29/11/2026): el propio docente cambia su nombre, apellidos,
 * departamento y tutoría (mismas reglas que al guardarlo desde convivencia). No toca nada más.
 */
function guardarMiPerfil(req) {
  var datos = req.perfil || {};
  ['nombre', 'apellidos'].forEach(function (c) {
    if (typeof datos[c] !== 'string' || !datos[c].trim()) fallo('DATOS', 'El nombre y los apellidos son obligatorios.');
  });
  ['nombre', 'apellidos', 'departamento', 'tutor_de_grupo'].forEach(function (c) {
    if (datos[c] !== undefined && (typeof datos[c] !== 'string' || datos[c].length > 120)) fallo('DATOS', 'Datos del perfil no válidos.');
  });
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesion(req.token, db);
    db.audit_logs = db.audit_logs || [];
    var avisos = [];
    actualizarPerfilPropio(db, { profesores: [{ email: s.email, nombre: datos.nombre, apellidos: datos.apellidos,
      departamento: datos.departamento || 'Claustro Docente', tutor_de_grupo: (datos.tutor_de_grupo || '').trim() }] }, s, avisos);
    if (avisos.length) return { ok: false, codigo: 'TUTORIA_OCUPADA', mensaje: avisos.join(' ') };
    escribirDb(db);
    return { ok: true, usuario: perfilPublico(buscarProfesor(db, s.email)) };
  } finally {
    lock.releaseLock();
  }
}

/** Panel: profesorado con sus permisos y horarios. */
function panelLeer(req) {
  var db = leerDb();
  sesionPanel(req, db);
  var profesores = (db.profesores || []).filter(function (p) { return p && p.email; }).map(function (p) {
    var c = perfilPublico(p);
    c.permisos = permisosDe(db, p);
    return c;
  });
  return { ok: true, profesores: profesores, horarios: db.horarios || [], pendientes: db.horarios_pendientes || [],
           sustituciones: db.sustituciones || [], curso: cursoActual(db), cursosArchivados: db.cursos_archivados || [],
           equivalencias: db.equivalencias_grupos || {}, correspondencias: db.correspondencia_docentes || {},
           cuadranteGuardias: db.cuadrante_guardias || null,
           grupos: db.grupos_centro || null, alumnosPorGrupo: alumnosPorGrupo(db),
           normas: db.normas_centro || null, modulos: estadoModulos(), modulosPorDefecto: MODULOS_ACTIVOS };
}

/** Alumnado de alta en cada grupo (para el Panel → Grupos). */
function alumnosPorGrupo(db) {
  var n = {};
  (db.alumnos || []).forEach(function (a) {
    if (a && a.grupo && a.estado !== 'BAJA') n[a.grupo] = (n[a.grupo] || 0) + 1;
  });
  return n;
}

// ------------------------------------------------------------------ Grupos del centro (Panel → Grupos)

// Los grupos del centro se guardan en grupos_centro (17/12/2026). Mientras no se guarden nunca, la app usa los de
// siempre (src/nucleo/grupos.ts). Cada grupo: codigo (no cambia nunca), etiqueta, etapa, descripcion, edificio de
// Salidas (A/B), conflictivo en Guardias, activo (false = retirado, conserva el historial) y otros nombres (Séneca).
var ETAPAS_GRUPO = ['ESO', 'BACHILLERATO', 'FPB', 'CICLOS', 'SOLO_HORARIO'];

function guardarGrupos(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var lista = req.grupos;
    if (!Array.isArray(lista) || !lista.length || lista.length > 200) fallo('DATOS', 'La lista de grupos no es válida.');
    var vistos = {}, limpia = [];
    lista.forEach(function (x) {
      var codigo = String((x && x.codigo) || '').trim();
      if (!/^[A-Z0-9_]{1,20}$/.test(codigo)) fallo('DATOS', 'Código de grupo no válido: ' + codigo);
      if (vistos[codigo]) fallo('DATOS', 'Grupo repetido: ' + codigo);
      vistos[codigo] = true;
      if (ETAPAS_GRUPO.indexOf(x.etapa) < 0) fallo('DATOS', 'Etapa no válida en ' + codigo);
      var etiqueta = String(x.etiqueta || '').trim().slice(0, 40);
      if (!etiqueta) fallo('DATOS', 'Falta el nombre del grupo ' + codigo);
      limpia.push({
        codigo: codigo, etiqueta: etiqueta, etapa: x.etapa, descripcion: String(x.descripcion || '').trim().slice(0, 120),
        edificio: x.edificio === 'A' ? 'A' : 'B', conflictivo: x.conflictivo === true, activo: x.activo !== false,
        seneca: (Array.isArray(x.seneca) ? x.seneca : []).map(function (t) { return String(t).trim().slice(0, 40); })
          .filter(function (t) { return t; }).slice(0, 10)
      });
    });
    // Ningún grupo guardado desaparece (lo llevan alumnos, partes y horarios): se retira
    (db.grupos_centro || []).forEach(function (x) {
      if (x && x.codigo && !vistos[x.codigo]) fallo('DATOS', 'No se puede borrar el grupo ' + x.etiqueta + ': retírelo.');
    });
    // No se retira un grupo con alumnado de alta
    var enUso = alumnosPorGrupo(db);
    limpia.forEach(function (x) {
      if (!x.activo && enUso[x.codigo]) {
        fallo('GRUPO_CON_ALUMNOS', x.etiqueta + ' tiene ' + enUso[x.codigo] + ' alumnos de alta: cámbielos de grupo o déles de baja antes de retirarlo.');
      }
    });
    var antes = {};
    (db.grupos_centro || []).forEach(function (x) { if (x && x.codigo) antes[x.codigo] = JSON.stringify(x); });
    var cambiados = limpia.filter(function (x) { return antes[x.codigo] !== JSON.stringify(x); })
      .map(function (x) { return x.codigo + (x.activo ? '' : ' (retirado)'); });
    db.grupos_centro = limpia;
    registrarAuditoria(db, s.email, 'Grupos del centro', 'Guardados ' + limpia.length + ' grupos' +
      (cambiados.length && cambiados.length < limpia.length ? '. Cambios: ' + cambiados.join(', ') : ''));
    escribirDb(db);
    return { ok: true, grupos: db.grupos_centro, alumnosPorGrupo: enUso };
  } finally {
    lock.releaseLock();
  }
}

/** Lo que necesitan Salidas y Guardias de cada grupo, o null si nunca se han guardado (usan sus reglas de siempre). */
function gruposParaModulos(db) {
  if (!Array.isArray(db.grupos_centro) || !db.grupos_centro.length) return null;
  var r = {};
  db.grupos_centro.forEach(function (x) {
    if (x && x.codigo) r[x.codigo] = { etiqueta: x.etiqueta, etapa: x.etapa, edificio: x.edificio, conflictivo: x.conflictivo === true, activo: x.activo !== false };
  });
  return r;
}

// ------------------------------------------------------------------ Horario del centro y normas de Salidas

// Panel → Horario y normas (17/12/2026): normas_centro = { horas: [6 x { desde, hasta, salidas }], recreo: { desde,
// hasta }, salidas: { porEdificio, porAula, minutos } }. salidas de cada hora: RECOMENDADA (sin motivo), MOTIVO (con
// motivo) o NO (solo excepción del profesor). Mientras no se guarden nunca, cada módulo usa las de siempre. La misma
// comprobación está en src/nucleo/jornada.ts (problemasNormas): si cambia una, cambiar la otra.
function minutosNorma(t) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(t == null ? '' : t).trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function textoNorma(min) {
  var h = Math.floor(min / 60), m = min % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

/** Normas revisadas, o lanza DATOS con el primer problema. */
function limpiarNormasCentro(n) {
  if (!n || !Array.isArray(n.horas) || n.horas.length !== 6) fallo('DATOS', 'Tienen que ser 6 horas.');
  var anterior = -1;
  var horas = n.horas.map(function (h, i) {
    var d = minutosNorma(h && h.desde), a = minutosNorma(h && h.hasta);
    if (d === null || a === null) fallo('DATOS', (i + 1) + 'ª hora: escriba las horas como 08:30.');
    if (d >= a) fallo('DATOS', (i + 1) + 'ª hora: el final tiene que ser después del inicio.');
    if (d < anterior) fallo('DATOS', (i + 1) + 'ª hora: empieza antes de que acabe la anterior.');
    anterior = a;
    if (['RECOMENDADA', 'MOTIVO', 'NO'].indexOf(h.salidas) < 0) fallo('DATOS', (i + 1) + 'ª hora: elija qué se permite en Salidas.');
    return { desde: textoNorma(d), hasta: textoNorma(a), salidas: h.salidas };
  });
  var rd = minutosNorma(n.recreo && n.recreo.desde), ra = minutosNorma(n.recreo && n.recreo.hasta);
  if (rd === null || ra === null || rd >= ra) fallo('DATOS', 'Recreo: horas no válidas.');
  var antes = horas.filter(function (h) { return minutosNorma(h.hasta) <= rd; }).length;
  var despues = horas.filter(function (h) { return minutosNorma(h.desde) >= ra; }).length;
  if (!antes || !despues || antes + despues !== 6) fallo('DATOS', 'Recreo: tiene que quedar entre dos horas de clase, sin pisar ninguna.');
  var s = n.salidas || {};
  function entero(v, min, max, texto) {
    v = Number(v);
    if (Math.floor(v) !== v || v < min || v > max) fallo('DATOS', 'Salidas: ' + texto + ' entre ' + min + ' y ' + max + '.');
    return v;
  }
  return {
    horas: horas, recreo: { desde: textoNorma(rd), hasta: textoNorma(ra) },
    salidas: { porEdificio: entero(s.porEdificio, 1, 20, 'máximo fuera por edificio'), porAula: entero(s.porAula, 1, 20, 'máximo fuera por aula'),
      minutos: entero(s.minutos, 1, 60, 'minutos para volver') }
  };
}

function guardarNormasCentro(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var limpia = limpiarNormasCentro(req.normas);
    db.normas_centro = limpia;
    registrarAuditoria(db, s.email, 'Horario y normas', 'Horario: ' + limpia.horas.map(function (h, i) {
      return (i + 1) + 'ª ' + h.desde + '-' + h.hasta + ' (' + h.salidas + ')';
    }).join(', ') + '; recreo ' + limpia.recreo.desde + '-' + limpia.recreo.hasta + '; salidas: ' + limpia.salidas.porEdificio +
      ' por edificio, ' + limpia.salidas.porAula + ' por aula, ' + limpia.salidas.minutos + ' min');
    escribirDb(db);
    return { ok: true, normas: db.normas_centro };
  } finally {
    lock.releaseLock();
  }
}

/** Panel: cambia los permisos de un docente. Siempre debe quedar al menos un administrador del panel. */
function guardarPermisos(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var p = buscarProfesor(db, req.email);
    if (!p) fallo('NO_REGISTRADO', 'Ese docente no está en el profesorado.');
    var nuevos = req.permisos || {};
    var actual = permisosDe(db, p);
    var guardar = { panel: nuevos.panel !== undefined ? nuevos.panel === true : actual.panel };
    for (var m in PERMISOS_MODULO) {
      var v = nuevos[m] !== undefined ? nuevos[m] : actual[m];
      if (PERMISOS_MODULO[m].indexOf(v) < 0) fallo('PERMISO', 'Permiso no válido para ' + m + '.');
      guardar[m] = v;
    }
    db.permisos_intranet = db.permisos_intranet || {};
    db.permisos_intranet[norm(p.email)] = guardar;
    var quedan = (db.profesores || []).filter(function (x) {
      return x && x.email && x.estado !== 'INACTIVO' && permisosDe(db, x).panel;
    }).length;
    if (!quedan) fallo('ULTIMO_ADMIN', 'Debe quedar al menos un administrador del panel.');
    var textoPermiso = { DOCENTE: 'docente', DIRECTIVO: 'equipo directivo', JEFATURA: 'jefatura' };
    registrarAuditoria(db, s.email, 'Docente/' + norm(p.email), 'Permisos de la intranet: administra el panel: ' +
      (guardar.panel ? 'sí' : 'no') + Object.keys(PERMISOS_MODULO).map(function (m) {
        return '; ' + m + ': ' + (textoPermiso[guardar[m]] || guardar[m]);
      }).join(''));
    escribirDb(db);
    return { ok: true, permisos: permisosDe(db, p) };
  } finally {
    lock.releaseLock();
  }
}

function minutosHora(v) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '').trim());
  if (!m) return null;
  var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}

function textoHora(min) {
  var h = Math.floor(min / 60), m = min % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

/**
 * Panel: guarda el horario leído del PDF de Séneca. filas = [[correo, día 1-5, 'HH:mm', 'HH:mm', grupo]].
 * Se sustituye el horario de los docentes incluidos (en filas o en "docentes"); el resto se conserva.
 */
function guardarHorarios(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var docentes = {};
    var nuevas = [];
    (Array.isArray(req.filas) ? req.filas : []).slice(0, 20000).forEach(function (f) {
      if (!Array.isArray(f) || f.length < 5) return;
      var email = norm(f[0]), dia = parseInt(f[1], 10), desde = minutosHora(f[2]), hasta = minutosHora(f[3]);
      var grupo = String(f[4] || '').trim();
      // Columna 6 (opcional): aula. Las horas de guardia llevan grupo GUARDIA o GUARDIA_RECREO.
      var aula = String(f[5] || '').replace(/[^0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñºª _.\-\/]/g, '').trim().slice(0, 30);
      if (!buscarProfesor(db, email) || !(dia >= 1 && dia <= 5) || desde === null || hasta === null || hasta <= desde
          || !grupoHorarioValido(grupo)) return;
      docentes[email] = true;
      nuevas.push([email, dia, textoHora(desde), textoHora(hasta), grupo, aula]);
    });
    (Array.isArray(req.docentes) ? req.docentes : []).forEach(function (e) { if (buscarProfesor(db, e)) docentes[norm(e)] = true; });
    var conservadas = (db.horarios || []).filter(function (f) { return f && !docentes[norm(f[0])]; });
    db.horarios = conservadas.concat(nuevas);
    // Páginas del PDF sin docente: se guardan para resolverlas después (alta o asignación desde el panel)
    var tocadas = {};
    (Array.isArray(req.resueltos) ? req.resueltos : []).forEach(function (n) { tocadas[nombrePendiente(n)] = true; });
    var pendientes = [];
    (Array.isArray(req.pendientes) ? req.pendientes : []).slice(0, 300).forEach(function (pe) {
      var nombre = nombrePendiente(pe && pe.nombre);
      if (!nombre) return;
      tocadas[nombre] = true;
      var filas = [];
      (Array.isArray(pe.filas) ? pe.filas : []).slice(0, 100).forEach(function (f) {
        var fila = filaHorarioValida(['', f[0], f[1], f[2], f[3], f[4]]);
        if (fila) filas.push(fila.slice(1));
      });
      if (filas.length) pendientes.push({ nombre: nombre, filas: filas });
    });
    db.horarios_pendientes = (db.horarios_pendientes || []).filter(function (pe) { return pe && !tocadas[pe.nombre]; }).concat(pendientes);
    // Equivalencias de grupos (texto de Séneca → grupo, '' = no es un grupo): del centro, iguales en cualquier ordenador
    var eq = req.equivalencias;
    if (eq && typeof eq === 'object' && !Array.isArray(eq)) {
      var guardadas = db.equivalencias_grupos || {};
      Object.keys(eq).slice(0, 500).forEach(function (t) {
        var texto = String(t).replace(/\s+/g, ' ').trim().slice(0, 80);
        var g = String(eq[t] || '').trim();
        // '-' = no es un grupo; '' (de antes del 04/12/2026) = sin elegir
        if (texto && (g === '' || g === '-' || grupoHorarioValido(g))) guardadas[texto] = g;
      });
      db.equivalencias_grupos = guardadas;
    }
    // Nombre de cada docente en Séneca → su correo: así al volver a subir el PDF sale ya identificado
    var co = req.correspondencias;
    if (co && typeof co === 'object' && !Array.isArray(co)) {
      Object.keys(co).slice(0, 500).forEach(function (n) {
        var e = norm(co[n]);
        if (e && buscarProfesor(db, e)) recordarCorrespondencia(db, n, e);
      });
    }
    registrarAuditoria(db, s.email, 'Horarios', 'Horario guardado: ' + nuevas.length + ' horas de ' + Object.keys(docentes).length +
      ' docentes; ' + pendientes.length + ' horarios sin docente.');
    escribirDb(db);
    return { ok: true, guardados: nuevas.length, docentes: Object.keys(docentes).length, total: db.horarios.length,
      pendientes: db.horarios_pendientes.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Panel: cuadrante de guardias de Dirección (Excel por trimestre, 09/12/2026). Manda sobre las guardias del PDF de
 * Séneca en el módulo de Guardias (las de recreo siguen saliendo del horario). trimestres = [{ nombre, desde
 * 'AAAA-MM-DD', filas: [[correo, día 1-5, 'HH:mm', 'HH:mm', tipo]] }] con tipo GUARDIA, GUARDIA_PAC (aula PAC,
 * no cubre ausencias) o PIERDE (en rojo: la pierde ese trimestre por la guardia de recreo). borrar: true lo quita.
 */
function guardarCuadranteGuardias(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    if (req.borrar === true) {
      delete db.cuadrante_guardias;
      registrarAuditoria(db, s.email, 'Horarios', 'Cuadrante de guardias de Dirección quitado.');
      escribirDb(db);
      return { ok: true, borrado: true };
    }
    var tipos = { GUARDIA: true, GUARDIA_PAC: true, PIERDE: true };
    var trimestres = [];
    var total = 0;
    (Array.isArray(req.trimestres) ? req.trimestres : []).slice(0, 4).forEach(function (t) {
      if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.desde || ''))) fallo('FECHA', 'Falta la fecha de inicio de algún trimestre.');
      var vistas = {};
      var filas = [];
      (Array.isArray(t.filas) ? t.filas : []).slice(0, 2000).forEach(function (f) {
        if (!Array.isArray(f)) return;
        var email = norm(f[0]), dia = parseInt(f[1], 10), desde = minutosHora(f[2]), hasta = minutosHora(f[3]), tipo = String(f[4] || '');
        if (!buscarProfesor(db, email) || !(dia >= 1 && dia <= 5) || desde === null || hasta === null || hasta <= desde || !tipos[tipo]) return;
        var k = email + '|' + dia + '|' + desde;
        if (vistas[k]) return;
        vistas[k] = true;
        filas.push([email, dia, textoHora(desde), textoHora(hasta), tipo]);
      });
      total += filas.length;
      trimestres.push({ nombre: String(t.nombre || '').replace(/\s+/g, ' ').trim().slice(0, 40) || ('Trimestre ' + (trimestres.length + 1)),
        desde: String(t.desde), filas: filas });
    });
    if (!trimestres.length || !total) fallo('VACIO', 'El cuadrante no tiene ninguna guardia de un docente dado de alta.');
    trimestres.sort(function (a, b) { return a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0; });
    var sinDocente = (Array.isArray(req.sinDocente) ? req.sinDocente : []).slice(0, 200).map(nombrePendiente).filter(function (n) { return n; });
    var co = req.correspondencias;
    if (co && typeof co === 'object' && !Array.isArray(co)) {
      Object.keys(co).slice(0, 500).forEach(function (n) {
        var e = norm(co[n]);
        if (e && buscarProfesor(db, e)) recordarCorrespondencia(db, n, e);
      });
    }
    db.cuadrante_guardias = { archivo: String(req.archivo || '').slice(0, 120), guardado: new Date().toISOString(), por: s.email,
      trimestres: trimestres, sinDocente: sinDocente };
    registrarAuditoria(db, s.email, 'Horarios', 'Cuadrante de guardias de Dirección: ' + trimestres.length + ' trimestres, ' + total +
      ' guardias; ' + sinDocente.length + ' nombres sin docente.');
    escribirDb(db);
    return { ok: true, trimestres: trimestres.length, guardias: total, sinDocente: sinDocente.length };
  } finally {
    lock.releaseLock();
  }
}

/** Cuadrante de Dirección para Guardias, con las guardias de un titular de baja pasadas a su sustituto. */
function cuadranteParaGuardias(db) {
  var c = db.cuadrante_guardias;
  if (!c || !Array.isArray(c.trimestres) || !c.trimestres.length) return null;
  var presta = {};
  (db.sustituciones || []).forEach(function (x) { if (x && x.estado === 'ACTIVA') presta[x.titular] = x.sustituto; });
  return { trimestres: c.trimestres.map(function (t) {
    return { nombre: t.nombre, desde: t.desde, filas: (t.filas || []).filter(function (f) { return f && f[4] !== 'PIERDE'; }).map(function (f) {
      var dueno = presta[norm(f[0])];
      return dueno ? [dueno].concat(f.slice(1)) : f;
    }) };
  }) };
}

function nombrePendiente(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 120); }

function recordarCorrespondencia(db, nombreSeneca, email) {
  var n = nombrePendiente(nombreSeneca);
  if (!n) return;
  db.correspondencia_docentes = db.correspondencia_docentes || {};
  db.correspondencia_docentes[n] = norm(email);
}

/**
 * Grupo de una hora del horario: un código de la intranet (1ESO_A, GUARDIA…) o un grupo propio de los horarios,
 * «G:» y su nombre de Séneca (desdobles: 04/12/2026). Los grupos propios solo los usa Guardias.
 */
function grupoHorarioValido(g) {
  return /^[0-9A-Z_]+$/.test(g) || /^G:[^<>"&\u0000-\u001f]{1,40}$/.test(g);
}
function esGrupoPropio(g) { return String(g || '').indexOf('G:') === 0; }

/** [email, dia, desde, hasta, grupo, aula] normalizada, o null si no es válida (email sin comprobar). */
function filaHorarioValida(f) {
  if (!Array.isArray(f) || f.length < 5) return null;
  var dia = parseInt(f[1], 10), desde = minutosHora(f[2]), hasta = minutosHora(f[3]);
  var grupo = String(f[4] || '').trim();
  var aula = String(f[5] || '').replace(/[^0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñºª _.\-\/]/g, '').trim().slice(0, 30);
  if (!(dia >= 1 && dia <= 5) || desde === null || hasta === null || hasta <= desde || !grupoHorarioValido(grupo)) return null;
  return [norm(f[0]), dia, textoHora(desde), textoHora(hasta), grupo, aula];
}

/**
 * Docente indicado por correo (req.email). Si no existe, se da de alta con req.nombre y req.apellidos; si está de
 * baja, se reactiva. Las dos cosas exigen ser administrador de Convivencia. Devuelve { email, prof, alta }.
 */
function docenteParaPanel(db, s, req) {
  var email = norm(req.email);
  if (!/^[a-z0-9._%+\-]+@g\.educaand\.es$/.test(email)) fallo('EMAIL', 'El correo debe ser del dominio @g.educaand.es.');
  var p = buscarProfesor(db, email);
  var alta = false;
  if (!p) {
    if (!esAdmin(s.prof)) fallo('PROHIBIDO', 'Para dar de alta docentes hace falta ser administrador de Convivencia.');
    var nom = String(req.nombre || '').trim().slice(0, 80), ape = String(req.apellidos || '').trim().slice(0, 120);
    if (!nom || !ape) fallo('DATOS', 'Faltan el nombre o los apellidos.');
    p = { id_profesor: 'prof-' + new Date().getTime() + '-' + Math.random().toString(36).slice(2, 6), email: email,
          nombre: nom, apellidos: ape, dni: '', departamento: 'Claustro Docente', rol: 'ROLE_DOCENTE', estado: 'ACTIVO',
          requiere_cambio_clave: true, fecha_modificacion_clave: new Date().toISOString() };
    db.profesores.push(p);
    db.deleted_profesores = (db.deleted_profesores || []).filter(function (x) { return norm(x) !== email && x !== p.id_profesor; });
    alta = true;
  } else if (p.estado === 'INACTIVO') {
    if (!esAdmin(s.prof)) fallo('PROHIBIDO', 'Para reactivar docentes hace falta ser administrador de Convivencia.');
    p.estado = 'ACTIVO';
    delete p.motivo_baja;
    delete p.fecha_baja;
    alta = true;
  }
  return { email: email, prof: p, alta: alta };
}

// ------------------------------------------------------------------ Sustituciones

/**
 * Sustitución: un docente (titular) de baja temporal y quien le sustituye. Mientras está activa:
 *  - el titular no puede entrar en la intranet ni cuenta para los módulos;
 *  - el sustituto usa el horario del titular (se presta, no se copia) y su tutoría (si la tiene).
 * El sustituto puede cambiar (si también se va, se asigna otro). Al terminar, todo vuelve al titular.
 * db.sustituciones = [{ id, titular, sustituto, desde, hasta, estado: 'ACTIVA' | 'FINALIZADA', tutoria,
 *                       anteriores: [{ sustituto, desde, hasta }] }]
 */
function sustitucionDeTitular(db, email) {
  var e = norm(email), r = null;
  (db.sustituciones || []).forEach(function (x) { if (x && x.estado === 'ACTIVA' && x.titular === e) r = x; });
  return r;
}

function hoyTexto() { return Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd'); }

/** Horarios tal como los usan los módulos: las filas del titular de baja pasan a su sustituto. */
function horariosEfectivos(db) {
  var presta = {};
  (db.sustituciones || []).forEach(function (x) { if (x && x.estado === 'ACTIVA') presta[x.titular] = x.sustituto; });
  return (db.horarios || []).filter(function (f) { return f; }).map(function (f) {
    var dueno = presta[norm(f[0])];
    return dueno ? [dueno].concat(f.slice(1)) : f;
  });
}

function moverTutoria(db, deEmail, aEmail, grupo) {
  if (!grupo) return;
  var de = buscarProfesor(db, deEmail), a = buscarProfesor(db, aEmail);
  if (de && de.tutor_de_grupo === grupo) { de.tutor_de_grupo = ''; }
  if (a) { a.tutor_de_grupo = grupo; a.tutoria_asignada_por = 'JEFATURA'; }
}

function darDeBajaPorSustitucion(db, email) {
  var p = buscarProfesor(db, email);
  if (!p || p.estado === 'INACTIVO') return;
  p.estado = 'INACTIVO';
  p.motivo_baja = 'Fin de sustitución';
  p.fecha_baja = new Date().toISOString();
  invalidarSesiones(email);
}

function gestionarSustitucion(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    db.sustituciones = db.sustituciones || [];
    var hoy = hoyTexto();
    var accion = String(req.operacion || '');
    var r;
    if (accion === 'iniciar') {
      var titular = buscarProfesor(db, req.titular);
      if (!titular || titular.estado === 'INACTIVO') fallo('DATOS', 'El titular tiene que ser un docente en activo.');
      var et = norm(titular.email);
      if (et === s.email) fallo('DATOS', 'No puede registrar su propia sustitución.');
      if (sustitucionDeTitular(db, et)) fallo('DATOS', 'Ese docente ya tiene una sustitución en curso.');
      if ((db.sustituciones || []).some(function (x) { return x.estado === 'ACTIVA' && x.sustituto === et; }))
        fallo('DATOS', 'Ese docente está sustituyendo a otro: cambie antes esa sustitución.');
      var d = docenteParaPanel(db, s, req);
      if (d.email === et) fallo('DATOS', 'El sustituto no puede ser el propio titular.');
      if (sustitucionDeTitular(db, d.email)) fallo('DATOS', 'El sustituto está de baja temporal.');
      r = { id: 'sus-' + new Date().getTime() + '-' + Math.random().toString(36).slice(2, 6), titular: et, sustituto: d.email,
            desde: hoy, hasta: '', estado: 'ACTIVA', tutoria: titular.tutor_de_grupo || '', anteriores: [] };
      db.sustituciones.push(r);
      moverTutoria(db, et, d.email, r.tutoria);
      invalidarSesiones(et);
      registrarAuditoria(db, s.email, 'Docente/' + et, 'Sustitución iniciada: le sustituye ' + d.email + (d.alta ? ' (alta nueva)' : '') +
        (r.tutoria ? '; tutoría de ' + r.tutoria + ' al sustituto' : '') + '.');
    } else {
      db.sustituciones.forEach(function (x) { if (x && x.id === req.id && x.estado === 'ACTIVA') r = x; });
      if (!r) fallo('NO_ENCONTRADO', 'Esa sustitución ya no está en curso.');
      if (accion === 'cambiar') {
        var anterior = r.sustituto;
        var n = docenteParaPanel(db, s, req);
        if (n.email === anterior || n.email === r.titular) fallo('DATOS', 'Elija otro docente.');
        r.anteriores.push({ sustituto: anterior, desde: r.desde, hasta: hoy });
        r.sustituto = n.email;
        r.desde = hoy;
        moverTutoria(db, anterior, n.email, r.tutoria);
        if (req.bajaAnterior) darDeBajaPorSustitucion(db, anterior);
        registrarAuditoria(db, s.email, 'Docente/' + r.titular, 'Cambio de sustituto: ' + anterior + ' → ' + n.email +
          (req.bajaAnterior ? ' (' + anterior + ' de baja)' : '') + '.');
      } else if (accion === 'finalizar') {
        r.estado = 'FINALIZADA';
        r.hasta = hoy;
        moverTutoria(db, r.sustituto, r.titular, r.tutoria);
        if (req.bajaSustituto) darDeBajaPorSustitucion(db, r.sustituto);
        registrarAuditoria(db, s.email, 'Docente/' + r.titular, 'Fin de sustitución: vuelve el titular' +
          (req.bajaSustituto ? '; ' + r.sustituto + ' de baja' : '') + '.');
      } else {
        fallo('DATOS', 'Operación no válida.');
      }
    }
    escribirDb(db);
    return { ok: true, sustitucion: r };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Panel: resolver un horario de Séneca sin docente. Si el correo ya es de un docente, se le asigna el horario
 * (si estaba de baja, se reactiva); si no, se da de alta con el nombre y apellidos indicados.
 * accion = 'asignar' (por defecto) o 'descartar' (p. ej. un docente que ya no está en el centro).
 * Dar de alta requiere ser administrador de Convivencia, igual que en la pestaña Profesorado.
 */
function resolverHorarioPendiente(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var nombre = nombrePendiente(req.nombreSeneca);
    var lista = db.horarios_pendientes || [];
    var pe = null;
    lista.forEach(function (x) { if (x && x.nombre === nombre) pe = x; });
    if (!pe) fallo('NO_ENCONTRADO', 'Ese horario ya no está pendiente.');
    var quitar = function () { db.horarios_pendientes = lista.filter(function (x) { return x !== pe; }); };
    if (req.accion2 === 'descartar') {
      quitar();
      registrarAuditoria(db, s.email, 'Horarios', 'Horario de Séneca descartado: ' + nombre);
      escribirDb(db);
      return { ok: true };
    }
    var r0 = docenteParaPanel(db, s, req);
    var email = r0.email, alta = r0.alta;
    recordarCorrespondencia(db, nombre, email);
    db.horarios = (db.horarios || []).filter(function (f) { return f && norm(f[0]) !== email; })
      .concat(pe.filas.map(function (f) { return [email].concat(f); }));
    quitar();
    registrarAuditoria(db, s.email, 'Docente/' + email, (alta ? 'Alta desde el horario de Séneca (' : 'Horario de Séneca asignado (') +
      nombre + '): ' + pe.filas.length + ' horas.');
    escribirDb(db);
    return { ok: true, alta: alta, horas: pe.filas.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Para los otros servidores de la intranet (salidas, guardias): los datos del centro que necesitan,
 * sin teléfonos ni datos de familias. La petición va firmada con SECRETO_INTRANET y caduca en 2 minutos.
 */
function datosCentro(req) {
  var secreto = propiedades().getProperty('SECRETO_INTRANET');
  if (!secreto) fallo('SIN_ACCESO_UNICO', 'El acceso único de la intranet no está configurado en el servidor central.');
  var pet = req.peticion || {};
  var datos = String(pet.datos || '');
  var firma = Utilities.base64Encode(Utilities.computeHmacSha256Signature(datos, secreto));
  if (!datos || firma !== pet.firma) fallo('NO_AUTH', 'Petición no válida.');
  var d = JSON.parse(datos);
  if (MODULOS_INTRANET.indexOf(d.modulo) < 0 || !(d.exp > new Date().getTime())) fallo('NO_AUTH', 'Petición caducada o no válida.');
  return datosParaModulo(leerDb(), d.modulo);
}

/** Lo que recibe cada módulo del centro: sin teléfonos ni datos de familias. */
function datosParaModulo(db, modulo) {
  // A quién sustituye cada sustituto (para que vea que su horario es el del titular)
  var sustituyeA = {};
  (db.sustituciones || []).forEach(function (x) {
    if (!x || x.estado !== 'ACTIVA') return;
    var t = buscarProfesor(db, x.titular);
    sustituyeA[norm(x.sustituto)] = t ? [t.nombre, t.apellidos].filter(function (v) { return v; }).join(' ') : x.titular;
  });
  var profesores = (db.profesores || []).filter(function (p) { return p && p.email && p.estado !== 'INACTIVO' && !sustitucionDeTitular(db, p.email); })
    .map(function (p) {
      var c = { email: norm(p.email), nombre: p.nombre || '', apellidos: p.apellidos || '',
                tutor_de_grupo: p.tutor_de_grupo || '', permiso: permisosDe(db, p)[modulo] };
      if (sustituyeA[norm(p.email)]) c.sustituye_a = sustituyeA[norm(p.email)];
      return c;
    });
  var alumnos = (db.alumnos || []).filter(function (a) { return a && a.id_alumno && a.estado !== 'BAJA'; })
    .map(function (a) { return { id_alumno: a.id_alumno, nombre: a.nombre || '', apellidos: a.apellidos || '', grupo: a.grupo || '' }; });
  var horarios = horariosEfectivos(db);
  // Salidas no necesita las horas de guardia (no son clases con grupo)
  // ni los grupos propios de los horarios (desdobles), que no tienen alumnado en la intranet
  if (modulo === 'salidas') horarios = horarios.filter(function (f) { return f && !/^GUARDIA/.test(String(f[4] || '')) && !esGrupoPropio(f[4]); });
  var r = { ok: true, profesores: profesores, alumnos: alumnos, horarios: horarios, grupos: gruposParaModulos(db), normas: db.normas_centro || null };
  // Guardias: el cuadrante de Dirección por trimestre (manda sobre las guardias del horario de Séneca)
  if (modulo === 'guardias') r.cuadranteGuardias = cuadranteParaGuardias(db);
  return r;
}

// ------------------------------------------------------------------ Cambio de curso (Panel del centro)

// El curso escolar vive en el servidor (antes solo en el navegador de quien lo cambiaba). Al cambiar de curso,
// lo del curso que se cierra se guarda en un archivo aparte de la carpeta de datos (Curso_2026-2027.json),
// que convivencia consulta en Analítica; el archivo principal no crece año tras año.

/** Curso por defecto según la fecha: de septiembre a diciembre empieza ese año. */
function cursoPorDefecto() {
  var hoy = hoyTexto();
  var y = Number(hoy.slice(0, 4)), m = Number(hoy.slice(5, 7));
  var ini = m >= 9 ? y : y - 1;
  return ini + '/' + (ini + 1);
}

function cursoActual(db) { return db.curso_actual || cursoPorDefecto(); }

function nombreArchivoCurso(curso) { return 'Curso_' + String(curso).replace('/', '-') + '.json'; }

/**
 * Panel: cierra el curso actual y abre el nuevo. req = { nuevo: '2027/2028', confirmacion: '2027/2028',
 * vaciarAlumnos: false, siguen: [correos de sustitutos que siguen el curso nuevo] }.
 */
function cambiarCurso(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 25000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var actual = cursoActual(db);
    var nuevo = String(req.nuevo || '').trim();
    var m = /^(\d{4})\/(\d{4})$/.exec(nuevo);
    if (!m || Number(m[2]) !== Number(m[1]) + 1) fallo('DATOS', 'El curso nuevo debe tener la forma 2027/2028.');
    if (Number(m[1]) <= Number(actual.slice(0, 4))) fallo('DATOS', 'El curso nuevo tiene que ser posterior al actual (' + actual + ').');
    if (String(req.confirmacion || '').trim() !== nuevo) fallo('DATOS', 'Para confirmar, escriba exactamente el nombre del curso nuevo.');
    var carpeta = DriveApp.getFolderById(CARPETA_ID);
    var nombreArchivo = nombreArchivoCurso(actual);
    if (carpeta.getFilesByName(nombreArchivo).hasNext()) fallo('DATOS', 'Ya existe el archivo ' + nombreArchivo + ': ese curso ya se cerró.');
    var ahora = new Date().toISOString();

    // 1. Copia de seguridad de todo antes de empezar (no se borra con las copias diarias)
    carpetaCopias().createFile('ANTES_CAMBIO_CURSO_' + actual.replace('/', '-') + '_' + hoyTexto() + '.json',
      JSON.stringify(db), MimeType.PLAIN_TEXT);

    // 2. Archivo del curso que se cierra
    var borradas = {};
    (db.deleted_sanciones || []).forEach(function (id) { borradas[id] = true; });
    var archivo = {
      id_curso: actual, nombre: 'Curso Escolar ' + actual, fecha_cierre: ahora, cerrado_por: s.email,
      alumnos_archivo: db.alumnos || [],
      sanciones_archivo: (db.sanciones || []).filter(function (x) { return x && x.id_sancion && !borradas[x.id_sancion]; }),
      compensaciones_archivo: db.compensaciones || [],
      expedientes_archivo: db.expedientes_sancion || []
    };
    archivo.total_alumnos = archivo.alumnos_archivo.length;
    archivo.total_sanciones = archivo.sanciones_archivo.length;
    archivo.total_compensaciones = archivo.compensaciones_archivo.length;
    var f = carpeta.createFile(nombreArchivo, JSON.stringify(archivo), MimeType.PLAIN_TEXT);

    // 3. Convivencia: partes y compensaciones a cero; siguen los expedientes abiertos
    var abiertos = (db.expedientes_sancion || []).filter(function (e) { return e && !e.completado; });
    var conExpediente = {};
    abiertos.forEach(function (e) { conExpediente[e.id_alumno] = true; });
    db.sanciones = [];
    db.compensaciones = [];
    db.expedientes_sancion = abiertos;
    db.deleted_sanciones = [];
    db.deleted_expedientes = [];

    // 4. Alumnado: se mantiene con 10 puntos (o se vacía, salvo quien tiene un expediente abierto)
    var alumnos = (db.alumnos || []).filter(function (a) { return a && a.id_alumno && (!req.vaciarAlumnos || conExpediente[a.id_alumno]); });
    db.alumnos = alumnos.map(function (a) {
      a.puntos_actuales = 10;
      a.historial_sanciones_count = 0;
      if (a.estado !== 'BAJA') a.estado = 'ACTIVO';
      return a;
    });

    // 5. Horarios nuevos cada curso
    db.horarios = [];
    db.horarios_pendientes = [];
    delete db.cuadrante_guardias;

    // 6. Sustituciones: terminan todas; los sustitutos se dan de baja salvo los que siguen
    var siguen = {};
    (Array.isArray(req.siguen) ? req.siguen : []).forEach(function (e) { siguen[norm(e)] = true; });
    var fin = 0;
    (db.sustituciones || []).forEach(function (x) {
      if (!x || x.estado !== 'ACTIVA') return;
      x.estado = 'FINALIZADA';
      x.hasta = hoyTexto();
      fin++;
      if (!siguen[norm(x.sustituto)]) darDeBajaPorSustitucion(db, x.sustituto);
    });

    // 7. Tutorías: se asignan de nuevo en el curso nuevo
    (db.profesores || []).forEach(function (p) {
      if (!p) return;
      delete p.tutor_de_grupo;
      delete p.tutoria_asignada_por;
    });

    // 8. Curso nuevo
    db.cursos_archivados = db.cursos_archivados || [];
    db.cursos_archivados.unshift({ id_curso: actual, archivo_id: f.getId(), archivo: nombreArchivo, fecha_cierre: ahora,
      cerrado_por: s.email, total_alumnos: archivo.total_alumnos, total_sanciones: archivo.total_sanciones,
      total_compensaciones: archivo.total_compensaciones });
    db.curso_actual = nuevo;
    db.fecha_cambio_curso = ahora;
    db.audit_logs.unshift({ id_log: 'log-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1e6),
      timestamp: ahora, usuario_email: s.email, accion: 'ACTUALIZACION_SISTEMA', entidad: 'CursoEscolar/' + nuevo,
      detalles: 'Cambio de curso: ' + actual + ' cerrado y archivado en ' + nombreArchivo + ' (' + archivo.total_alumnos + ' alumnos, ' +
        archivo.total_sanciones + ' partes). Expedientes abiertos que siguen: ' + abiertos.length + '. Sustituciones terminadas: ' + fin +
        (req.vaciarAlumnos ? '. Alumnado vaciado.' : '.'), hash_integridad: '' });
    db.audit_logs = db.audit_logs.slice(0, 300);
    escribirDb(db);
    return { ok: true, curso: nuevo, archivado: actual, archivo: nombreArchivo, expedientesAbiertos: abiertos.length,
             sustitucionesTerminadas: fin, alumnos: db.alumnos.length };
  } finally {
    lock.releaseLock();
  }
}

/** Convivencia (Analítica, solo administradores): lo archivado de un curso cerrado. */
function leerCursoArchivado(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  if (!s.admin) fallo('PROHIBIDO', 'Solo la administración de convivencia consulta los cursos archivados.');
  var meta = null;
  (db.cursos_archivados || []).forEach(function (c) { if (c && c.id_curso === req.curso) meta = c; });
  if (!meta) fallo('NO_ENCONTRADO', 'Ese curso no está archivado.');
  var f = DriveApp.getFileById(meta.archivo_id);
  var archivo = JSON.parse(f.getBlob().getDataAsString());
  // Sin contraseñas ni nada de credenciales (el archivo no las lleva, pero por si acaso)
  (archivo.alumnos_archivo || []).forEach(function (a) { delete a.password_hash; });
  return { ok: true, curso: archivo };
}

// ------------------------------------------------------------------ Servidor único de la intranet

// Los módulos (salidas, guardias) pueden vivir en este mismo proyecto de Apps Script, cada uno en su
// archivo (Salidas.gs, Guardias.gs) y con su propia hoja de cálculo. La app les habla aquí con
// { modulo, accion, token }: el token es la sesión de la intranet, sin vales ni otras contraseñas,
// y leen los datos del centro directamente (sin pedirlos por la red).

function modulosInstalados() {
  var m = {};
  if (typeof MODULO_SALIDAS !== 'undefined') m.salidas = MODULO_SALIDAS;
  if (typeof MODULO_GUARDIAS !== 'undefined') m.guardias = MODULO_GUARDIAS;
  return m;
}

// Módulos abiertos al profesorado si nunca se han cambiado en Panel → Módulos (en el centro, los de
// src/config/modulosCentro.ts; en PRUEBAS, todos)
var MODULOS_ACTIVOS = { salidas: __SALIDAS_ACTIVO__, guardias: __GUARDIAS_ACTIVO__ };

/**
 * Módulos encendidos ahora (17/12/2026): lo elegido en Panel → Módulos, guardado en la propiedad del script
 * MODULOS_CENTRO (se lee rápido, sin abrir la base de datos, en cada petición de Salidas y Guardias); lo que no esté
 * ahí, MODULOS_ACTIVOS.
 */
function estadoModulos() {
  var guardado = {};
  try { guardado = JSON.parse(PropertiesService.getScriptProperties().getProperty('MODULOS_CENTRO') || '{}') || {}; } catch (e) { guardado = {}; }
  var r = {};
  Object.keys(MODULOS_ACTIVOS).forEach(function (k) { r[k] = typeof guardado[k] === 'boolean' ? guardado[k] : MODULOS_ACTIVOS[k]; });
  return r;
}

/** Panel → Módulos: enciende o apaga Salidas y Guardias para todo el profesorado (solo administradores del panel). */
function guardarModulos(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    var db = leerDb(true);
    var s = sesionPanel(req, db);
    var pedido = req.modulos || {};
    var nuevo = {};
    Object.keys(MODULOS_ACTIVOS).forEach(function (k) {
      if (typeof pedido[k] !== 'boolean') fallo('DATOS', 'Falta decir si ' + k + ' está encendido o apagado.');
      nuevo[k] = pedido[k];
    });
    var antes = estadoModulos();
    PropertiesService.getScriptProperties().setProperty('MODULOS_CENTRO', JSON.stringify(nuevo));
    var cambios = Object.keys(nuevo).filter(function (k) { return nuevo[k] !== antes[k]; })
      .map(function (k) { return k + (nuevo[k] ? ' encendido' : ' apagado'); });
    registrarAuditoria(db, s.email, 'Módulos', cambios.length ? cambios.join(', ') : 'Sin cambios');
    escribirDb(db);
    return { ok: true, modulos: estadoModulos() };
  } finally {
    lock.releaseLock();
  }
}

function atenderModulo(req) {
  var m = modulosInstalados()[String(req.modulo || '')];
  if (!m) return { ok: false, codigo: 'SIN_MODULO', mensaje: 'El módulo ' + req.modulo + ' no está instalado en el servidor de la intranet.' };
  if (req.accion === 'logout') { cerrarSesion(req.token); return { ok: true }; }
  if (!estadoModulos()[String(req.modulo)]) return { ok: false, codigo: 'MODULO_APAGADO', mensaje: 'Este apartado aún no está disponible en el centro.' };
  return m.atender(req, sesionModulo(req.token));
}

/**
 * Sesión de la intranet para los módulos, sin leer la base de datos: cada módulo comprueba después que
 * el docente sigue en su profesorado activo (sus datos del centro ya excluyen bajas y titulares sustituidos).
 */
function sesionModulo(token) {
  if (!token) fallo('NO_AUTH', 'Debe iniciar sesión.');
  var cache = CacheService.getScriptCache();
  var valor = cache.get('SES_' + token);
  if (!valor) fallo('NO_AUTH', 'La sesión ha caducado. Vuelva a iniciar sesión.');
  var partes = String(valor).split('|');
  if (partes.length > 1 && partes[1] !== generacionSesiones(partes[0])) {
    cerrarSesion(token);
    fallo('NO_AUTH', 'Su contraseña se ha restablecido. Vuelva a iniciar sesión.');
  }
  cache.put('SES_' + token, valor, DURACION_SESION_SEG);
  return norm(partes[0]);
}

/** Datos del centro para un módulo instalado en este mismo proyecto. */
function datosCentroInterno(modulo) {
  if (MODULOS_INTRANET.indexOf(modulo) < 0) fallo('DESTINO', 'Módulo desconocido.');
  return datosParaModulo(leerDb(), modulo);
}

/** Tras cada guardado, los módulos vuelven a leer los datos del centro (bajas, permisos, horarios al momento). */
function limpiarCachesModulos() {
  var m = modulosInstalados();
  for (var k in m) {
    try { m[k].limpiarCacheCentral(); } catch (e) { console.error(e); }
  }
}

// ------------------------------------------------------------------ Acciones

function estadoCuenta(req) {
  var db = leerDb();
  var p = buscarProfesor(db, req.email);
  if (!p) return { ok: true, registrado: false };
  // Sin sesión no se revela el motivo de la baja (puede ser un dato personal)
  if (p.estado === 'INACTIVO' || sustitucionDeTitular(db, req.email)) return { ok: true, registrado: true, activo: false };
  return { ok: true, registrado: true, activo: true, tieneClave: tieneClave(db, req.email) };
}

function login(req) {
  var email = norm(req.email);
  var cache = CacheService.getScriptCache();
  var clave = String(req.clave || '');
  var intentos = parseInt(cache.get('FALLOS_' + email) || '0', 10);
  if (intentos >= MAX_INTENTOS) {
    fallo('BLOQUEADO', 'Demasiados intentos fallidos. Espere 15 minutos o pida a Jefatura que restablezca su contraseña.');
  }

  // Entrar no espera turno: solo lee (la copia en memoria, comprobada contra Drive). El turno solo hace
  // falta para pasar una contraseña de la versión 1 al formato nuevo, que escribe en el archivo.
  var db = leerDb();
  var p = buscarProfesor(db, email);
  // Si no aparece (o está de baja) en la copia en memoria, confirmarlo con el archivo antes de decir que no
  if (!p || p.estado === 'INACTIVO') { db = leerDb(true); p = buscarProfesor(db, email); }
  if (!p) fallo('NO_REGISTRADO', 'La cuenta "' + email + '" no figura en el claustro. Debe darla de alta Jefatura de Estudios.');
  if (p.estado === 'INACTIVO') fallo('BAJA', 'La cuenta "' + email + '" está de baja en el centro.');
  if (sustitucionDeTitular(db, email)) fallo('BAJA', 'La cuenta "' + email + '" está de baja temporal (hay un docente sustituyéndole).');

  var guardada = claveGuardada(email);
  var antigua = claveAntigua(db, email);
  var primerAcceso = false;

  if (guardada) {
    if (!claveCorrecta(email, clave, guardada)) return claveIncorrecta(email, intentos);
  } else if (antigua) {
    // Contraseña de la versión anterior: comprobar y convertir al formato nuevo
    if (!claveAntiguaCorrecta(db, email, clave)) return claveIncorrecta(email, intentos);
    var lock = LockService.getScriptLock();
    esperarTurno(lock, 20000);
    try {
      fijarClave(email, clave);
      db = leerDb(true);
      borrarClaveAntigua(db, email);
      escribirDb(db);
    } finally {
      lock.releaseLock();
    }
  } else {
    // Primer acceso: el docente fija su contraseña con el código que le ha dado Jefatura (29/11/2026: sin código,
    // cualquiera que supiera el correo de alguien que aún no ha entrado podía ponerle la contraseña)
    var codigo = codigoPrimerAcceso(email);
    if (!codigo) {
      fallo('SIN_CODIGO', 'Para entrar por primera vez necesita el código de primer acceso. Pídalo a Jefatura de Estudios ' +
        '(Panel del centro → Profesorado → Contraseña).');
    }
    if (String(req.codigo || '').replace(/\s+/g, '') !== codigo) {
      if (!String(req.codigo || '').trim()) fallo('FALTA_CODIGO', 'Escriba el código de primer acceso que le ha dado Jefatura de Estudios.');
      return claveIncorrecta(email, intentos, 'El código de primer acceso no es correcto.');
    }
    validarComplejidad(clave);
    fijarClave(email, clave);
    propiedades().deleteProperty('CODIGO_' + email);
    primerAcceso = true;
  }

  cache.remove('FALLOS_' + email);
  // Los datos van en la misma respuesta: la app no tiene que hacer una segunda petición
  return { ok: true, token: crearSesion(email), usuario: perfilPublico(p), admin: esAdmin(p), primerAcceso: primerAcceso,
           data: datosParaApp(db, p) };
}

// ------------------------------------------------------------------ Código de primer acceso

var DIAS_CODIGO = 30;

/** Código vigente para que un docente sin contraseña la fije ('' si no tiene o ha caducado). */
function codigoPrimerAcceso(email) {
  var r = propiedades().getProperty('CODIGO_' + norm(email));
  if (!r) return '';
  try {
    var c = JSON.parse(r);
    if (new Date().getTime() - new Date(c.fecha).getTime() > DIAS_CODIGO * 86400000) return '';
    return String(c.codigo || '');
  } catch (e) { return ''; }
}

/** Crea un código nuevo de 6 cifras (el anterior deja de valer). */
function crearCodigoPrimerAcceso(email) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  var n = 0;
  for (var i = 0; i < 6; i++) n = (n * 256 + (bytes[i] & 255)) % 1000000000;
  var codigo = ('000000' + (n % 1000000)).slice(-6);
  propiedades().setProperty('CODIGO_' + norm(email), JSON.stringify({ codigo: codigo, fecha: new Date().toISOString() }));
  return codigo;
}

function claveIncorrecta(email, intentosPrevios, texto) {
  var n = intentosPrevios + 1;
  CacheService.getScriptCache().put('FALLOS_' + email, String(n), BLOQUEO_SEG);
  var quedan = MAX_INTENTOS - n;
  texto = texto || 'Contraseña incorrecta.';
  fallo('CLAVE_INCORRECTA', quedan > 0
    ? texto + ' Le quedan ' + quedan + ' intento(s).'
    : texto + ' Cuenta bloqueada 15 minutos.');
}

function cambiarClave(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  var guardada = claveGuardada(s.email);
  if (!guardada || !claveCorrecta(s.email, String(req.actual || ''), guardada)) {
    fallo('CLAVE_INCORRECTA', 'La contraseña actual no es correcta.');
  }
  validarComplejidad(req.nueva);
  fijarClave(s.email, String(req.nueva));
  // Las sesiones abiertas en otros equipos dejan de valer; este equipo sigue con una sesión nueva
  invalidarSesiones(s.email);
  cerrarSesion(req.token);
  return { ok: true, token: crearSesion(s.email) };
}

function restablecerClave(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 20000);
  try {
    return restablecerClaveBloqueado(req);
  } finally {
    lock.releaseLock();
  }
}

function restablecerClaveBloqueado(req) {
  var db = leerDb(true);
  var s = sesion(req.token, db);
  if (!s.admin) fallo('PROHIBIDO', 'Solo Jefatura o Convivencia pueden restablecer contraseñas.');
  var email = norm(req.email);
  if (!buscarProfesor(db, email)) fallo('NO_REGISTRADO', 'Ese docente no está en el profesorado.');
  propiedades().deleteProperty('CLAVE_' + email);
  invalidarSesiones(email);
  CacheService.getScriptCache().remove('FALLOS_' + email);
  if (claveAntigua(db, email)) {
    borrarClaveAntigua(db, email);
    escribirDb(db);
  }
  var codigo = crearCodigoPrimerAcceso(email);
  registrarAuditoria(db, s.email, 'Docente/' + email, 'Contraseña restablecida y código de primer acceso creado: el docente fijará una nueva en su próximo acceso.');
  return { ok: true, codigo: codigo, dias: DIAS_CODIGO };
}

function estadoClaves(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  if (!s.admin) fallo('PROHIBIDO', 'Sin permiso.');
  var estado = {};
  (db.profesores || []).forEach(function (p) { if (p && p.email) estado[norm(p.email)] = tieneClave(db, p.email); });
  return { ok: true, estado: estado };
}

function registrarAuditoria(db, email, entidad, detalles) {
  db.audit_logs.unshift({ id_log: 'log-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1e6),
    timestamp: new Date().toISOString(), usuario_email: email, accion: 'ACTUALIZACION_SISTEMA',
    entidad: entidad, detalles: detalles, hash_integridad: '' });
  db.audit_logs = db.audit_logs.slice(0, 300);
  escribirDb(db);
}

// ------------------------------------------------------------------ Lectura

function sinCredenciales(db) {
  var copia = JSON.parse(JSON.stringify(db));
  delete copia.credenciales_profesores;
  delete copia.credenciales_v1_alternativas;
  delete copia.reset_credenciales_emails;
  copia.profesores = (copia.profesores || []).map(function (p) { delete p.password_hash; return p; });
  return copia;
}

var CAMPOS_PARTE_AJENO = ['id_sancion', 'numero_expediente', 'timestamp', 'fecha', 'hora_incidente', 'tramo_horario',
  'id_alumno', 'id_profesor', 'nombre_profesor', 'codigo_infraccion', 'tipo_conducta', 'puntos_restados',
  'derivado_pac', 'estado_pac', 'estado_tramitacion', 'ubicacion', 'materia'];

function soloCampos(obj, campos) {
  var r = {};
  campos.forEach(function (c) { if (obj[c] !== undefined) r[c] = obj[c]; });
  return r;
}

/** Campos en los que b difiere de a (sin contar el Aula PAC ni la hora de envío). */
function soloCamposDistintos(a, b) {
  var r = {};
  Object.keys(b || {}).forEach(function (k) {
    if (CAMPOS_PAC.indexOf(k) >= 0 || k === 'timestamp' || k === 'nombre_profesor') return;
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) r[k] = true;
  });
  return r;
}

function esAutor(s, prof) {
  return !!s && !!prof && !!prof.id_profesor && !!s.id_profesor && (s.id_profesor === prof.id_profesor);
}

// Datos de cada alumno/a que recibe cualquier docente (los de su tutoría los recibe completos)
var CAMPOS_ALUMNO_DOCENTE = ['id_alumno', 'nie', 'nombre', 'apellidos', 'grupo', 'puntos_actuales', 'estado',
  'historial_sanciones_count', 'fecha_baja'];

function vistaDocente(db, prof) {
  var todo = sinCredenciales(db);
  // Solo las listas que necesita la app; nada más de la base de datos (configuración, informes...)
  var d = {};
  ['profesores', 'alumnos', 'sanciones', 'compensaciones', 'expedientes_sancion', 'deleted_sanciones',
   'deleted_alumnos', 'deleted_profesores', 'deleted_expedientes'].forEach(function (k) {
    d[k] = Array.isArray(todo[k]) ? todo[k] : [];
  });
  d.timestamp = todo.timestamp;
  // Tutoría: el tutor ve completo todo lo de su grupo (partes, medidas y teléfonos de las familias)
  var grupoTutoria = prof.tutor_de_grupo || '';
  var deMiTutoria = {};
  if (grupoTutoria) {
    d.alumnos.forEach(function (a) { if (a && a.grupo === grupoTutoria) deMiTutoria[a.id_alumno] = true; });
  }
  d.profesores = d.profesores.map(function (p) {
    var c = perfilPublico(p);
    if (norm(p.email) !== norm(prof.email)) delete c.motivo_baja;   // el motivo de la baja de otros no
    return c;
  });
  d.alumnos = d.alumnos.map(function (a) {
    if (deMiTutoria[a.id_alumno]) return a;
    var c = soloCampos(a, CAMPOS_ALUMNO_DOCENTE);
    c.telefono_tutor = ''; c.nombre_tutor = '';
    return c;
  });
  // Aula PAC: el profesorado de guardia ve completos los partes derivados HOY (es lo que muestra
  // la pantalla del Aula PAC); los de días anteriores, como cualquier parte ajeno
  var hoy = Utilities.formatDate(new Date(), 'Europe/Madrid', 'yyyy-MM-dd');
  d.sanciones = d.sanciones.map(function (s) {
    if (esAutor(s, prof) || deMiTutoria[s.id_alumno]) return s;
    if (s.derivado_pac && s.fecha === hoy) {
      var c = JSON.parse(JSON.stringify(s));
      delete c.observaciones_tramitacion; delete c.fecha_comunicacion_familia;
      return c;
    }
    var m = soloCampos(s, CAMPOS_PARTE_AJENO);
    m.descripcion_hechos = '';
    return m;
  });
  d.compensaciones = d.compensaciones.map(function (c) {
    if (deMiTutoria[c.id_alumno]) return c;
    return soloCampos(c, ['id_compensacion', 'timestamp', 'id_alumno', 'puntos_recuperados', 'fecha_completada']);
  });
  // Expedientes de sanción: completos los del alumnado de su tutoría. Del resto, solo lo imprescindible:
  // la apertura de los que devuelven los 10 puntos (para que su app calcule bien el carnet) y, si el alumno
  // está hoy en el aula PAC por sanción, sus fechas y tareas (para el profesorado de guardia). 05/12/2026.
  var asistencia = todo.asistencia_aula_pac || {};
  d.asistencia_aula_pac = {};
  d.expedientes_sancion = (d.expedientes_sancion || []).map(function (e) {
    if (!e || !e.id_expediente) return null;
    var enAula = enAulaPACElDia(e, hoy);
    if (enAula && asistencia[e.id_expediente]) d.asistencia_aula_pac[e.id_expediente] = asistencia[e.id_expediente];
    if (deMiTutoria[e.id_alumno]) return e;
    if (!enAula && !e.recupera_puntos) return null;
    var c = soloCampos(e, ['id_expediente', 'id_alumno', 'fecha_creacion', 'timestamp', 'recupera_puntos', 'completado']);
    c.tramites = {};
    if (enAula) {
      ['fecha_desde', 'fecha_hasta', 'modalidad', 'tramos', 'tareas_pac'].forEach(function (k) { if (e[k] !== undefined) c[k] = e[k]; });
    }
    return c;
  }).filter(function (e) { return !!e; });
  d.audit_logs = [];
  return d;
}

function leer(req) {
  var db = leerDb();
  var s = sesion(req.token, db);
  // Lectura incremental: si el cliente ya tiene esta versión, no se reenvía nada
  if (req.desde && db.timestamp && req.desde === db.timestamp) {
    return { ok: true, sinCambios: true, timestamp: db.timestamp };
  }
  return { ok: true, admin: s.admin, usuario: perfilPublico(s.prof), data: datosParaApp(db, s.prof) };
}

/** Datos que recibe la app de convivencia (al entrar y en cada lectura), con el curso escolar del servidor. */
function datosParaApp(db, prof) {
  var data = esAdmin(prof) ? sinCredenciales(db) : vistaDocente(db, prof);
  data.curso_actual = cursoActual(db);
  if (!esAdmin(prof)) delete data.cursos_archivados;
  data.grupos_centro = db.grupos_centro || null;   // Panel → Grupos (null = los de siempre)
  data.normas_centro = db.normas_centro || null;   // Panel → Horario y normas (null = las de siempre)
  data.modulos_centro = estadoModulos();             // Panel → Módulos
  // Su horario (con las horas prestadas si es sustituto), para proponer el grupo con el que está en cada momento
  var yo = norm(prof.email);
  data.mi_horario = horariosEfectivos(db).filter(function (f) {
    return norm(f[0]) === yo && String(f[4] || '').indexOf('GUARDIA') !== 0 && !esGrupoPropio(f[4]);
  }).map(function (f) { return [f[1], f[2], f[3], f[4]]; });
  return data;
}

// ------------------------------------------------------------------ Guardado

function unirTombstones(a, b) {
  var m = {};
  (a || []).forEach(function (x) { if (x) m[x] = true; });
  (b || []).forEach(function (x) { if (x) m[x] = true; });
  return Object.keys(m);
}

function guardar(req) {
  var lock = LockService.getScriptLock();
  esperarTurno(lock, 25000);
  try {
    var db = leerDb(true);
    var s = sesion(req.token, db);
    // Tras un cambio de curso, un dispositivo con los datos del curso anterior no puede guardar
    // (volvería a subir los partes ya archivados): recarga y empieza con el curso nuevo
    if (db.fecha_cambio_curso && String((req.data || {}).curso_actual || '') !== cursoActual(db)) {
      fallo('CURSO_CAMBIADO', 'Ha empezado el curso ' + cursoActual(db) + '. Recargue la página para trabajar con el curso nuevo.');
    }
    var entrada = asegurarListas(req.data || {});
    delete entrada.curso_actual;
    var avisos = [];
    var resultado = s.admin ? fusionAdmin(db, entrada) : fusionDocente(db, entrada, s, avisos);
    escribirDb(resultado);
    return { ok: true, timestamp: resultado.timestamp, avisos: avisos };
  } finally {
    lock.releaseLock();
  }
}

/** Jefatura/Convivencia: lo que envía es la referencia, sin perder lo que otros hayan guardado. */
// Datos que solo gestiona el servidor: nunca se toman de lo que envía la app
var CLAVES_SERVIDOR = ['credenciales_profesores', 'credenciales_v1_alternativas', 'reset_credenciales_emails',
  'migracion_v2', 'saldos_antes_v2', 'horarios', 'permisos_intranet', 'horarios_pendientes', 'sustituciones',
  'curso_actual', 'cursos_archivados', 'fecha_cambio_curso', 'mi_horario', 'equivalencias_grupos', 'correspondencia_docentes',
  'asistencia_aula_pac', 'cuadrante_guardias', 'grupos_centro', 'normas_centro'];

/**
 * Lista de lo que la app dice haber cambiado (entrada.cambios). Si existe, de lo demás se conserva
 * la versión del servidor: así un dispositivo con datos de hace unos segundos no deshace lo que
 * otro acaba de guardar. Sin esa lista (app antigua) se toma todo lo enviado, como antes.
 */
function listaCambios(entrada, clave) {
  if (!entrada.cambios || !Array.isArray(entrada.cambios[clave])) return null;
  var m = {};
  entrada.cambios[clave].forEach(function (x) { if (x) { m[x] = true; m[norm(x)] = true; } });
  return m;
}

function fusionAdmin(actual, entrada) {
  var r = entrada;
  var cambiosSanciones = listaCambios(entrada, 'sanciones');
  var cambiosAlumnos = listaCambios(entrada, 'alumnos');
  var cambiosProfesores = listaCambios(entrada, 'profesores');
  var cambiosCompensaciones = listaCambios(entrada, 'compensaciones');
  delete r.cambios;
  // Lo que la app no conoce (otras claves de la base de datos) se conserva tal cual
  for (var k in actual) { if (r[k] === undefined) r[k] = actual[k]; }
  CLAVES_SERVIDOR.forEach(function (k) {
    if (actual[k] !== undefined) r[k] = actual[k]; else delete r[k];
  });
  // Versión del servidor de lo que NO ha cambiado en este dispositivo
  var conservar = function (lista, mapaActual, idDe, cambios) {
    if (!cambios) return lista;
    return lista.map(function (x) {
      if (!x) return x;
      var id = idDe(x);
      if (!cambios[id] && mapaActual[id]) return mapaActual[id];
      return x;
    });
  };
  var indice = function (lista, idDe) {
    var m = {};
    (lista || []).forEach(function (x) { if (x && idDe(x)) m[idDe(x)] = x; });
    return m;
  };
  var idS = function (x) { return x.id_sancion; };
  var idA = function (x) { return x.id_alumno; };
  var idP = function (x) { return norm(x.email); };
  var idC = function (x) { return x.id_compensacion; };
  r.sanciones = conservar(r.sanciones, indice(actual.sanciones, idS), idS, cambiosSanciones);
  r.alumnos = conservar(r.alumnos, indice(actual.alumnos, idA), idA, cambiosAlumnos);
  r.profesores = conservar(r.profesores, indice(actual.profesores, idP), idP, cambiosProfesores);
  r.compensaciones = conservar(r.compensaciones, indice(actual.compensaciones, idC), idC, cambiosCompensaciones);
  r.deleted_sanciones = unirTombstones(actual.deleted_sanciones, entrada.deleted_sanciones);
  r.deleted_alumnos = unirTombstones(actual.deleted_alumnos, entrada.deleted_alumnos);
  r.deleted_profesores = unirTombstones(actual.deleted_profesores, entrada.deleted_profesores);

  var activasEntrada = {};
  r.sanciones.forEach(function (x) {
    // Un parte que llega activo deja de estar borrado solo si este dispositivo lo ha recuperado
    // (si no, sería una copia antigua de un parte que otro acaba de borrar)
    if (x && x.id_sancion && (!cambiosSanciones || cambiosSanciones[x.id_sancion])) activasEntrada[x.id_sancion] = true;
  });
  // Un parte que llega activo no se considera borrado (restaurado)
  r.deleted_sanciones = r.deleted_sanciones.filter(function (id) { return !activasEntrada[id]; });
  var borradas = {};
  r.deleted_sanciones.forEach(function (id) { borradas[id] = true; });
  r.sanciones = r.sanciones.filter(function (x) { return x && x.id_sancion && !borradas[x.id_sancion]; });
  var enEntrada = {};
  r.sanciones.forEach(function (x) { enEntrada[x.id_sancion] = true; });
  actual.sanciones.forEach(function (x) {
    if (x && x.id_sancion && !enEntrada[x.id_sancion] && !borradas[x.id_sancion]) r.sanciones.push(x);
  });

  var comps = {};
  r.compensaciones.forEach(function (c) { if (c && c.id_compensacion) comps[c.id_compensacion] = true; });
  actual.compensaciones.forEach(function (c) { if (c && c.id_compensacion && !comps[c.id_compensacion]) r.compensaciones.push(c); });

  var profBorr = {};
  r.deleted_profesores.forEach(function (x) { profBorr[norm(x)] = true; profBorr[x] = true; });
  var profIds = {}, profEmails = {};
  r.profesores.forEach(function (p) { if (p) { profIds[p.id_profesor] = true; profEmails[norm(p.email)] = true; } });
  actual.profesores.forEach(function (p) {
    if (p && !profBorr[p.id_profesor] && !profBorr[norm(p.email)] && !profIds[p.id_profesor] && !profEmails[norm(p.email)]) r.profesores.push(p);
  });

  var almBorr = {};
  r.deleted_alumnos.forEach(function (x) { almBorr[x] = true; });
  var almIds = {};
  r.alumnos.forEach(function (a) { if (a && a.id_alumno) almIds[a.id_alumno] = true; });
  actual.alumnos.forEach(function (a) { if (a && a.id_alumno && !almBorr[a.id_alumno] && !almIds[a.id_alumno]) r.alumnos.push(a); });
  r.alumnos = r.alumnos.filter(function (a) { return a && !almBorr[a.id_alumno]; });

  // Expedientes de sanción: gana la versión modificada más recientemente; se respetan los borrados
  r.deleted_expedientes = unirTombstones(actual.deleted_expedientes, entrada.deleted_expedientes);
  var expBorr = {};
  r.deleted_expedientes.forEach(function (id) { expBorr[id] = true; });
  var expMapa = {};
  actual.expedientes_sancion.forEach(function (e) { if (e && e.id_expediente) expMapa[e.id_expediente] = e; });
  r.expedientes_sancion.forEach(function (e) {
    if (!e || !e.id_expediente) return;
    var previo = expMapa[e.id_expediente];
    if (!previo || String(e.timestamp || '') >= String(previo.timestamp || '')) expMapa[e.id_expediente] = e;
  });
  r.expedientes_sancion = Object.keys(expMapa)
    .filter(function (id) { return !expBorr[id]; })
    .map(function (id) { return expMapa[id]; });

  var logs = {};
  r.audit_logs.forEach(function (l) { if (l && l.id_log) logs[l.id_log] = true; });
  actual.audit_logs.forEach(function (l) { if (l && l.id_log && !logs[l.id_log]) r.audit_logs.push(l); });
  r.audit_logs.sort(function (a, b) { return String(b.timestamp).localeCompare(String(a.timestamp)); });
  r.audit_logs = r.audit_logs.slice(0, 300);
  return r;
}

var CAMPOS_PAC = ['estado_pac', 'profesor_pac_receptor', 'hora_llegada_pac'];

/**
 * El docente puede cambiar en su perfil su nombre, apellidos, departamento y tutoría.
 * La tutoría solo si el grupo no tiene ya otro tutor activo; queda anotado que la asignó él.
 */
function actualizarPerfilPropio(r, entrada, s, avisos) {
  var cambiosProf = listaCambios(entrada, 'profesores');
  if (cambiosProf && !cambiosProf[s.email]) return;   // no ha tocado su perfil en este envío
  var propio = null;
  (entrada.profesores || []).forEach(function (p) { if (p && norm(p.email) === s.email) propio = p; });
  if (!propio) return;
  var mio = null;
  r.profesores.forEach(function (p) { if (p && norm(p.email) === s.email) mio = p; });
  if (!mio) return;

  ['nombre', 'apellidos', 'departamento'].forEach(function (c) {
    if (typeof propio[c] === 'string' && propio[c].trim()) mio[c] = propio[c].trim();
  });

  var nueva = propio.tutor_de_grupo || '';
  var anterior = mio.tutor_de_grupo || '';
  if (nueva === anterior) return;
  if (nueva) {
    var ocupado = null;
    r.profesores.forEach(function (p) {
      if (p && norm(p.email) !== s.email && p.estado !== 'INACTIVO' && p.tutor_de_grupo === nueva) ocupado = p;
    });
    if (ocupado) {
      avisos.push('El grupo ya tiene tutor/a (' + (ocupado.nombre || '') + ' ' + (ocupado.apellidos || '') + '). Pídaselo a Jefatura.');
      return;
    }
    mio.tutor_de_grupo = nueva;
    mio.tutoria_asignada_por = 'DOCENTE';
  } else {
    delete mio.tutor_de_grupo;
    delete mio.tutoria_asignada_por;
  }
  r.audit_logs.unshift({ id_log: 'log-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1e6),
    timestamp: new Date().toISOString(), usuario_email: s.email, accion: 'ACTUALIZACION_SISTEMA',
    entidad: 'Docente/Tutoria', detalles: 'Tutoría cambiada por el propio docente: ' + (anterior || 'ninguna') + ' -> ' + (nueva || 'ninguna'),
    hash_integridad: '' });
}

// Lo que anota Jefatura en un parte: el autor nunca lo cambia (aunque su pantalla tenga una copia antigua)
var CAMPOS_JEFATURA = ['estado_tramitacion', 'observaciones_tramitacion', 'fecha_comunicacion_familia', 'numero_expediente'];
var MAX_TEXTO_PARTE = 20000;   // caracteres de un parte (los hechos de un parte normal ocupan unos cientos)

/** Un parte está tramitado cuando Jefatura ha hecho algo con él: desde entonces solo lo cambia Jefatura (29/11/2026). */
function parteTramitado(x) {
  return !!x && ((x.estado_tramitacion && x.estado_tramitacion !== 'PENDIENTE_NOTIFICACION') ||
    !!String(x.observaciones_tramitacion || '').trim() || !!x.fecha_comunicacion_familia);
}

/** Comprueba un parte que envía un docente. Devuelve el motivo si no es válido ('' si lo es). */
function motivoParteNoValido(x, alumnosPorId) {
  if (!alumnosPorId[x.id_alumno]) return 'el alumno o alumna no está en la lista del centro';
  var p = Number(x.puntos_restados);
  if (x.puntos_restados === undefined || x.puntos_restados === null || isNaN(p) || p < 0 || p > 10) return 'los puntos deben estar entre 0 y 10';
  if (JSON.stringify(x).length > MAX_TEXTO_PARTE) return 'el texto es demasiado largo (máximo unas 15.000 letras)';
  return '';
}

function anotarDocente(r, s, entidad, detalles) {
  r.audit_logs.unshift({ id_log: 'log-' + new Date().getTime() + '-' + Math.floor(Math.random() * 1e6),
    timestamp: new Date().toISOString(), usuario_email: s.email, accion: 'ACTUALIZACION_SISTEMA',
    entidad: entidad, detalles: detalles, hash_integridad: '' });
}

/**
 * Profesorado sin privilegios: solo sus partes, el estado del Aula PAC y su propio registro de auditoría.
 * Sus partes los puede corregir o borrar mientras Jefatura no los haya tramitado; nunca cambia lo que anota Jefatura.
 */
function fusionDocente(actual, entrada, s, avisos) {
  var r = actual;
  avisos = avisos || [];
  actualizarPerfilPropio(r, entrada, s, avisos);
  var porId = {};
  r.sanciones.forEach(function (x, i) { if (x && x.id_sancion) porId[x.id_sancion] = i; });
  var yaBorradas = {};
  r.deleted_sanciones.forEach(function (id) { yaBorradas[id] = true; });
  var alumnosPorId = {};
  r.alumnos.forEach(function (a) { if (a && a.id_alumno) alumnosPorId[a.id_alumno] = true; });

  var cambios = listaCambios(entrada, 'sanciones');
  var nombrePropio = ((s.prof.nombre || '') + ' ' + (s.prof.apellidos || '')).trim();
  entrada.sanciones.forEach(function (x) {
    if (!x || !x.id_sancion || yaBorradas[x.id_sancion]) return;
    var i = porId[x.id_sancion];
    if (i === undefined) {
      // Parte nuevo: solo si lo firma el propio docente (y con su nombre real), con datos válidos y sin tramitar
      if (!esAutor(x, s.prof)) return;
      var motivo = motivoParteNoValido(x, alumnosPorId);
      if (motivo) { avisos.push('No se ha guardado un parte: ' + motivo + '.'); return; }
      if (nombrePropio) x.nombre_profesor = nombrePropio;
      x.puntos_restados = Number(x.puntos_restados);
      x.estado_tramitacion = 'PENDIENTE_NOTIFICACION';
      delete x.observaciones_tramitacion; delete x.fecha_comunicacion_familia;
      r.sanciones.push(x); porId[x.id_sancion] = r.sanciones.length - 1;
      return;
    }
    // Un parte existente que este dispositivo no ha tocado no se modifica (evita deshacer cambios ajenos)
    if (cambios && !cambios[x.id_sancion]) return;
    var existente = r.sanciones[i];
    if (esAutor(existente, s.prof) && esAutor(x, s.prof)) {
      if (parteTramitado(existente)) {
        // Ya tramitado: el autor solo puede atender el Aula PAC, como cualquiera
        if (existente.derivado_pac) CAMPOS_PAC.forEach(function (c) { if (x[c] !== undefined) existente[c] = x[c]; });
        if (JSON.stringify(soloCamposDistintos(existente, x)) !== '{}') {
          avisos.push('Jefatura ya ha tramitado ese parte: solo Jefatura puede modificarlo.');
        }
        return;
      }
      var motivo2 = motivoParteNoValido(x, alumnosPorId);
      if (motivo2) { avisos.push('No se ha guardado el cambio del parte: ' + motivo2 + '.'); return; }
      CAMPOS_JEFATURA.forEach(function (c) { if (existente[c] !== undefined) x[c] = existente[c]; else delete x[c]; });
      if (nombrePropio) x.nombre_profesor = nombrePropio;
      x.puntos_restados = Number(x.puntos_restados);
      r.sanciones[i] = x; // su propio parte, aún sin tramitar: puede corregirlo
    } else if (existente.derivado_pac) {
      CAMPOS_PAC.forEach(function (c) { if (x[c] !== undefined) existente[c] = x[c]; });
    }
  });

  // Borrados: solo de sus propios partes y mientras no estén tramitados; queda anotado quién lo borró
  (entrada.deleted_sanciones || []).forEach(function (id) {
    var i = porId[id];
    if (i === undefined || yaBorradas[id] || !esAutor(r.sanciones[i], s.prof)) return;
    if (parteTramitado(r.sanciones[i])) {
      avisos.push('Jefatura ya ha tramitado ese parte: solo Jefatura puede borrarlo.');
      return;
    }
    r.deleted_sanciones.push(id);
    yaBorradas[id] = true;
    var b = r.sanciones[i];
    anotarDocente(r, s, 'Parte/' + id, 'Parte borrado por su autor/a (' + (b.fecha || '') + ', alumno ' + (b.id_alumno || '') + ', ' +
      (b.puntos_restados || 0) + ' puntos).');
  });
  r.sanciones = r.sanciones.filter(function (x) { return x && !yaBorradas[x.id_sancion]; });

  var logs = {};
  r.audit_logs.forEach(function (l) { if (l && l.id_log) logs[l.id_log] = true; });
  entrada.audit_logs.forEach(function (l) {
    if (l && l.id_log && !logs[l.id_log] && norm(l.usuario_email) === s.email) r.audit_logs.unshift(l);
  });
  r.audit_logs = r.audit_logs.slice(0, 300);
  return r;
}
`;

/** Código del servidor listo para pegar en script.google.com, configurado para el entorno actual. */
export function generarServidorAppsScript(): string {
  return PLANTILLA
    .split('__CARPETA_ID__').join(CARPETA_DRIVE_ID)
    .split('__ARCHIVO_DB__').join(ARCHIVO_DB_DRIVE)
    .split('__ADMIN_INICIAL__').join(ADMIN_INICIAL)
    .split('__ENTORNO__').join(ES_ENTORNO_PRUEBAS ? 'PRUEBAS (datos ficticios)' : 'PRODUCCIÓN')
    .split('__PERMITIR_BD_NUEVA__').join(ES_ENTORNO_PRUEBAS ? 'true' : 'false')
    .split('__ES_PRUEBAS__').join(ES_ENTORNO_PRUEBAS ? 'true' : 'false')
    .split('__SALIDAS_ACTIVO__').join(ES_ENTORNO_PRUEBAS || SALIDAS_EN_EL_CENTRO ? 'true' : 'false')
    .split('__GUARDIAS_ACTIVO__').join(ES_ENTORNO_PRUEBAS || GUARDIAS_EN_EL_CENTRO ? 'true' : 'false')
    .split('__URL_APP__').join(URL_APP);
}
