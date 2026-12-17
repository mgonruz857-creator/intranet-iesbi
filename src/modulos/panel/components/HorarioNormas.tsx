import { Fragment, useMemo, useState } from 'react';
import { AlertTriangle, Save, Undo2 } from 'lucide-react';
import { llamarApi } from '../api';
import {
  NORMAS_POR_DEFECTO, aplicarNormasCentro, copiaNormas, limpiarNormas, listaHoras, minutosDe, problemasNormas,
  type NormasCentro, type SalidaHora,
} from '../../../nucleo/jornada';

interface Props {
  /** Lo guardado en el servidor (null = nunca se ha guardado: las de siempre). */
  guardadas: NormasCentro | null;
  avisar: (texto: string, error?: boolean) => void;
  alGuardar: () => void;
}

const OPCIONES: { valor: SalidaHora; texto: string }[] = [
  { valor: 'RECOMENDADA', texto: 'Recomendada (sin motivo)' },
  { valor: 'MOTIVO', texto: 'Se puede salir con motivo' },
  { valor: 'NO', texto: 'No se sale (solo excepción del profesor)' },
];

/**
 * Panel → Horario y normas (17/12/2026, fase 2 de «todo desde el panel»): horas de clase y recreo del centro y
 * normas de Salidas al baño (qué se permite en cada hora, cuántos fuera a la vez y minutos para volver).
 */
