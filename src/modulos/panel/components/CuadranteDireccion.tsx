import { useMemo, useState } from 'react';
import { FileSpreadsheet, Save, Trash2, X } from 'lucide-react';
import { llamarApi, type FilaHorario } from '../api';
import { emparejarNombre, leerCuadranteDireccion, type TipoCuadrante, type TrimestreCuadrante } from '../../../nucleo/seneca/cuadranteDireccion';

/** Lo que guarda el servidor central (db.cuadrante_guardias). */
export interface CuadranteGuardado {
  archivo: string;
  guardado: string;
  por: string;
  trimestres: { nombre: string; desde: string; filas: [string, number, string, string, TipoCuadrante][] }[];
  sinDocente: string[];
}

interface Props {
  docentes: { email: string; nombre: string; apellidos: string }[];
  horarios: FilaHorario[];
  correspondencias: Record<string, string>;
  guardado: CuadranteGuardado | null;
  avisar: (texto: string, error?: boolean) => void;
  alGuardar: () => void;
}

const DIA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
const hoy = () => new Date().toLocaleDateString('sv-SE');
const fechaBonita = (f: string) => (f ? f.split('-').reverse().join('/') : '');
const nombreLimpio = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Fechas de inicio propuestas para el curso de hoy (se pueden cambiar antes de guardar). */
function fechasPropuestas(): Record<number, string> {
  const d = new Date();
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return { 1: `${y}-09-15`, 2: `${y + 1}-01-08`, 3: `${y + 1}-04-05` };
}

/** Trimestre que vale en una fecha: el último que ha empezado (o el primero). Igual que el servidor de Guardias. */
export function trimestreEn<T extends { desde: string }>(lista: T[], fecha: string): T | null {
  let elegido: T | null = lista[0] || null;
  [...lista].sort((a, b) => a.desde.localeCompare(b.desde)).forEach((t) => { if (t.desde <= fecha) elegido = t; });
  return elegido;
}

/**
 * Cuadrante de guardias de Dirección (Excel con una hoja por trimestre, 09/12/2026). Manda sobre las guardias del PDF
 * de Séneca en el módulo de Guardias: las guardias en rojo no se hacen ese trimestre y las del aula PAC no cubren
 * ausencias. Las de recreo siguen saliendo del horario de Séneca.
 */
