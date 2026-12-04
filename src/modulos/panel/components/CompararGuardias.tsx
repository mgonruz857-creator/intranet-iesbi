import { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { buscarPorNombreCortado, type CuadranteGuardias } from '../../../nucleo/seneca/horarioSeneca';

const DIA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

/** Un docente con sus guardias según su horario (no las de recreo). */
export interface PersonaGuardias {
  clave: string;          // correo, o el nombre de Séneca si aún no se ha guardado
  nombre: string;         // para mostrar
  nombres: string[];      // nombres con los que se le puede reconocer en la leyenda de Séneca
  guardias: string[];     // "dia|desde", p. ej. "2|09:30"
}

interface Props {
  cuadrante: CuadranteGuardias;
  personas: PersonaGuardias[];
  /** De dónde salen los horarios: los del PDF recién leído o los ya guardados. */
  origen: 'pdf' | 'guardados';
  alCerrar: () => void;
}

/**
 * Abreviatura de Séneca → clave del docente, por el nombre de la leyenda «Profesores:» (cortado a 23 letras).
 * Un nombre puede encajar con varios de la misma persona: vale si todos son de ella.
 */
export function identificarAbreviaturas(nombres: Record<string, string>, personas: { clave: string; nombres: string[] }[]): Record<string, string> {
  const lista: { nombre: string; clave: string }[] = [];
  personas.forEach((p) => p.nombres.forEach((n) => lista.push({ nombre: n, clave: p.clave })));
  const out: Record<string, string> = {};
  Object.entries(nombres).forEach(([abrev, nombre]) => {
    const claves = new Set<string>();
    lista.forEach((x) => { if (buscarPorNombreCortado(nombre, [x.nombre]) === 0) claves.add(x.clave); });
    if (claves.size === 1) out[abrev] = [...claves][0];
  });
  return out;
}

const franja = (k: string) => { const [d, h] = k.split('|'); return DIA[Number(d)] + ' ' + h; };
const orden = (a: string, b: string) => a.localeCompare(b);

/**
 * Compara el cuadrante de guardias de Séneca (PDF «Horarios de grupos», grupo GUARDIA) con las guardias que
 * tiene cada docente en su horario. Solo informa: no cambia nada.
 */
export default function CompararGuardias({ cuadrante, personas, origen, alCerrar }: Props) {
  const [elegido, setElegido] = useState<Record<string, string>>({}); // abreviatura → persona elegida a mano

  // Abreviatura de Séneca → docente, por el nombre de la leyenda
  const automatico = useMemo(() => identificarAbreviaturas(cuadrante.nombres, personas), [cuadrante, personas]);

  const quien = (abrev: string) => (abrev in elegido ? elegido[abrev] : automatico[abrev] || '');

  const resultado = useMemo(() => {
    const delCuadrante: Record<string, Set<string>> = {};
    cuadrante.guardias.forEach((g) => { (delCuadrante[g.clave] = delCuadrante[g.clave] || new Set()).add(g.dia + '|' + g.desde); });
    const abrevDe: Record<string, string> = {};
    Object.keys(delCuadrante).forEach((a) => { const p = quien(a); if (p) abrevDe[p] = a; });
    const sinIdentificar = Object.keys(delCuadrante).filter((a) => !quien(a)).sort(orden);

    let coinciden = 0, total = 0;
    const diferencias: { nombre: string; abrev: string; soloCuadrante: string[]; soloHorario: string[] }[] = [];
    personas.forEach((p) => {
      const abrev = abrevDe[p.clave];
      const enCuadrante = abrev ? delCuadrante[abrev] : new Set<string>();
      const enHorario = new Set(p.guardias);
      if (!abrev && !enHorario.size) return;
      const soloCuadrante = [...enCuadrante].filter((k) => !enHorario.has(k)).sort(orden);
      const soloHorario = [...enHorario].filter((k) => !enCuadrante.has(k)).sort(orden);
      const comunes = [...enHorario].filter((k) => enCuadrante.has(k)).length;
      coinciden += comunes;
      total += comunes + soloCuadrante.length + soloHorario.length;
      if (soloCuadrante.length || soloHorario.length) diferencias.push({ nombre: p.nombre, abrev: abrev || '', soloCuadrante, soloHorario });
    });
    diferencias.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return { coinciden, total, diferencias, sinIdentificar, delCuadrante };
  }, [cuadrante, personas, automatico, elegido]); // eslint-disable-line react-hooks/exhaustive-deps

  const todoBien = !resultado.diferencias.length && !resultado.sinIdentificar.length;

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-3 text-sm">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <h3 className="text-sm font-bold">Comprobación con el cuadrante de guardias de Séneca</h3>
          <p className="text-xs text-slate-600">
            Se comparan las guardias del cuadrante con las de cada docente en {origen === 'pdf' ? 'el PDF de horarios que acaba de subir' : 'los horarios ya guardados'}.
            Las de recreo no entran. Solo es un aviso: no se cambia nada; si algo no cuadra, corríjalo en Séneca y vuelva a subir los PDF.
          </p>
        </div>
        <button onClick={alCerrar} title="Quitar la comprobación" className="p-1 rounded-lg hover:bg-slate-200 text-slate-500"><X className="w-4 h-4" /></button>
      </div>

      <p className={'flex items-center gap-1.5 font-semibold ' + (todoBien ? 'text-emerald-800' : 'text-amber-900')}>
        {todoBien ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
        {todoBien
          ? `Todo cuadra: ${resultado.coinciden} guardias iguales en los dos PDF.`
          : `Coinciden ${resultado.coinciden} de ${resultado.total} guardias · ${resultado.diferencias.length} docentes con diferencias` +
            (resultado.sinIdentificar.length ? ` · ${resultado.sinIdentificar.length} sin identificar` : '') + '.'}
      </p>

      {resultado.sinIdentificar.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-slate-700">Docentes del cuadrante sin identificar (elija quién es para compararlo)</h4>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {resultado.sinIdentificar.map((a) => (
              <div key={a} className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs">
                <span className="flex-1 min-w-0"><b className="font-mono">{a}</b> · {cuadrante.nombres[a] || 'sin nombre'} · {resultado.delCuadrante[a].size} guardias</span>
                <select value={quien(a)} onChange={(e) => setElegido({ ...elegido, [a]: e.target.value })}
                  className="rounded-lg border border-slate-200 px-1.5 py-1 max-w-[50%]" aria-label={'Docente para ' + a}>
                  <option value="">— Sin identificar —</option>
                  {personas.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {resultado.diferencias.length > 0 && (
        <div className="max-h-80 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-left sticky top-0">
              <tr><th className="p-2">Docente</th><th className="p-2">En el cuadrante, no en su horario</th><th className="p-2">En su horario, no en el cuadrante</th></tr>
            </thead>
            <tbody>
              {resultado.diferencias.map((d) => (
                <tr key={d.nombre} className="border-t border-slate-100 align-top">
                  <td className="p-2 font-semibold">{d.nombre}{d.abrev ? <span className="font-normal font-mono text-slate-500"> ({d.abrev})</span> : <span className="font-normal text-slate-500"> (no está en el cuadrante)</span>}</td>
                  <td className="p-2">{d.soloCuadrante.map(franja).join(', ') || '—'}</td>
                  <td className="p-2">{d.soloHorario.map(franja).join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
