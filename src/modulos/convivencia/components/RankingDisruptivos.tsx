/**
 * Estadísticas: los 20 alumnos/as más disruptivos del curso elegido (pedido de Miguel Ángel, 05/12/2026).
 * Orden: más partes de conducta (sin los registros académicos de 0 puntos); a igualdad, más puntos perdidos.
 */
import React, { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { Alumno, Sancion } from '../types/convivencia';
import { etiquetaGrupo } from '../utils/parteSancionPdf';

interface Props {
  sanciones: Sancion[];
  alumnos: Alumno[];
  etiquetaCurso: string;
  onVerAlumno?: (idAlumno: string) => void;
}

const LIMITE = 20;

export const RankingDisruptivos: React.FC<Props> = ({ sanciones, alumnos, etiquetaCurso, onVerAlumno }) => {
  const alumnoPorId = useMemo(() => new Map(alumnos.map((a) => [(a.id_alumno || '').toLowerCase().trim(), a])), [alumnos]);

  const ranking = useMemo(() => {
    const porAlumno = new Map<string, { id: string; partes: number; graves: number; puntos: number }>();
    for (const s of sanciones) {
      if (!s || !s.id_alumno) continue;
      const academico = s.tipo_conducta === 'ACADEMICO' || String(s.codigo_infraccion || '').startsWith('ACA-');
      if (academico) continue;
      const k = s.id_alumno.toLowerCase().trim();
      const r = porAlumno.get(k) || { id: s.id_alumno, partes: 0, graves: 0, puntos: 0 };
      r.partes++;
      if (s.tipo_conducta === 'GRAVE' || String(s.codigo_infraccion || '').startsWith('GRA-')) r.graves++;
      r.puntos += Math.max(0, Number(s.puntos_restados) || 0);
      porAlumno.set(k, r);
    }
    return [...porAlumno.entries()]
      .map(([k, r]) => ({ ...r, alumno: alumnoPorId.get(k) }))
      .sort((a, b) => b.partes - a.partes || b.puntos - a.puntos || b.graves - a.graves ||
        `${a.alumno?.apellidos || ''}`.localeCompare(`${b.alumno?.apellidos || ''}`, 'es'))
      .slice(0, LIMITE);
  }, [sanciones, alumnoPorId]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
      <div className="pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-rose-800 uppercase tracking-widest">Alumnado</span>
          <span className="text-slate-300">·</span>
          <span className="text-xs text-slate-500 font-mono">{etiquetaCurso}</span>
        </div>
        <h2 className="text-base font-bold text-slate-900 mt-0.5 flex items-center gap-2">
          <Flame className="w-5 h-5 text-rose-600" />
          <span>Los {LIMITE} alumnos/as más disruptivos</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Ordenados por número de partes de conducta (sin los registros académicos); a igual número de partes, por puntos perdidos.
          {onVerAlumno ? ' Pulse en un nombre para ver su ficha.' : ''}
        </p>
      </div>

      {ranking.length === 0 ? (
        <p className="text-center py-6 text-slate-400 text-xs">No constan partes de conducta en este curso.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] text-slate-500 border-b border-slate-200">
                <th className="py-2 px-2 w-10">#</th>
                <th className="py-2 px-2">Alumno/a</th>
                <th className="py-2 px-2">Grupo</th>
                <th className="py-2 px-2 text-right">Partes</th>
                <th className="py-2 px-2 text-right">Graves</th>
                <th className="py-2 px-2 text-right">Puntos perdidos</th>
                <th className="py-2 px-2 text-right">Puntos ahora</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((r, i) => {
                const a = r.alumno;
                const nombre = a ? `${a.apellidos}, ${a.nombre}` : 'Alumno/a que ya no está en la lista';
                return (
                  <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-1.5 px-2 font-bold text-slate-500">{i + 1}</td>
                    <td className="py-1.5 px-2 font-semibold text-slate-900">
                      {a && onVerAlumno ? (
                        <button type="button" onClick={() => onVerAlumno(a.id_alumno)} className="hover:underline text-left cursor-pointer">{nombre}</button>
                      ) : nombre}
                      {a?.estado === 'BAJA' && <span className="ml-1 text-[10px] text-rose-700">(baja)</span>}
                    </td>
                    <td className="py-1.5 px-2 text-slate-600">{a ? etiquetaGrupo(a.grupo) : ''}</td>
                    <td className="py-1.5 px-2 text-right font-bold text-slate-900">{r.partes}</td>
                    <td className="py-1.5 px-2 text-right text-rose-700">{r.graves}</td>
                    <td className="py-1.5 px-2 text-right text-slate-700">{r.puntos}</td>
                    <td className="py-1.5 px-2 text-right text-slate-700">{a ? a.puntos_actuales : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