export default function HorarioNormas({ guardadas, avisar, alGuardar }: Props) {
  const inicial = useMemo(() => copiaNormas(limpiarNormas(guardadas) || NORMAS_POR_DEFECTO), [guardadas]);
  const [n, setN] = useState<NormasCentro>(inicial);
  const [guardando, setGuardando] = useState(false);
  const cambiado = JSON.stringify(n) !== JSON.stringify(inicial);
  const problemas = problemasNormas(n);

  const hora = (i: number, c: Partial<NormasCentro['horas'][number]>) =>
    setN((x) => ({ ...x, horas: x.horas.map((h, j) => (j === i ? { ...h, ...c } : h)) }));
  const numero = (campo: keyof NormasCentro['salidas'], v: string) =>
    setN((x) => ({ ...x, salidas: { ...x.salidas, [campo]: v === '' ? NaN : Number(v) } }));

  // Dónde cae el recreo, para dibujarlo entre las horas
  const recreoDesde = minutosDe(n.recreo.desde);
  const posRecreo = recreoDesde === null ? -1 : n.horas.filter((h) => (minutosDe(h.hasta) ?? 0) <= recreoDesde).length;
  const num = (f: (h: NormasCentro['horas'][number]) => boolean) =>
    n.horas.map((h, i) => (f(h) ? i + 1 : 0)).filter(Boolean);

  async function guardar() {
    if (problemas.length) { avisar(problemas[0], true); return; }
    setGuardando(true);
    const r = await llamarApi('guardarNormasCentro', { normas: n }, 60000);
    setGuardando(false);
    if (!r.ok) { avisar(r.error || 'No se han podido guardar el horario y las normas.', true); return; }
    aplicarNormasCentro(r.normas);
    avisar('Horario y normas guardados. Salidas los aplica en unos minutos.');
    alGuardar();
  }

  const filaRecreo = (
    <tr className="bg-amber-50/60 border-b border-slate-100">
      <td className="p-1.5 font-semibold text-amber-900">Recreo</td>
      <td className="p-1.5">
        <input type="time" value={n.recreo.desde} onChange={(e) => setN({ ...n, recreo: { ...n.recreo, desde: e.target.value } })}
          className="rounded-lg border border-slate-200 px-2 py-1" aria-label="Inicio del recreo" />
      </td>
      <td className="p-1.5">
        <input type="time" value={n.recreo.hasta} onChange={(e) => setN({ ...n, recreo: { ...n.recreo, hasta: e.target.value } })}
          className="rounded-lg border border-slate-200 px-2 py-1" aria-label="Fin del recreo" />
      </td>
      <td className="p-1.5 text-slate-500">No se conceden salidas</td>
    </tr>
  );

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-sm">
      <div>
        <h2 className="text-sm font-bold">Horario del centro y normas de Salidas al baño</h2>
        <p className="text-xs text-slate-600 mt-1">
          Las horas de clase y el recreo se usan en <strong>Salidas al baño</strong> (qué hora es, qué se permite) y al leer
          el <strong>Excel de guardias de Dirección</strong> cuando una fila no trae la hora escrita. Los horarios del
          profesorado traen sus propias horas en el PDF de Séneca, y los partes de Convivencia guardan la hora como texto,
          así que esos no cambian.
        </p>
        {!guardadas && (
          <p className="text-xs text-amber-800 mt-1">
            Todavía no se han guardado nunca: son los de siempre. Al guardar por primera vez, la intranet pasa a usar estos.
          </p>
        )}
      </div>

      {cambiado && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
          <span className="mr-auto text-xs font-semibold text-amber-900">Hay cambios sin guardar.</span>
          <button onClick={() => setN(copiaNormas(inicial))} disabled={guardando}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50">
            <Undo2 className="w-3.5 h-3.5" /> Deshacer
          </button>
          <button onClick={guardar} disabled={guardando || problemas.length > 0}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /> {guardando ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      )}

      {problemas.length > 0 && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900 space-y-0.5">
          <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Revise esto antes de guardar:</p>
          {problemas.map((p) => <p key={p}>· {p}</p>)}
        </div>
      )}

      <div className="overflow-x-auto">
        <h3 className="text-xs font-bold text-slate-700 mb-1">Horas de clase (lunes a viernes)</h3>
        <table className="text-xs">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="p-1.5 font-semibold">Hora</th>
              <th className="p-1.5 font-semibold">Empieza</th>
              <th className="p-1.5 font-semibold">Termina</th>
              <th className="p-1.5 font-semibold">Salidas al baño</th>
            </tr>
          </thead>
          <tbody>
            {n.horas.map((h, i) => (
              <Fragment key={i}>
                {i === posRecreo && filaRecreo}
                <tr className="border-b border-slate-100">
                  <td className="p-1.5 font-semibold">{i + 1}ª hora</td>
                  <td className="p-1.5">
                    <input type="time" value={h.desde} onChange={(e) => hora(i, { desde: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1" aria-label={`Inicio de la ${i + 1}ª hora`} />
                  </td>
                  <td className="p-1.5">
                    <input type="time" value={h.hasta} onChange={(e) => hora(i, { hasta: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1" aria-label={`Fin de la ${i + 1}ª hora`} />
                  </td>
                  <td className="p-1.5">
                    <select value={h.salidas} onChange={(e) => hora(i, { salidas: e.target.value as SalidaHora })}
                      className="rounded-lg border border-slate-200 px-2 py-1 bg-white" aria-label={`Salidas a ${i + 1}ª hora`}>
                      {OPCIONES.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                    </select>
                  </td>
                </tr>
              </Fragment>
            ))}
            {(posRecreo < 0 || posRecreo >= n.horas.length) && filaRecreo}
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-xs font-bold text-slate-700 mb-1">Salidas al baño</h3>
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-2">
            Máximo de alumnos fuera a la vez por edificio
            <input type="number" min={1} max={20} value={Number.isNaN(n.salidas.porEdificio) ? '' : n.salidas.porEdificio}
              onChange={(e) => numero('porEdificio', e.target.value)} className="w-16 rounded-lg border border-slate-200 px-2 py-1" />
          </label>
          <label className="flex items-center gap-2">
            Máximo fuera a la vez por grupo
            <input type="number" min={1} max={20} value={Number.isNaN(n.salidas.porAula) ? '' : n.salidas.porAula}
              onChange={(e) => numero('porAula', e.target.value)} className="w-16 rounded-lg border border-slate-200 px-2 py-1" />
          </label>
          <label className="flex items-center gap-2">
            Minutos para volver
            <input type="number" min={1} max={60} value={Number.isNaN(n.salidas.minutos) ? '' : n.salidas.minutos}
              onChange={(e) => numero('minutos', e.target.value)} className="w-16 rounded-lg border border-slate-200 px-2 py-1" />
          </label>
        </div>
        <p className="text-xs text-slate-500 mt-2">
          Cada alumno sale una vez antes del recreo y otra después (una segunda salida en el mismo tramo exige
          justificarla). {num((h) => h.salidas === 'RECOMENDADA').length
            ? `Horas recomendadas: ${listaHoras(num((h) => h.salidas === 'RECOMENDADA'))}. ` : 'Ninguna hora recomendada. '}
          {num((h) => h.salidas === 'NO').length ? `A ${listaHoras(num((h) => h.salidas === 'NO'))} no se sale, salvo excepción del profesor.` : ''}
        </p>
      </div>
    </section>
  );
}
