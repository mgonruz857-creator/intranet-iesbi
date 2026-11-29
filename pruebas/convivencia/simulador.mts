// Simulador mínimo de Google Apps Script para ejecutar el servidor en Node
import vm from 'vm';
import crypto from 'crypto';
import { ARCHIVO_DB_DRIVE } from '../../src/modulos/convivencia/config/entorno.ts';

/**
 * archivos: 'DB' es el archivo principal; el resto por su nombre (copias de seguridad...).
 * fechas: fecha de modificación de cada archivo (cambia con setContent o con tocarExterno()).
 * Se puede compartir "drive" entre dos servidores (p. ej. el v1 y el v2 a la vez).
 */
export function crearServidor(codigo: string, archivoInicial?: any, opciones?: { drive?: any; esperaLock?: () => void; codigosAutomaticos?: boolean; extra?: Record<string, any> | ((ctx: any) => Record<string, any>) }) {
  const drive = opciones?.drive || { archivos: {} as Record<string, string>, fechas: {} as Record<string, number>, reloj: 1 };
  const archivos = drive.archivos;
  if (archivoInicial) { archivos['DB'] = JSON.stringify(archivoInicial); drive.fechas['DB'] = drive.reloj++; }
  const clave = (n: string) => (n === ARCHIVO_DB_DRIVE ? 'DB' : n);
  // Varios archivos con el nombre principal: 'DB', 'DB#2', 'DB#3'...
  const delPrincipal = () => Object.keys(archivos).filter(k => k === 'DB' || k.startsWith('DB#'));
  const archivo = (k: string) => ({
    getId: () => 'id-' + k,
    getName: () => (k === 'DB' ? ARCHIVO_DB_DRIVE : k),
    setName: (n: string) => { archivos[n] = archivos[k]; drive.fechas[n] = drive.fechas[k]; delete archivos[k]; delete drive.fechas[k]; k = n; },
    getBlob: () => ({ getDataAsString: () => archivos[k], getBytes: () => Array.from(Buffer.from(archivos[k], 'utf8')).map(b => b > 127 ? b - 256 : b) }),
    setContent: (t: string) => { if (drive.fallosEscritura > 0) { drive.fallosEscritura--; t = ''; } archivos[k] = t; drive.fechas[k] = drive.reloj++; },
    getLastUpdated: () => new Date(drive.fechas[k] || 0),
    getSize: () => Buffer.byteLength(archivos[k] || '', 'utf8'),
    getMimeType: () => 'text/plain',
    setTrashed: (v: boolean) => { if (v) { (drive.papelera = drive.papelera || {})[k] = archivos[k]; delete archivos[k]; delete drive.fechas[k]; } },
  });
  // Carpetas: la principal ('') y subcarpetas, guardadas como prefijo 'NOMBRE/' en las claves
  const carpeta = (pre: string): any => ({
    getFiles: () => { const l = Object.keys(archivos).filter(k => pre ? k.startsWith(pre) : !k.includes('/')).map(archivo); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; },
    getFilesByName: (n: string) => { const k = pre ? pre + n : clave(n); const ks = k === 'DB' ? delPrincipal() : (archivos[k] !== undefined ? [k] : []); const l = ks.map(archivo); let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; },
    createFile: (n: string, t: string) => { let k = pre ? pre + n : clave(n); if (k === 'DB' && archivos['DB'] !== undefined) k = 'DB#' + (delPrincipal().length + 1); archivos[k] = t; drive.fechas[k] = drive.reloj++; return archivo(k); },
    getFoldersByName: (n: string) => { const existe = (drive.carpetas || []).includes(pre + n + '/'); let usado = false; return { hasNext: () => existe && !usado, next: () => { usado = true; return carpeta(pre + n + '/'); } }; },
    createFolder: (n: string) => { (drive.carpetas = drive.carpetas || []).push(pre + n + '/'); return carpeta(pre + n + '/'); },
  });
  const cache = new Map<string, string>(); const props = new Map<string, string>();
  let llamadasCifrado = 0;
  let lockOcupado = false;
  const ctx: any = {
    JSON, Math, Date, String, Array, Object, parseInt, Number, Error, isNaN, console: { error() {}, log() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t: string) => ({ setMimeType: () => ({ texto: t }) }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache.has(k) ? cache.get(k)! : null, put: (k: string, v: string) => { cache.set(k, v) }, remove: (k: string) => { cache.delete(k) }, removeAll: (ks: string[]) => { ks.forEach(k => cache.delete(k)) },
      getAll: (ks: string[]) => { const r: any = {}; ks.forEach(k => { if (cache.has(k)) r[k] = cache.get(k) }); return r; }, putAll: (o: any) => { for (const k in o) cache.set(k, o[k]) } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => { props.set(k, v) }, deleteProperty: (k: string) => { props.delete(k) },
      getProperties: () => Object.fromEntries(props), setProperties: (o: Record<string, string>) => { for (const k in o) props.set(k, o[k]) } }) },
    LockService: { getScriptLock: () => ({
      waitLock: () => { if (lockOcupado) throw new Error('Bloqueo anidado o simultáneo en el simulador'); lockOcupado = true; opciones?.esperaLock?.(); },
      tryLock: () => { if (lockOcupado) throw new Error('Bloqueo anidado o simultáneo en el simulador'); lockOcupado = true; opciones?.esperaLock?.(); return true; },
      releaseLock: () => { lockOcupado = false; } }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_a: string, t: any) => (llamadasCifrado++, 0) || Array.from(crypto.createHash('sha256').update(typeof t === 'string' ? Buffer.from(t, 'utf8') : Buffer.from(t.map((b: number) => b & 255))).digest()).map(b => b > 127 ? b - 256 : b),
      computeHmacSha256Signature: (v: string, k: string) => (llamadasCifrado++, 0) || Array.from(crypto.createHmac('sha256', Buffer.from(k, 'utf8')).update(v, 'utf8').digest()).map(b => b > 127 ? b - 256 : b),
      base64Encode: (bytes: number[]) => Buffer.from(bytes.map(b => b & 255)).toString('base64'),
      formatDate: (d: Date, _z: string, f: string) => f === 'Z' ? (() => { const o = Math.round((new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Madrid' })).getTime() - new Date(d.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 60000); return '+' + String(Math.floor(o / 60)).padStart(2, '0') + String(o % 60).padStart(2, '0'); })() : f === 'yyyy-MM-dd' ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d) : d.toISOString().slice(0, 16).replace('T', '_').replace(':', '-') },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    DriveApp: {
      getFileById: (id: string) => { const k = id.replace(/^id-/, ''); if (archivos[k] === undefined) throw new Error('No existe'); return archivo(k); },
      getFolderById: () => carpeta('') },
    Logger: { log: (m: any) => { (drive.logs = drive.logs || []).push(String(m)); } },
  };
  const extra = opciones?.extra;
  Object.assign(ctx, typeof extra === 'function' ? extra(ctx) : extra || {});
  vm.createContext(ctx); vm.runInContext(codigo, ctx);
  // Primer acceso con código (29/11/2026): las pruebas antiguas entran sin él; el simulador hace de Jefatura y lo pone
  // solo, salvo con { codigosAutomaticos: false } (la prueba primer_acceso comprueba el código de verdad).
  const post = (obj: any) => {
    if (opciones?.codigosAutomaticos !== false && obj && obj.accion === 'login' && !obj.codigo && obj.email
        && typeof ctx.crearCodigoPrimerAcceso === 'function') {
      const e = String(obj.email).toLowerCase().trim();
      if (!props.get('CLAVE_' + e)) obj = { ...obj, codigo: ctx.codigoPrimerAcceso(e) || ctx.crearCodigoPrimerAcceso(e) };
    }
    return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(obj) } }).texto);
  };
  /** Simula que alguien (otra versión de la app) modifica el archivo por fuera de este servidor. */
  const tocarExterno = (db: any) => { archivos['DB'] = JSON.stringify(db); drive.fechas['DB'] = drive.reloj++; };
  return { post, archivos, props, cache, ctx, drive, tocarExterno, cifrados: () => llamadasCifrado };
}
