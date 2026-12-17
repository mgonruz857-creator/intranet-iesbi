import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Plus, Save, Undo2 } from 'lucide-react';
import { llamarApi } from '../api';
import {
  ETAPAS, aplicarGruposCentro, codigoGrupoNuevo, gruposCentro, limpiarGruposCentro,
  type EtapaGrupo, type GrupoCentro,
} from '../../../nucleo/grupos';

interface Props {
  /** Lo guardado en el servidor (null = nunca se ha guardado: los de siempre). */
  guardados: GrupoCentro[] | null;
  alumnosPorGrupo: Record<string, number>;
  avisar: (texto: string, error?: boolean) => void;
  alGuardar: () => void;
}

const nombreEtapa = (e: EtapaGrupo) => ETAPAS.find((x) => x.valor === e)?.nombre || e;
const copia = (l: GrupoCentro[]) => l.map((x) => ({ ...x, seneca: [...x.seneca] }));

/** Edificio y «conflictivo» que se proponen para un grupo nuevo (las reglas de siempre; se pueden cambiar). */
function propuesta(etapa: EtapaGrupo, curso: number): { edificio: 'A' | 'B'; conflictivo: boolean } {
  if (etapa === 'ESO' || etapa === 'BACHILLERATO') return { edificio: curso % 2 === 0 ? 'A' : 'B', conflictivo: false };
  if (etapa === 'FPB') return { edificio: curso === 1 ? 'A' : 'B', conflictivo: true };
  if (etapa === 'CICLOS') return { edificio: 'B', conflictivo: true };
  return { edificio: 'B', conflictivo: false };
}

function nombrePropuesto(etapa: EtapaGrupo, curso: number, nombre: string): string {
  const n = nombre.trim();
  if (!n) return '';
  if (etapa === 'ESO') return `${curso}º ESO ${n.toUpperCase()}`;
  if (etapa === 'BACHILLERATO') return `${curso}º BACH ${n.toUpperCase()}`;
  if (etapa === 'SOLO_HORARIO') return n;
  return `${curso}º ${n}`;
}

/**
 * Panel → Grupos (17/12/2026, petición de Miguel Ángel: todo desde el panel, sin tocar el programa).
 * Alta de grupos nuevos, retirada de los que ya no existen (sin perder el historial), edificio en Salidas,
 * conflictivo en Guardias y otras formas de escribir el grupo (como viene en Séneca).
 */
