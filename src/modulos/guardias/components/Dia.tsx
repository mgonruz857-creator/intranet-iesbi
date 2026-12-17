import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, Printer, RefreshCw, Undo2, UserCog, XCircle } from 'lucide-react';
import { llamarApi } from '../api';
import { etiquetaGrupo } from '../../panel/api';
import { descargarBase64, fechaLarga, hoyTexto, sumarDias, type Avisar, type FranjaCuadrante, type Guardia, type UsuarioGuardias } from '../tipos';

interface Props { usuario: UsuarioGuardias; avisar: Avisar }

/**
 * Pantalla del día. Jefatura/Dirección: todas las guardias por hora (ausente, grupo, aula, tarea, quién cubre), el
 * cuadrante completo y el parte para imprimir. Un docente: solo lo suyo (el servidor ya no le envía lo demás).
 */
export default function Dia({ usuario, avisar }: Props) {
  const [fecha, setFecha] = useState(hoyTexto);
  const [guardias, setGuardias] = useState<Guardia[] | null>(null);
  const [cuadrante, setCuadrante] = useState<FranjaCuadrante[]>([]);
  const [soloMias, setSoloMias] = useState(false);
  const [profesorado, setProfesorado] = useState<{ email: string; nombre: string }[]>([]);

  // Jefatura/Dirección: lista del claustro para poder asignar a quien no está de guardia si hace falta
  useEffect(() => {
    if (!usuario.jefatura) return;
    llamarApi<{ profesorado: { email: string; nombre: string }[] }>('profesorado').then((r) => { if (r.ok) setProfesorado(r.profesorado); });
  }, [usuario.jefatura]);

  const cargar = useCallback(async () => {
    const r = await llamarApi<{ guardias: Guardia[]; cuadrante: FranjaCuadrante[] }>('dia', { fecha });
    if (!r.ok) { avisar(r.mensaje || 'No se ha podido cargar el día.', true); setGuardias([]); return; }
    // El servidor (Guardias 1.7.0) ya solo envía lo suyo a un docente; se filtra también aquí por si aún no está al día.
    // Los grupos sin cubrir solo los ve y asigna Dirección/Jefatura (29/11/2026).
    const cuad = usuario.jefatura ? r.cuadrante : r.cuadrante.filter((f) => f.docentes.some((d) => d.email === usuario.email));
    setGuardias(usuario.jefatura ? r.guardias : r.guardias.filter((g) => g.mia || g.propia));
    setCuadrante(cuad);
  }, [fecha, avisar, usuario.jefatura, usuario.email]);

  useEffect(() => {
    setGuardias(null);
    cargar();
    const t = setInterval(cargar, 60000);
    return () => clearInterval(t);
  }, [cargar]);

  const todas = usuario.jefatura;
  const lista = (guardias || []).filter((g) => !todas || !soloMias || g.mia);
  const faltan = todas ? horasSinCubrir(guardias || [], cuadrante) : [];
  const ausentesHoy = todas ? ausentesDelDia(guardias || []) : new Set<string>();

  return (
    <>
    {usuario.jefatura && guardias && (faltan.length
      ? <p className="hidden print:block text-black">El parte no se puede imprimir: quedan grupos sin cubrir. Asígnelos antes en la intranet.</p>
      : <ParteDia fecha={fecha} guardias={guardias} cuadrante={cuadrante} />)}
    <div className="space-y-4 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setFecha(sumarDias(fecha, -1))} className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50" aria-label="Día anterior">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm" aria-label="Fecha" />
        <button onClick={() => setFecha(sumarDias(fecha, 1))} className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50" aria-label="Día siguiente">
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold text-slate-700 capitalize">{fechaLarga(fecha)}</span>
        {fecha !== hoyTexto() && <button onClick={() => setFecha(hoyTexto())} className="text-xs font-semibold text-sky-700 hover:underline">Hoy</button>}
        {todas && (
          <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" className="w-5 h-5 accent-sky-700" checked={soloMias} onChange={(e) => setSoloMias(e.target.checked)} /> Solo las mías
          </label>
        )}
        <button onClick={cargar} className={(todas ? '' : 'ml-auto ') + 'p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50'} aria-label="Actualizar">
          <RefreshCw className="w-4 h-4" />
        </button>
        {usuario.jefatura && (
          <button onClick={() => window.print()} disabled={!guardias || faltan.length > 0}
            title={faltan.length ? 'Asigne antes los grupos sin cubrir' : undefined}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 disabled:opacity-50">
            <Printer className="w-4 h-4" /> Imprimir parte del día
          </button>
        )}
      </div>

      {faltan.length > 0 && (
        <div role="alert" className="px-4 py-3 rounded-xl bg-red-50 border border-red-300 text-sm text-red-900 space-y-1.5">
          <div className="flex items-center gap-2 font-bold"><AlertTriangle className="w-5 h-5 text-red-700" /> Faltan docentes de guardia: hay que resolverlo a mano</div>
          <ul className="space-y-1">
            {faltan.map((f) => (
              <li key={f.desde}>
                <span className="font-semibold tabular-nums">{f.desde}–{f.hasta}:</span> {f.grupos} {f.grupos === 1 ? 'grupo' : 'grupos'} sin
                profesor y {f.docentes === 0 ? 'nadie' : f.docentes} de guardia. {f.sinCubrir.length === 1 ? 'Queda sin cubrir' : `Quedan sin cubrir ${f.sinCubrir.length}:`}{' '}
                <strong>{f.sinCubrir.map((g) => etiquetaGrupo(g.grupo) + (g.aula ? ` (aula ${g.aula})` : '')).join(', ')}</strong>.
              </li>
            ))}
          </ul>
          <p className="text-xs font-semibold">El parte del día no se puede imprimir hasta que todos los grupos estén cubiertos.</p>
          <p className="text-xs">Asigne a un docente más de un grupo: en la guardia sin cubrir, elija quién la cubre en el desplegable «Cubre» (se indica quién cubre ya otro grupo a esa hora). Si el docente ya no falta, pulse «No hace falta».</p>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <h2 className="text-sm font-bold px-4 pt-4">{todas ? 'Guardias del día' : 'Sus guardias del día'}</h2>
        {!todas && (
          <p className="px-4 pt-1 text-xs text-slate-500">Se actualiza sola si alguien comunica una ausencia o cambia la que ya había.</p>
        )}
        {guardias === null ? (
          <p className="p-4 text-sm text-slate-500">Cargando…</p>
        ) : !lista.length ? (
          <p className="p-4 text-sm text-slate-500">{!todas || soloMias ? 'No tiene guardias asignadas este día.' : 'No hay ausencias registradas este día.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {lista.map((g) => <FilaGuardia key={g.id} g={g} todasDelDia={guardias || []} profesorado={profesorado} usuario={usuario} cuadrante={cuadrante} avisar={avisar} alCambiar={cargar} />)}
          </ul>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
        <h2 className="text-sm font-bold">{todas ? 'Profesorado de guardia' : 'Sus horas de guardia'}</h2>
        {!cuadrante.length ? (
          <p className="text-sm text-slate-500">{todas
            ? 'No hay horas de guardia este día (se cargan en Panel del centro → Horarios: cuadrante de Dirección o PDF de Séneca).'
            : 'No tiene horas de guardia este día según su horario.'}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {cuadrante.map((f) => (
              <div key={f.desde + f.hasta} className={'rounded-xl border p-3 text-sm ' + (f.recreo ? 'border-amber-200 bg-amber-50/50' : 'border-slate-200')}>
                <div className="font-semibold tabular-nums">{f.desde}–{f.hasta}{f.recreo && <span className="ml-1.5 text-xs text-amber-800">Recreo</span>}</div>
                <div className="text-xs text-slate-600 mt-1">{todas
                  ? f.docentes.map((d) => d.nombre + (d.pac ? ' (aula PAC)' : '') + (ausentesHoy.has(d.email) ? ' (ausente)' : '')).join(' · ')
                  : (() => {
                      if (f.docentes.some((d) => d.email === usuario.email && d.pac)) return 'Guardia en el aula PAC';
                      const otros = f.docentes.filter((d) => d.email !== usuario.email && !d.pac);
                      return otros.length ? 'Con ' + otros.map((d) => d.nombre).join(' · ') : 'Usted solo';
                    })()}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
    </>
  );
}

/** Docentes con ausencia este día: no cuentan como «de guardia» aunque su horario lo diga (el reparto ya los salta). */
function ausentesDelDia(guardias: Guardia[]) {
  return new Set(guardias.map((g) => g.ausenteEmail).filter(Boolean) as string[]);
}

/** Horas con algún grupo sin cubrir porque no hay bastantes docentes de guardia libres (solo Jefatura/Dirección). */
function horasSinCubrir(guardias: Guardia[], cuadrante: FranjaCuadrante[]) {
  const ausentes = ausentesDelDia(guardias);
  const horas = new Map<string, { desde: string; hasta: string; grupos: number; docentes: number; sinCubrir: Guardia[] }>();
  for (const g of guardias) {
    if (g.propia) continue;
    const k = g.desde + '-' + g.hasta;
    if (!horas.has(k)) {
      // Los del aula PAC no cubren ausencias (cuadrante de Dirección)
      const docentes = new Set(cuadrante.filter((f) => !f.recreo && f.desde < g.hasta && g.desde < f.hasta).flatMap((f) => f.docentes.filter((d) => !d.pac).map((d) => d.email))
        .filter((e) => !ausentes.has(e)));
      horas.set(k, { desde: g.desde, hasta: g.hasta, grupos: 0, docentes: docentes.size, sinCubrir: [] });
    }
    const h = horas.get(k)!;
    h.grupos++;
    if (!g.asignada) h.sinCubrir.push(g);
  }
  return [...horas.values()].filter((h) => h.sinCubrir.length).sort((a, b) => a.desde.localeCompare(b.desde));
}

/** Parte diario de guardias para imprimir (Jefatura/Dirección). Solo se ve al imprimir. Sin motivos de ausencia. */
function ParteDia({ fecha, guardias, cuadrante }: { fecha: string; guardias: Guardia[]; cuadrante: FranjaCuadrante[] }) {
  const celda = 'border border-slate-400 px-2 py-1 align-top';
  const sinCubrir = guardias.filter((g) => !g.asignada).length;
  const ausentes = ausentesDelDia(guardias);
  return (
    <div className="hidden print:block text-black text-[11px]">
      <style>{'@page { size: A4 portrait; margin: 12mm; }'}</style>
      <div className="flex items-end justify-between border-b-2 border-black pb-1 mb-3">
        <div>
          <div className="text-base font-bold">Parte de guardias</div>
          <div className="capitalize text-sm">{fechaLarga(fecha)}</div>
        </div>
        <div className="text-right">IES Blas Infante · Córdoba</div>
      </div>
      {!guardias.length ? (
        <p>No hay ausencias registradas este día.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-100">
              <th className={celda + ' text-left w-20'}>Hora</th>
              <th className={celda + ' text-left'}>Grupo</th>
              <th className={celda + ' text-left w-14'}>Aula</th>
              <th className={celda + ' text-left'}>Docente ausente</th>
              <th className={celda + ' text-left'}>Cubre</th>
              <th className={celda + ' text-left'}>Tarea</th>
            </tr>
          </thead>
          <tbody>
            {guardias.map((g) => (
              <tr key={g.id} className="break-inside-avoid">
                <td className={celda + ' tabular-nums whitespace-nowrap'}>{g.desde}–{g.hasta}</td>
                <td className={celda}>{etiquetaGrupo(g.grupo)}</td>
                <td className={celda}>{g.aula}</td>
                <td className={celda}>{g.ausente}</td>
                <td className={celda + (g.asignada ? '' : ' font-bold')}>{g.asignada ? g.asignadaNombre : 'SIN CUBRIR'}</td>
                <td className={celda}>{(g.tarea || '').slice(0, 160)}{(g.tarea || '').length > 160 ? '…' : ''}{g.archivo ? ' (archivo adjunto)' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {sinCubrir > 0 && <p className="mt-2 font-bold">{sinCubrir} {sinCubrir === 1 ? 'hora sin cubrir' : 'horas sin cubrir'}.</p>}
      {/* Las guardias de recreo no salen en el parte impreso (decisión de Miguel Ángel, 09/12/2026) */}
      {cuadrante.some((f) => !f.recreo) && (
        <div className="mt-4">
          <div className="font-bold mb-1">Profesorado de guardia</div>
          {cuadrante.filter((f) => !f.recreo).map((f) => (
            <div key={f.desde + f.hasta}><span className="tabular-nums font-semibold">{f.desde}–{f.hasta}{f.recreo ? ' (recreo)' : ''}:</span> {f.docentes.map((d) => d.nombre + (d.pac ? ' (aula PAC)' : '') + (ausentes.has(d.email) ? ' (ausente)' : '')).join(' · ')}</div>
          ))}
        </div>
      )}
      <div className="mt-6 text-[10px] text-slate-600">Impreso el {new Date().toLocaleString('es-ES')}</div>
    </div>
  );
}

interface FilaProps { g: Guardia; todasDelDia: Guardia[]; profesorado: { email: string; nombre: string }[]; usuario: UsuarioGuardias; cuadrante: FranjaCuadrante[]; avisar: Avisar; alCambiar: () => void }

function FilaGuardia({ g, todasDelDia, profesorado, usuario, cuadrante, avisar, alCambiar }: FilaProps) {
  const [abierta, setAbierta] = useState(false);
  const [incidencias, setIncidencias] = useState(g.incidencias);
  const [ocupado, setOcupado] = useState(false);
  // Jefatura/Dirección gestiona la guardia desde la propia fila (no la de su propia ausencia)
  const gestiona = usuario.jefatura && !g.propia;
  const deGuardia = cuadrante.filter((f) => !f.recreo && f.desde < g.hasta && g.desde < f.hasta).flatMap((f) => f.docentes.filter((d) => !d.pac));

  async function accion(nombre: string, datos: Record<string, unknown>, ok: string) {
    setOcupado(true);
    const r = await llamarApi(nombre, { id: g.id, ...datos });
    setOcupado(false);
    avisar(r.ok ? ok : r.mensaje || 'No se ha podido guardar.', !r.ok);
    if (r.ok) alCambiar();
  }

  /**
   * Jefatura/Dirección (17/12/2026, petición de Miguel Ángel): quitar esta hora porque ya no hace falta cubrirla (el
   * docente ha vuelto antes…). Si a la misma ausencia le quedan horas después ese día, ofrece quitarlas también.
   * Usa «quitarHora» del servidor: si no quedan horas, la ausencia se anula sola.
   */
  async function noHaceFalta() {
    if (!confirm(`¿Quitar la guardia de ${g.desde} a ${g.hasta} (${etiquetaGrupo(g.grupo)}, ausente: ${g.ausente || '—'})? Ya no hará falta cubrirla.`)) return;
    const siguientes = g.idAusencia
      ? todasDelDia.filter((o) => o.id !== g.id && o.idAusencia === g.idAusencia && o.desde > g.desde && o.estado !== 'HECHA')
        .sort((a, b) => a.desde.localeCompare(b.desde))
      : [];
    const tambien = siguientes.length > 0 && confirm(
      `${g.ausente || 'Este docente'} tiene ${siguientes.length === 1 ? 'otra hora' : siguientes.length + ' horas'} más tarde este día (` +
      siguientes.map((o) => o.desde).join(', ') + `).\n\n¿Quitar también ${siguientes.length === 1 ? 'esa' : 'esas'}?\n` +
      'Aceptar: quitar todas. Cancelar: quitar solo esta.');
    const ids = [g.id, ...(tambien ? siguientes.map((o) => o.id) : [])];
    setOcupado(true);
    let quitadas = 0;
    let anulada = false;
    let error = '';
    for (const id of ids) {
      const r = await llamarApi<{ ausenciaAnulada?: boolean }>('quitarHora', { id });
      if (!r.ok) { error = r.mensaje || 'No se ha podido quitar la hora.'; break; }
      quitadas++;
      if (r.ausenciaAnulada) anulada = true;
    }
    setOcupado(false);
    if (error) avisar(quitadas ? `Se han quitado ${quitadas} de ${ids.length} horas. ${error}` : error, true);
    else avisar((quitadas === 1 ? 'Guardia quitada.' : `${quitadas} guardias quitadas.`) + (anulada ? ' No le quedan horas: la ausencia se ha anulado.' : ''));
    if (quitadas) alCambiar();
  }

  async function descargar() {
    const r = await llamarApi<{ nombre: string; tipo: string; base64: string }>('descargarTarea', { id: g.id }, 60000);
    if (!r.ok) { avisar(r.mensaje || 'No se ha podido descargar.', true); return; }
    descargarBase64(r.nombre, r.tipo, r.base64);
  }

  return (
    <li className={'p-4 ' + (g.mia ? 'bg-sky-50/60' : '')}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-24 shrink-0 font-semibold tabular-nums text-sm">{g.desde}–{g.hasta}</div>
        <div className="flex-1 min-w-48 text-sm">
          <div className="font-semibold">{etiquetaGrupo(g.grupo)}{g.aula && <span className="font-normal text-slate-500"> · Aula {g.aula}</span>}</div>
          <div className="text-xs text-slate-500">Ausente: {g.ausente}{g.motivo !== undefined && g.motivo && <span> · Motivo: {g.motivo}</span>}</div>
        </div>
        {gestiona ? (
          <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
            {g.estado === 'HECHA' ? (
              <div className="text-right">
                <div className="text-slate-700">{g.asignadaNombre}</div>
                <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1 justify-end"><CheckCircle2 className="w-3.5 h-3.5" /> Hecha</div>
              </div>
            ) : (
              <label className={'flex items-center gap-1.5 text-xs font-semibold ' + (g.asignada ? 'text-slate-600' : 'text-red-700')}>
                <UserCog className="w-4 h-4" /> Cubre:
                <SelectorCubre g={g} todasDelDia={todasDelDia} profesorado={profesorado} deGuardia={deGuardia} disabled={ocupado}
                  alElegir={(email) => accion('asignar', { email }, email ? 'Guardia reasignada.' : 'Guardia sin cubrir.')} />
              </label>
            )}
            {g.estado === 'HECHA' ? (
              <button disabled={ocupado} onClick={() => accion('marcarHecha', { incidencias: g.incidencias, hecha: false }, 'Guardia pendiente de nuevo.')}
                className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                <Undo2 className="w-4 h-4" /> Deshacer
              </button>
            ) : (
              <>
                <button disabled={ocupado || !g.asignada} onClick={() => accion('marcarHecha', { incidencias: g.incidencias, hecha: true }, 'Guardia marcada como hecha.')}
                  title={g.asignada ? 'Marcar como hecha' : 'Primero elija quién la cubre'}
                  className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-40">
                  <CheckCircle2 className="w-4 h-4" /> Hecha
                </button>
                <button disabled={ocupado} onClick={noHaceFalta} title="El docente ya no falta: quitar esta guardia"
                  className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-xl border border-red-200 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                  <XCircle className="w-4 h-4" /> No hace falta
                </button>
              </>
            )}
          </div>
        ) : (
        <div className="text-sm text-right">
          {g.propia ? (
            <div className="text-slate-500">Su ausencia</div>
          ) : g.asignada ? (
            <div className={g.mia ? 'font-bold text-sky-800' : 'text-slate-700'}>{g.mia ? 'Le toca a usted' : g.asignadaNombre}</div>
          ) : (
            <div className="font-bold text-red-700">Sin cubrir</div>
          )}
          {g.estado === 'HECHA' && <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1 justify-end"><CheckCircle2 className="w-3.5 h-3.5" /> Hecha</div>}
        </div>
        )}
        <button onClick={() => setAbierta(!abierta)} className="min-h-[40px] px-3 rounded-xl border border-sky-200 text-sm font-semibold text-sky-700 hover:bg-sky-50 self-center">
          {abierta ? 'Cerrar' : 'Tarea'}
        </button>
      </div>
      {abierta && (
        <div className="mt-3 ml-0 sm:ml-24 space-y-3 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 whitespace-pre-wrap">{g.tarea || <span className="text-slate-500">Sin tarea escrita.</span>}</div>
          {g.archivo && (
            <button onClick={descargar} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50">
              <Download className="w-4 h-4" /> {g.archivo}
            </button>
          )}
          {(g.mia || usuario.jefatura) && g.asignada && (
            <div className="space-y-2">
              <textarea value={incidencias} onChange={(e) => setIncidencias(e.target.value)} rows={2} maxLength={2000}
                placeholder="Incidencias (opcional)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              <div className="flex flex-wrap gap-2">
                <button disabled={ocupado} onClick={() => accion('marcarHecha', { incidencias, hecha: true }, 'Guardia marcada como hecha.')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50">
                  <CheckCircle2 className="w-4 h-4" /> {g.estado === 'HECHA' ? 'Guardar incidencias' : gestiona ? 'Guardar incidencias y marcar como hecha' : 'Marcar como hecha'}
                </button>
                {g.estado === 'HECHA' && !gestiona && (
                  <button disabled={ocupado} onClick={() => accion('marcarHecha', { incidencias, hecha: false }, 'Guardia pendiente de nuevo.')}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50">Deshacer</button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

interface SelectorProps {
  g: Guardia; todasDelDia: Guardia[]; profesorado: { email: string; nombre: string }[];
  deGuardia: { email: string; nombre: string }[]; disabled: boolean; alElegir: (email: string) => void;
}

/** Desplegable «Cubre» de Jefatura/Dirección: primero quien está de guardia a esa hora (libre o qué grupo cubre ya). */
function SelectorCubre({ g, todasDelDia, profesorado, deGuardia, disabled, alElegir }: SelectorProps) {
  return (
    <select value={g.asignada} disabled={disabled} onChange={(e) => alElegir(e.target.value)}
      aria-label={'Quién cubre ' + etiquetaGrupo(g.grupo) + ' de ' + g.desde + ' a ' + g.hasta}
      className={'max-w-56 rounded-lg border px-2 py-1.5 text-xs font-normal ' + (g.asignada ? 'border-slate-200 text-slate-800' : 'border-red-300 bg-red-50 text-red-800 font-semibold')}>
      <option value="">Sin cubrir</option>
      <optgroup label="De guardia a esa hora">
        {deGuardia.map((d) => {
          const otra = todasDelDia.find((o) => o.id !== g.id && o.asignada === d.email && o.desde < g.hasta && g.desde < o.hasta);
          return <option key={d.email} value={d.email}>{d.nombre} {otra ? `(ya cubre ${etiquetaGrupo(otra.grupo)})` : '(libre)'}</option>;
        })}
      </optgroup>
      {profesorado.length > 0 && (
        <optgroup label="Otro docente">
          {profesorado.filter((d) => !deGuardia.some((x) => x.email === d.email)).map((d) => <option key={d.email} value={d.email}>{d.nombre}</option>)}
        </optgroup>
      )}
      {g.asignada && !deGuardia.some((d) => d.email === g.asignada) && !profesorado.some((d) => d.email === g.asignada) && <option value={g.asignada}>{g.asignadaNombre}</option>}
    </select>
  );
}