export default function CuadranteDireccion({ docentes, horarios, correspondencias, guardado, avisar, alGuardar }: Props) {
  const [archivo, setArchivo] = useState('');
  const [leido, setLeido] = useState<TrimestreCuadrante[] | null>(null);
  const [desde, setDesde] = useState<Record<number, string>>({});
  const [elegido, setElegido] = useState<Record<string, string>>({}); // clave del nombre → correo ('' = no es docente)
  const [ocupado, setOcupado] = useState(false);
  const [borrar, setBorrar] = useState(false);

  async function leer(f: File | undefined) {
    if (!f) return;
    setOcupado(true);
    try {
      const t = leerCuadranteDireccion(await f.arrayBuffer());
      setLeido(t);
      setArchivo(f.name);
      // Fechas: las ya guardadas (por orden) o las propuestas
      const prop = fechasPropuestas();
      const fechas: Record<number, string> = {};
      t.forEach((x, i) => { fechas[x.numero] = guardado?.trimestres[i]?.desde || prop[x.numero] || ''; });
      setDesde(fechas);
      setElegido({});
    } catch (e: any) {
      avisar('No se pudo leer el Excel: ' + (e && e.message || e), true);
    }
    setOcupado(false);
  }

  // Nombres distintos del Excel con sus formas y número de guardias
  const nombres = useMemo(() => {
    const m = new Map<string, { clave: string; formas: Set<string>; n: number }>();
    (leido || []).forEach((t) => t.celdas.forEach((c) => {
      const x = m.get(c.clave) || { clave: c.clave, formas: new Set<string>(), n: 0 };
      x.formas.add(c.nombre);
      x.n++;
      m.set(c.clave, x);
    }));
    return [...m.values()].map((x) => ({ ...x, formas: [...x.formas] })).sort((a, b) => a.formas[0].localeCompare(b.formas[0], 'es'));
  }, [leido]);

  const deAlta = useMemo(() => new Set(docentes.map((d) => d.email)), [docentes]);
  const automatico = useMemo(() => {
    const out: Record<string, string> = {};
    nombres.forEach((x) => {
      const recordado = x.formas.map((f) => correspondencias[nombreLimpio(f)]).find((e) => e && deAlta.has(e));
      out[x.clave] = recordado || x.formas.map((f) => emparejarNombre(f, docentes)).find(Boolean) || '';
    });
    return out;
  }, [nombres, correspondencias, docentes, deAlta]);
  const correoDe = (clave: string) => (clave in elegido ? elegido[clave] : automatico[clave] || '');
  const sinDocente = nombres.filter((x) => !correoDe(x.clave));
  const reconocidos = nombres.filter((x) => correoDe(x.clave));
  // Un mismo docente elegido para dos nombres distintos: suele ser un error (salvo erratas del propio Excel)
  const repetidos = useMemo(() => {
    const cuenta: Record<string, number> = {};
    nombres.forEach((x) => { const e = correoDe(x.clave); if (e) cuenta[e] = (cuenta[e] || 0) + 1; });
    return new Set(Object.keys(cuenta).filter((e) => cuenta[e] > 1));
  }, [nombres, elegido, automatico]); // eslint-disable-line react-hooks/exhaustive-deps

  const etiquetaDocente = (d: { nombre: string; apellidos: string }) => [d.apellidos, d.nombre].filter(Boolean).join(', ');
  const nombreDocente = (email: string) => { const d = docentes.find((x) => x.email === email); return d ? etiquetaDocente(d) : email; };
  const ordenados = useMemo(() => [...docentes].sort((a, b) => etiquetaDocente(a).localeCompare(etiquetaDocente(b), 'es')), [docentes]);

  // Comprobación con las guardias del horario de Séneca, en el trimestre de hoy (solo avisa)
  const comprobacion = useMemo(() => {
    if (!leido) return null;
    const t = trimestreEn(leido.map((x) => ({ ...x, desde: desde[x.numero] || '' })), hoy());
    if (!t) return null;
    const excel: Record<string, Set<string>> = {};
    t.celdas.forEach((c) => { const e = correoDe(c.clave); if (e) (excel[e] = excel[e] || new Set()).add(c.dia + '|' + c.desde); });
    const seneca: Record<string, Set<string>> = {};
    horarios.forEach((f) => { if (f[4] === 'GUARDIA') (seneca[String(f[0]).toLowerCase()] = seneca[String(f[0]).toLowerCase()] || new Set()).add(f[1] + '|' + f[2]); });
    const diferencias: { email: string; soloExcel: string[]; soloSeneca: string[] }[] = [];
    new Set([...Object.keys(excel), ...Object.keys(seneca)]).forEach((e) => {
      const a = excel[e] || new Set<string>(), b = seneca[e] || new Set<string>();
      const soloExcel = [...a].filter((k) => !b.has(k)).sort(), soloSeneca = [...b].filter((k) => !a.has(k)).sort();
      if (soloExcel.length || soloSeneca.length) diferencias.push({ email: e, soloExcel, soloSeneca });
    });
    diferencias.sort((x, y) => nombreDocente(x.email).localeCompare(nombreDocente(y.email), 'es'));
    return { trimestre: t, diferencias, hayHorario: Object.keys(seneca).length > 0 };
  }, [leido, desde, horarios, elegido, automatico]); // eslint-disable-line react-hooks/exhaustive-deps

  async function guardar() {
    if (!leido) return;
    if (leido.some((t) => !desde[t.numero])) { avisar('Escriba la fecha de inicio de cada trimestre.', true); return; }
    const trimestres = leido.map((t) => ({
      nombre: t.numero + 'º trimestre',
      desde: desde[t.numero],
      filas: t.celdas.filter((c) => correoDe(c.clave)).map((c) => [correoDe(c.clave), c.dia, c.desde, c.hasta, c.tipo]),
    }));
    const corr: Record<string, string> = {};
    nombres.forEach((x) => { const e = correoDe(x.clave); if (e) x.formas.forEach((f) => { corr[nombreLimpio(f)] = e; }); });
    setOcupado(true);
    const r = await llamarApi('guardarCuadranteGuardias', {
      archivo, trimestres, sinDocente: sinDocente.map((x) => x.formas[0]), correspondencias: corr,
    });
    setOcupado(false);
    if (!r.ok) { avisar(r.error || r.mensaje || 'No se ha podido guardar.', true); return; }
    avisar(`Cuadrante guardado: ${r.guardias} guardias en ${r.trimestres} trimestres.` + (sinDocente.length ? ` ${sinDocente.length} nombres quedan sin docente.` : ''));
    setLeido(null);
    alGuardar();
  }

  async function quitar() {
    setOcupado(true);
    const r = await llamarApi('guardarCuadranteGuardias', { borrar: true });
    setOcupado(false);
    setBorrar(false);
    if (!r.ok) { avisar(r.error || r.mensaje || 'No se ha podido quitar.', true); return; }
    avisar('Cuadrante quitado: Guardias vuelve a usar las guardias del horario de Séneca.');
    alGuardar();
  }

  const cuenta = (filas: { tipo?: string }[] | [string, number, string, string, TipoCuadrante][], tipo: TipoCuadrante) =>
    (filas as unknown[]).filter((f) => (Array.isArray(f) ? f[4] : (f as { tipo: string }).tipo) === tipo).length;
  const vigente = guardado ? trimestreEn(guardado.trimestres, hoy()) : null;

  const selector = (x: { clave: string; formas: string[] }) => (
    <select value={correoDe(x.clave)} onChange={(e) => setElegido({ ...elegido, [x.clave]: e.target.value })} disabled={ocupado}
      className={'rounded-lg border px-2 py-1 text-xs max-w-72 ' + (repetidos.has(correoDe(x.clave)) ? 'border-amber-400' : 'border-slate-200')}
      aria-label={'Docente para ' + x.formas[0]}>
      <option value="">— Sin docente (no se guarda) —</option>
      {ordenados.map((d) => <option key={d.email} value={d.email}>{etiquetaDocente(d)}</option>)}
    </select>
  );

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-sm">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-64">
          <h2 className="text-sm font-bold">Cuadrante de guardias de Dirección (Excel)</h2>
          <p className="text-xs text-slate-600">
            El Excel con una hoja por trimestre. Si está guardado, Guardias lo usa en lugar de las guardias del PDF de Séneca:
            cada día toma la hoja de su trimestre, las guardias <span className="text-red-700 font-semibold">en rojo</span> no
            se hacen ese trimestre y las del <strong>aula PAC</strong> no cubren ausencias. Las de recreo siguen saliendo del PDF.
          </p>
        </div>
        <label className={'inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ' + (ocupado ? 'bg-slate-200 text-slate-500' : 'bg-sky-700 text-white hover:bg-sky-800')}>
          <FileSpreadsheet className="w-4 h-4" /> {guardado ? 'Subir otra versión del Excel' : 'Subir el Excel'}
          <input type="file" accept=".xlsx" className="sr-only" disabled={ocupado}
            onChange={(e) => { leer(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>

      {guardado && !leido && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2 text-xs">
          <p className="text-slate-700">
            Guardado el {new Date(guardado.guardado).toLocaleString('es-ES')}{guardado.archivo ? ` (${guardado.archivo})` : ''}.
            {vigente && <> Hoy se usa el <strong>{vigente.nombre}</strong>.</>}
          </p>
          <ul className="grid gap-1 sm:grid-cols-3">
            {guardado.trimestres.map((t) => (
              <li key={t.nombre} className={t === vigente ? 'font-semibold text-slate-800' : 'text-slate-600'}>
                {t.nombre} (desde el {fechaBonita(t.desde)}): {cuenta(t.filas, 'GUARDIA')} guardias, {cuenta(t.filas, 'GUARDIA_PAC')} en el aula PAC, {cuenta(t.filas, 'PIERDE')} {cuenta(t.filas, 'PIERDE') === 1 ? 'perdida' : 'perdidas'} por el recreo
              </li>
            ))}
          </ul>
          {guardado.sinDocente.length > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-900">
              Nombres del Excel sin docente ({guardado.sinDocente.length}): <strong>{guardado.sinDocente.join(' · ')}</strong>. Sus guardias no
              cuentan. Dé de alta al docente si falta y vuelva a subir el Excel para elegirlo.
            </p>
          )}
          {!borrar ? (
            <button onClick={() => setBorrar(true)} disabled={ocupado} className="inline-flex items-center gap-1 text-red-700 font-semibold hover:underline">
              <Trash2 className="w-3.5 h-3.5" /> Quitar el cuadrante
            </button>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-2">
              Guardias volverá a usar las guardias del PDF de Séneca.
              <button onClick={quitar} disabled={ocupado} className="px-2 py-1 rounded-lg bg-red-700 text-white font-semibold">Sí, quitarlo</button>
              <button onClick={() => setBorrar(false)} className="px-2 py-1 rounded-lg border border-slate-200">No</button>
            </span>
          )}
        </div>
      )}

      {leido && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold flex-1">{archivo}</h3>
            <button onClick={() => setLeido(null)} className="p-1 rounded-lg hover:bg-slate-100" aria-label="Cerrar sin guardar"><X className="w-4 h-4" /></button>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-700">Trimestres: día en que empieza cada uno (compruébelos)</p>
            <ul className="space-y-1">
              {leido.map((t) => (
                <li key={t.numero} className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold w-28">{t.numero}º trimestre</span>
                  <input type="date" value={desde[t.numero] || ''} onChange={(e) => setDesde({ ...desde, [t.numero]: e.target.value })}
                    className="rounded-lg border border-slate-200 px-2 py-1" aria-label={'Inicio del ' + t.numero + 'º trimestre'} />
                  <span className="text-slate-600">
                    {cuenta(t.celdas, 'GUARDIA')} guardias · {cuenta(t.celdas, 'GUARDIA_PAC')} en el aula PAC
                    {t.celdas.some((c) => c.pacHeredado) ? ' (las mismas personas que en el 1er trimestre)' : ''} ·{' '}
                    <span className="text-red-700">{cuenta(t.celdas, 'PIERDE')} en rojo</span> (hoja «{t.hoja}»)
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {sinDocente.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
              <p className="text-xs text-amber-900 font-semibold">
                {sinDocente.length === 1 ? '1 nombre del Excel no se reconoce' : `${sinDocente.length} nombres del Excel no se reconocen`}. Elija el docente de cada uno (si falta, déjelo sin docente,
                dé de alta al docente en Profesorado y vuelva a subir el Excel).
              </p>
              <ul className="space-y-1">
                {sinDocente.map((x) => (
                  <li key={x.clave} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold mr-auto">{x.formas.join(' / ')} <span className="font-normal text-slate-500">· {x.n} guardias</span></span>
                    {selector(x)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <details className="rounded-xl border border-slate-200 p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-700">Nombres reconocidos ({reconocidos.length}): revíselos</summary>
            {repetidos.size > 0 && <p className="mt-2 text-amber-800">En naranja, docentes elegidos para más de un nombre: compruebe que es correcto.</p>}
            <ul className="mt-2 space-y-1">
              {reconocidos.map((x) => (
                <li key={x.clave} className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto">{x.formas.join(' / ')} <span className="text-slate-500">· {x.n} guardias</span></span>
                  {selector(x)}
                </li>
              ))}
            </ul>
          </details>

          {comprobacion && comprobacion.hayHorario && (
            <details className="rounded-xl border border-slate-200 p-3 text-xs">
              <summary className="cursor-pointer font-semibold text-slate-700">
                Comparación con las guardias del PDF de Séneca ({comprobacion.trimestre.numero}º trimestre):{' '}
                {comprobacion.diferencias.length ? `${comprobacion.diferencias.length} docentes con diferencias` : 'coinciden'}
              </summary>
              <p className="mt-2 text-slate-500">Solo informa. Manda el Excel. Las guardias en rojo cuentan aquí como del Excel.</p>
              <ul className="mt-2 space-y-1">
                {comprobacion.diferencias.map((d) => (
                  <li key={d.email}>
                    <strong>{nombreDocente(d.email)}</strong>
                    {d.soloExcel.length > 0 && <> · solo en el Excel: {d.soloExcel.map((k) => { const [di, h] = k.split('|'); return DIA[Number(di)] + ' ' + h; }).join(', ')}</>}
                    {d.soloSeneca.length > 0 && <> · solo en Séneca: {d.soloSeneca.map((k) => { const [di, h] = k.split('|'); return DIA[Number(di)] + ' ' + h; }).join(', ')}</>}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <button onClick={guardar} disabled={ocupado}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50">
            <Save className="w-4 h-4" /> Guardar el cuadrante
          </button>
        </div>
      )}
    </section>
  );
}