export default function Grupos({ guardados, alumnosPorGrupo, avisar, alGuardar }: Props) {
  const inicial = useMemo(() => copia(limpiarGruposCentro(guardados) || gruposCentro()), [guardados]);
  const [lista, setLista] = useState<GrupoCentro[]>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [verRetirados, setVerRetirados] = useState(false);
  const [nuevo, setNuevo] = useState({ etapa: 'ESO' as EtapaGrupo, curso: 1, nombre: '', etiqueta: '' });
  const cambiado = JSON.stringify(lista) !== JSON.stringify(inicial);

  const cambiar = (codigo: string, c: Partial<GrupoCentro>) =>
    setLista((l) => l.map((x) => (x.codigo === codigo ? { ...x, ...c } : x)));

  const codigoNuevo = codigoGrupoNuevo(nuevo.etapa, nuevo.curso, nuevo.nombre);
  const etiquetaNueva = nuevo.etiqueta.trim() || nombrePropuesto(nuevo.etapa, nuevo.curso, nuevo.nombre);
  const repetido = !!codigoNuevo && lista.some((x) => x.codigo === codigoNuevo);

  function anadir() {
    if (!codigoNuevo) { avisar('Escriba la letra o el nombre corto del grupo.', true); return; }
    if (repetido) { avisar('Ese grupo ya existe. Si está retirado, use «Ver retirados» y «Volver a usar».', true); return; }
    const p = propuesta(nuevo.etapa, nuevo.curso);
    setLista((l) => [...l, {
      codigo: codigoNuevo, etiqueta: etiquetaNueva, etapa: nuevo.etapa, descripcion: etiquetaNueva,
      edificio: p.edificio, conflictivo: p.conflictivo, activo: true, seneca: [],
    }]);
    setNuevo({ ...nuevo, nombre: '', etiqueta: '' });
    avisar(`${etiquetaNueva} añadido. Revise edificio y conflictivo y pulse «Guardar cambios».`);
  }

  async function guardar() {
    if (lista.some((x) => !x.etiqueta.trim())) { avisar('Todos los grupos necesitan un nombre.', true); return; }
    setGuardando(true);
    const r = await llamarApi('guardarGrupos', { grupos: lista }, 60000);
    setGuardando(false);
    if (!r.ok) { avisar(r.error || 'No se han podido guardar los grupos.', true); return; }
    aplicarGruposCentro(r.grupos);
    avisar('Grupos guardados. Llegan a Convivencia, Salidas y Guardias en unos minutos.');
    alGuardar();
  }

  const visibles = lista.filter((x) => verRetirados || x.activo);
  const retirados = lista.filter((x) => !x.activo).length;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-sm">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-72">
          <h2 className="text-sm font-bold">Grupos del centro</h2>
          <p className="text-xs text-slate-600 mt-1">
            Los grupos de toda la intranet: Convivencia, importación del alumnado, horarios de Séneca, Salidas al baño y
            Guardias. Un grupo que ya no existe se <strong>retira</strong>: deja de salir en las listas, pero su historial
            (partes, salidas, guardias) se conserva. Antes de retirarlo, su alumnado debe estar en otro grupo o de baja.
          </p>
          {!guardados && (
            <p className="text-xs text-amber-800 mt-1">
              Todavía no se han guardado nunca: son los grupos de siempre. Al guardar por primera vez, la intranet pasa a usar esta lista.
            </p>
          )}
        </div>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" checked={verRetirados} onChange={(e) => setVerRetirados(e.target.checked)} /> Ver retirados ({retirados})
        </label>
      </div>

      {cambiado && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
          <span className="mr-auto text-xs font-semibold text-amber-900">Hay cambios sin guardar.</span>
          <button onClick={() => setLista(copia(inicial))} disabled={guardando}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50">
            <Undo2 className="w-3.5 h-3.5" /> Deshacer
          </button>
          <button onClick={guardar} disabled={guardando}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /> {guardando ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      )}

      {ETAPAS.map(({ valor }) => {
        const deEtapa = visibles.filter((x) => x.etapa === valor).sort((x, y) => x.codigo.localeCompare(y.codigo, 'es'));
        if (!deEtapa.length) return null;
        const soloHorario = valor === 'SOLO_HORARIO';
        return (
          <div key={valor} className="overflow-x-auto">
            <h3 className="text-xs font-bold text-slate-700 mb-1">{nombreEtapa(valor)}</h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="p-1.5 font-semibold">Nombre</th>
                  <th className="p-1.5 font-semibold">Código</th>
                  {!soloHorario && <th className="p-1.5 font-semibold text-right">Alumnado</th>}
                  {!soloHorario && <th className="p-1.5 font-semibold">Edificio (Salidas)</th>}
                  <th className="p-1.5 font-semibold">Conflictivo (Guardias)</th>
                  <th className="p-1.5 font-semibold">Otros nombres (Séneca), separados por «;»</th>
                  <th className="p-1.5 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {deEtapa.map((x) => {
                  const n = alumnosPorGrupo[x.codigo] || 0;
                  return (
                    <tr key={x.codigo} className={'border-b border-slate-100 ' + (x.activo ? '' : 'opacity-50')}>
                      <td className="p-1.5">
                        <input value={x.etiqueta} onChange={(e) => cambiar(x.codigo, { etiqueta: e.target.value })} maxLength={40}
                          className="w-36 rounded-lg border border-slate-200 px-2 py-1" aria-label={'Nombre de ' + x.codigo} />
                      </td>
                      <td className="p-1.5 font-mono text-slate-500">{x.codigo}</td>
                      {!soloHorario && <td className="p-1.5 text-right tabular-nums">{n}</td>}
                      {!soloHorario && (
                        <td className="p-1.5">
                          <select value={x.edificio} onChange={(e) => cambiar(x.codigo, { edificio: e.target.value === 'A' ? 'A' : 'B' })}
                            className="rounded-lg border border-slate-200 px-1.5 py-1" aria-label={'Edificio de ' + x.etiqueta}>
                            <option value="A">Edificio A</option>
                            <option value="B">Edificio B</option>
                          </select>
                        </td>
                      )}
                      <td className="p-1.5 text-center">
                        <input type="checkbox" checked={x.conflictivo} onChange={(e) => cambiar(x.codigo, { conflictivo: e.target.checked })}
                          aria-label={'Conflictivo: ' + x.etiqueta} />
                      </td>
                      <td className="p-1.5">
                        <input defaultValue={x.seneca.join('; ')} key={x.seneca.join('|')}
                          onBlur={(e) => cambiar(x.codigo, { seneca: e.target.value.split(';').map((t) => t.trim()).filter(Boolean).slice(0, 10) })}
                          className="w-full min-w-40 rounded-lg border border-slate-200 px-2 py-1" aria-label={'Otros nombres de ' + x.etiqueta} />
                      </td>
                      <td className="p-1.5 whitespace-nowrap">
                        {x.activo ? (
                          <button onClick={() => cambiar(x.codigo, { activo: false })} disabled={n > 0}
                            title={n > 0 ? `Tiene ${n} alumnos de alta: cámbielos de grupo o déles de baja antes de retirarlo` : 'Retirar: deja de salir en las listas, conserva el historial'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                            <Archive className="w-3.5 h-3.5" /> Retirar
                          </button>
                        ) : (
                          <button onClick={() => cambiar(x.codigo, { activo: true })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-sky-200 bg-sky-50 font-semibold text-sky-800 hover:bg-sky-100">
                            <ArchiveRestore className="w-3.5 h-3.5" /> Volver a usar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}

      <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2">
        <h3 className="text-xs font-bold text-sky-950 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Añadir un grupo</h3>
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <label className="block">
            <span className="font-semibold">Etapa</span>
            <select value={nuevo.etapa} onChange={(e) => setNuevo({ ...nuevo, etapa: e.target.value as EtapaGrupo })}
              className="mt-1 block rounded-lg border border-slate-200 px-2 py-1.5">
              {ETAPAS.map((e) => <option key={e.valor} value={e.valor}>{e.nombre}</option>)}
            </select>
          </label>
          {nuevo.etapa !== 'SOLO_HORARIO' && (
            <label className="block">
              <span className="font-semibold">Curso</span>
              <select value={nuevo.curso} onChange={(e) => setNuevo({ ...nuevo, curso: Number(e.target.value) })}
                className="mt-1 block rounded-lg border border-slate-200 px-2 py-1.5">
                {(nuevo.etapa === 'BACHILLERATO' || nuevo.etapa === 'CICLOS' || nuevo.etapa === 'FPB' ? [1, 2] : [1, 2, 3, 4])
                  .map((n) => <option key={n} value={n}>{n}º</option>)}
              </select>
            </label>
          )}
          <label className="block">
            <span className="font-semibold">{nuevo.etapa === 'ESO' || nuevo.etapa === 'BACHILLERATO' ? 'Letra' : 'Nombre corto'}</span>
            <input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} maxLength={12}
              placeholder={nuevo.etapa === 'ESO' || nuevo.etapa === 'BACHILLERATO' ? 'E' : nuevo.etapa === 'SOLO_HORARIO' ? 'Aula TEA' : 'DAM'}
              className="mt-1 block w-28 rounded-lg border border-slate-200 px-2 py-1.5" />
          </label>
          <label className="block">
            <span className="font-semibold">Nombre que se verá</span>
            <input value={nuevo.etiqueta} onChange={(e) => setNuevo({ ...nuevo, etiqueta: e.target.value })} maxLength={40}
              placeholder={etiquetaNueva || '1º ESO E'} className="mt-1 block w-44 rounded-lg border border-slate-200 px-2 py-1.5" />
          </label>
          <button onClick={anadir} disabled={!codigoNuevo || repetido}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 text-white font-semibold hover:bg-sky-800 disabled:opacity-40">
            <Plus className="w-3.5 h-3.5" /> Añadir
          </button>
          {codigoNuevo && (
            <span className={repetido ? 'text-red-700 font-semibold' : 'text-slate-500'}>
              {repetido ? `Ya existe un grupo con el código ${codigoNuevo}.` : `Código: ${codigoNuevo} (no se podrá cambiar)`}
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500">
          Después de añadirlo: guarde los cambios, importe el alumnado (Panel → Alumnado) y, al subir los horarios de Séneca,
          elija este grupo si no se reconoce solo. Los grupos de «Solo horarios» cuentan en los horarios y en Guardias, pero no
          en Convivencia ni en Salidas.
        </p>
      </div>
    </section>
  );
}
