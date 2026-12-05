/**
 * Aula PAC: alumnado que hoy cumple en el aula una sanción de Jefatura (expediente con un tramo
 * «Aula de Convivencia», que es el aula PAC). El profesorado de guardia confirma en cada hora si
 * está o no (decisión de Miguel Ángel, 05/12/2026: por horas y cualquier docente; queda su nombre).
 */
import React, { useMemo, useState } from 'react';
import { Gavel, Check, X, Undo2, ClipboardList } from 'lucide-react';
import { Alumno, ExpedienteSancion, Profesor } from '../types/convivencia';
import { StorageService } from '../services/storageService';
import { AuthService } from '../services/authService';
import { hoyLocal } from '../services/carnetPuntos';
import { enAulaElDia } from '../data/sancionesArt37';
import { etiquetaGrupo } from '../utils/parteSancionPdf';
import { HORAS_AULA_PAC, horaActualAulaPAC, claveAsistencia, confirmarAsistenciaPAC } from '../services/aulaPacSancion';

interface Props {
  expedientes: ExpedienteSancion[];
  alumnos: Alumno[];
  currentUser: Profesor;
}

export const AulaPACSancionados: React.FC<Props> = ({ expedientes, alumnos, currentUser }) => {
  const hoy = hoyLocal();
  const isAdmin = AuthService.isAdmin(currentUser);
  const [, setVersion] = useState(0);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const horaActual = horaActualAulaPAC();

  const alumnoPorId = useMemo(() => new Map(alumnos.map((a) => [a.id_alumno, a])), [alumnos]);
  const deHoy = useMemo(
    () =>
      expedientes
        .filter((e) => enAulaElDia(e, hoy))
        .map((e) => ({ e, a: alumnoPorId.get(e.id_alumno) }))
        .filter((x): x is { e: ExpedienteSancion; a: Alumno } => !!x.a && x.a.estado !== 'BAJA')
        .sort((x, y) => `${x.a.apellidos} ${x.a.nombre}`.localeCompare(`${y.a.apellidos} ${y.a.nombre}`, 'es')),
    [expedientes, alumnoPorId, hoy]
  );
  const asistencia = StorageService.getAsistenciaAulaPAC();

  const marcar = async (idExp: string, hora: string, presente: boolean | null) => {
    setOcupado(`${idExp}|${hora}`);
    setError(null);
    const r = await confirmarAsistenciaPAC(idExp, hora, presente);
    setOcupado(null);
    if (!r.ok) setError(r.error || 'No se pudo guardar.');
    setVersion((v) => v + 1);
  };

  return (
    <div className="bg-white border-2 border-violet-200 rounded-2xl p-4 space-y-3 shadow-xs">
      <div>
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Gavel className="w-4 h-4 text-violet-700" /> Hoy en el aula PAC por sanción ({deHoy.length})
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Profesorado de guardia: en cada hora, marque si el alumno/a está cumpliendo la sanción en el aula. Queda anotado quién lo confirma.
        </p>
      </div>

      {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}

      {deHoy.length === 0 ? (
        <p className="text-xs text-slate-500 italic">Hoy no hay alumnado sancionado en el aula PAC.</p>
      ) : (
        <ul className="space-y-3">
          {deHoy.map(({ e, a }) => {
            const registro = asistencia[e.id_expediente] || {};
            return (
              <li key={e.id_expediente} className="border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="text-sm font-bold text-slate-900">
                  {a.apellidos}, {a.nombre} <span className="font-medium text-slate-500">· {etiquetaGrupo(a.grupo)}</span>
                </div>
                {e.tareas_pac?.trim() ? (
                  <div className="text-xs text-slate-700 bg-violet-50 border border-violet-100 rounded-lg p-2 flex gap-2">
                    <ClipboardList className="w-4 h-4 text-violet-700 shrink-0" />
                    <span className="whitespace-pre-line"><strong>Tareas:</strong> {e.tareas_pac}</span>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 italic">Sin tareas indicadas por Jefatura.</div>
                )}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {HORAS_AULA_PAC.map((h) => {
                    const c = registro[claveAsistencia(hoy, h.clave)];
                    const esAhora = horaActual === h.clave;
                    const cargando = ocupado === `${e.id_expediente}|${h.clave}`;
                    const puedeDeshacer = c && (isAdmin || (c.por || '').toLowerCase() === (currentUser.email || '').toLowerCase());
                    return (
                      <div key={h.clave}
                        className={`rounded-lg border p-1.5 text-center space-y-1 ${esAhora ? 'border-violet-400 ring-2 ring-violet-200' : 'border-slate-200'} ${c ? (c.presente ? 'bg-emerald-50' : 'bg-rose-50') : 'bg-white'}`}>
                        <div className="text-[11px] font-bold text-slate-700">{h.etiqueta} hora{esAhora ? ' · ahora' : ''}</div>
                        {c ? (
                          <>
                            <div className={`text-[11px] font-bold ${c.presente ? 'text-emerald-800' : 'text-rose-800'}`}>{c.presente ? 'Está' : 'No está'}</div>
                            <div className="text-[10px] text-slate-500 truncate" title={c.nombre || c.por}>{c.nombre || (c.por || '').split('@')[0]}</div>
                            {puedeDeshacer && (
                              <button type="button" disabled={cargando} onClick={() => marcar(e.id_expediente, h.clave, null)}
                                className="text-[10px] text-slate-500 hover:text-slate-800 inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-50">
                                <Undo2 className="w-3 h-3" /> Deshacer
                              </button>
                            )}
                          </>
                        ) : (
                          <div className="flex justify-center gap-1">
                            <button type="button" disabled={cargando} onClick={() => marcar(e.id_expediente, h.clave, true)}
                              title="Está en el aula PAC"
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded text-[10px] font-bold cursor-pointer">
                              <Check className="w-3 h-3" /> Está
                            </button>
                            <button type="button" disabled={cargando} onClick={() => marcar(e.id_expediente, h.clave, false)}
                              title="No está en el aula PAC"
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white rounded text-[10px] font-bold cursor-pointer">
                              <X className="w-3 h-3" /> No
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
