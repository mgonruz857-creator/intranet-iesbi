import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Printer, Save, X } from 'lucide-react';
import { llamarApi, etiquetaGrupo, type FilaHorario, type HorariosGruposGuardados } from '../api';
import { identificarAbreviaturas } from './CompararGuardias';
import { compararHorariosGrupos, grupoAutomatico, type AvisoGrupo, type HoraDocente, type HorarioGrupo, type HorariosGrupos, type TipoAvisoGrupo } from '../../../nucleo/seneca/horarioSeneca';

const DIA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

/** Un docente al que se puede reconocer por el nombre de la leyenda de Séneca. */
export interface PersonaGrupos { clave: string; nombre: string; nombres: string[] }

/** Horarios de grupos guardados en el servidor → el mismo formato que da el lector del PDF. */
export function gruposDeGuardados(g: HorariosGruposGuardados): HorariosGrupos {
  const franjas = new Map<string, { desde: string; hasta: string }>();
  g.grupos.forEach((x) => x.clases.forEach((c) => franjas.set(c[1], { desde: c[1], hasta: c[2] })));
  const todas = [...franjas.values()].sort((a, b) => a.desde.localeCompare(b.desde));
  return {
    grupos: g.grupos.map((x) => {
      const tramos = new Map<string, HorarioGrupo['tramos'][number]>();
      x.clases.forEach(([dia, desde, hasta, asignatura, profesor, aula]) => {
        const k = dia + '|' + desde;
        if (!tramos.has(k)) tramos.set(k, { dia, desde, hasta, clases: [] });
        tramos.get(k)!.clases.push({ asignatura, profesor, aula });
      });
      return { grupo: x.nombre, tutor: x.tutor, franjas: todas, tramos: [...tramos.values()] };
    }),
    profesores: Object.fromEntries(Object.entries(g.profesores).map(([k, v]) => [k, v.nombre])),
    asignaturas: g.asignaturas,
  };
}

/** Horas guardadas del profesorado en el formato de la comprobación. */
export function horasDeGuardados(horarios: FilaHorario[]): HoraDocente[] {
  return horarios.map((f) => ({ docente: String(f[0]).toLowerCase(), dia: f[1], desde: f[2], hasta: f[3], grupo: f[4], aula: f[5] || '' }));
}

const TITULOS: Record<TipoAvisoGrupo, { titulo: string; ayuda: string }> = {
  'guardia': { titulo: 'Clase y guardia a la vez', ayuda: 'El horario del grupo dice que el docente le da clase, pero en su horario a esa hora tiene guardia.' },
  'no-en-docente': { titulo: 'Clases del grupo que no están en el horario del docente', ayuda: 'El grupo tiene clase con ese docente, pero en el horario del docente esa hora está libre.' },
  'no-en-grupo': { titulo: 'Clases del docente que no están en el horario del grupo', ayuda: 'El docente tiene ese grupo a esa hora, pero el horario del grupo no lo dice.' },
  'aula': { titulo: 'Aulas distintas', ayuda: 'Los dos horarios dicen aulas distintas para la misma clase.' },
  'hueco': { titulo: 'Horas sin clase en medio de la mañana', ayuda: 'El grupo no tiene ninguna clase a esa hora, pero sí antes y después.' },
};
const ORDEN_TIPOS: TipoAvisoGrupo[] = ['guardia', 'no-en-docente', 'no-en-grupo', 'aula', 'hueco'];

interface ComprobarProps {
  leidos: HorariosGrupos;
  /** 'pdf': recién leídos (se pueden guardar); 'guardados': los que ya están en el servidor. */
  origenGrupos: 'pdf' | 'guardados';
  guardados: HorariosGruposGuardados | null;
  personas: PersonaGrupos[];
  horas: HoraDocente[];
  origenHoras: 'pdf' | 'guardados';
  /** Grupo de Séneca → grupo de la intranet que se eligió antes (equivalencias del servidor). */
  equivalencias: Record<string, string>;
  grupos: string[];
  avisar: (texto: string, error?: boolean) => void;
  alGuardar: () => void;
  alCerrar: () => void;
}

/**
 * Horarios de grupos de Séneca: correspondencias (grupo y docente), comprobación con los horarios del
 * profesorado (solo avisa, no cambia nada) y, si vienen del PDF, el botón para guardarlos.
 */
export function ComprobarGrupos({ leidos, origenGrupos, guardados, personas, horas, origenHoras, equivalencias, grupos, avisar, alGuardar, alCerrar }: ComprobarProps) {
  const [codigoElegido, setCodigoElegido] = useState<Record<string, string>>({});
  const [docenteElegido, setDocenteElegido] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const recordadoGrupo = useMemo(() => Object.fromEntries((guardados?.grupos || []).map((g) => [g.nombre, g.codigo])), [guardados]);
  const codigoDe = (nombre: string) => codigoElegido[nombre] ?? recordadoGrupo[nombre] ?? equivalencias[nombre] ?? grupoAutomatico(nombre, grupos);

  const deAlta = useMemo(() => new Set(personas.map((p) => p.clave)), [personas]);
  const automatico = useMemo(() => {
    const auto = identificarAbreviaturas(leidos.profesores, personas);
    // Lo que se eligió a mano la última vez (guardado con el correo) manda sobre lo automático
    Object.entries(guardados?.profesores || {}).forEach(([a, v]) => { if (v.email && deAlta.has(v.email)) auto[a] = v.email; });
    return auto;
  }, [leidos, personas, guardados, deAlta]);
  const docenteDe = (abrev: string) => (abrev in docenteElegido ? docenteElegido[abrev] : automatico[abrev] || '');

  // Abreviaturas que salen en las casillas, con cuántas clases tienen
  const clasesPorDocente = useMemo(() => {
    const n: Record<string, number> = {};
    leidos.grupos.forEach((g) => g.tramos.forEach((t) => t.clases.forEach((c) => { n[c.profesor] = (n[c.profesor] || 0) + 1; })));
    return n;
  }, [leidos]);
  const sinIdentificar = Object.keys(clasesPorDocente).filter((a) => !docenteDe(a)).sort();
  const nombreGrupos = leidos.grupos.map((g) => g.grupo);
  const sinGrupo = nombreGrupos.filter((n) => !codigoDe(n));

  const avisos = useMemo(() => compararHorariosGrupos(leidos.grupos, docenteDe, codigoDe, horas),
    [leidos, horas, codigoElegido, docenteElegido, automatico, recordadoGrupo]); // eslint-disable-line react-hooks/exhaustive-deps

  const nombrePersona = (clave: string) => personas.find((p) => p.clave === clave)?.nombre || clave;
  const nombreAsig = (a: string) => leidos.asignaturas[a] || a;
  const totalClases = Object.values(clasesPorDocente).reduce((a, b) => a + b, 0);

  async function guardar() {
    setGuardando(true);
    const profesores: Record<string, { nombre: string; email: string }> = {};
    Object.keys(clasesPorDocente).forEach((a) => {
      const d = docenteDe(a);
      profesores[a] = { nombre: leidos.profesores[a] || '', email: d.includes('@') ? d : '' };
    });
    const r = await llamarApi('guardarHorariosGrupos', {
      grupos: leidos.grupos.map((g) => ({
        nombre: g.grupo, codigo: codigoDe(g.grupo), tutor: g.tutor,
        clases: g.tramos.flatMap((t) => t.clases.map((c) => [t.dia, t.desde, t.hasta, c.asignatura, c.profesor, c.aula])),
      })),
      asignaturas: leidos.asignaturas, profesores,
    }, 60000);
    setGuardando(false);
    if (!r.ok) { avisar(r.error || 'No se han podido guardar los horarios de grupos.', true); return; }
    avisar('Horarios de grupos guardados: ' + r.grupos + ' grupos.');
    alGuardar();
    alCerrar();
  }

  const porTipo = ORDEN_TIPOS.map((tipo) => ({ tipo, lista: avisos.filter((a) => a.tipo === tipo) })).filter((x) => x.lista.length);
  const todoBien = !avisos.length && !sinIdentificar.length;
  const textoGrupo = (a: AvisoGrupo) => etiquetaGrupo(a.grupo);

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-3 text-sm">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <h3 className="text-sm font-bold">Horarios de grupos de Séneca{origenGrupos === 'pdf' ? `: ${nombreGrupos.length} grupos leídos (${totalClases} clases)` : ''}</h3>
          <p className="text-xs text-slate-600">
            Se comparan {origenGrupos === 'pdf' ? 'los horarios de grupos que acaba de subir' : 'los horarios de grupos guardados'} con{' '}
            {origenHoras === 'pdf' ? 'el PDF de horarios del profesorado que acaba de subir' : 'los horarios del profesorado ya guardados'}.
            El recreo no entra. Solo es un aviso: no se cambia nada; si algo no cuadra, corríjalo en Séneca y vuelva a subir los PDF.
          </p>
        </div>
        <button onClick={alCerrar} title="Cerrar" className="p-1 rounded-lg hover:bg-slate-200 text-slate-500"><X className="w-4 h-4" /></button>
      </div>

      {!horas.length ? (
        <p className="text-xs text-amber-900">Aún no hay horarios del profesorado para comparar. Suba también el PDF «Horarios de profesores».</p>
      ) : (
        <p className={'flex items-center gap-1.5 font-semibold ' + (todoBien ? 'text-emerald-800' : 'text-amber-900')}>
          {todoBien ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {todoBien ? 'Todo cuadra entre los horarios de grupos y los del profesorado.'
            : `${avisos.length} avisos` + (sinIdentificar.length ? ` · ${sinIdentificar.length} docentes sin identificar (sus clases no se comparan)` : '') + '.'}
        </p>
      )}

      {sinIdentificar.length > 0 && (
        <details className="text-xs" open={sinIdentificar.length <= 10}>
          <summary className="cursor-pointer font-bold text-slate-700">Docentes sin identificar ({sinIdentificar.length}): elija quién es cada uno</summary>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {sinIdentificar.map((a) => (
              <div key={a} className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5">
                <span className="flex-1 min-w-0"><b className="font-mono">{a}</b> · {leidos.profesores[a] || 'sin nombre en la leyenda'} · {clasesPorDocente[a]} clases</span>
                <select value={docenteDe(a)} onChange={(e) => setDocenteElegido({ ...docenteElegido, [a]: e.target.value })}
                  className="rounded-lg border border-slate-200 px-1.5 py-1 max-w-[50%]" aria-label={'Docente para ' + a}>
                  <option value="">— Sin identificar —</option>
                  {personas.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
                </select>
              </div>
            ))}
          </div>
        </details>
      )}

      <details className="text-xs" open={sinGrupo.length > 0}>
        <summary className="cursor-pointer font-bold text-slate-700">
          Grupos de Séneca → grupos de la intranet{sinGrupo.length ? ` (${sinGrupo.length} sin grupo: no se comparan)` : ''}
        </summary>
        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {nombreGrupos.map((n) => (
            <div key={n} className={'flex items-center gap-2 rounded-lg border px-2 py-1.5 ' + (codigoDe(n) ? 'border-slate-200 bg-white' : 'border-amber-200 bg-amber-50')}>
              <span className="font-semibold flex-1 min-w-0 truncate" title={n}>{n}</span>
              <select value={codigoDe(n)} onChange={(e) => setCodigoElegido({ ...codigoElegido, [n]: e.target.value })}
                className="rounded-lg border border-slate-200 px-1.5 py-1" aria-label={'Grupo para ' + n}>
                <option value="">— No es un grupo —</option>
                {grupos.map((g) => <option key={g} value={g}>{etiquetaGrupo(g)}</option>)}
              </select>
            </div>
          ))}
        </div>
      </details>

      {horas.length > 0 && porTipo.map(({ tipo, lista }) => (
        <details key={tipo} className="text-xs" open={lista.length <= 15}>
          <summary className="cursor-pointer font-bold text-slate-700">{TITULOS[tipo].titulo} ({lista.length})</summary>
          <p className="mt-1 text-slate-500">{TITULOS[tipo].ayuda}</p>
          <div className="mt-1.5 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full">
              <thead className="bg-slate-100 text-left sticky top-0">
                <tr><th className="p-2">Grupo</th><th className="p-2">Día y hora</th>{tipo !== 'hueco' && <th className="p-2">Docente</th>}{tipo !== 'hueco' && <th className="p-2">{tipo === 'aula' ? 'Aulas' : tipo === 'no-en-grupo' ? 'Aula' : 'Asignatura'}</th>}</tr>
              </thead>
              <tbody>
                {lista.map((a, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="p-2 font-semibold">{textoGrupo(a)}</td>
                    <td className="p-2 whitespace-nowrap">{DIA[a.dia]} {a.desde}</td>
                    {tipo !== 'hueco' && <td className="p-2">{nombrePersona(a.docente)}</td>}
                    {tipo !== 'hueco' && <td className="p-2">{tipo === 'no-en-docente' || tipo === 'guardia' ? nombreAsig(a.detalle) : a.detalle}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}

      {origenGrupos === 'pdf' && (
        <div className="flex flex-wrap gap-2 justify-end items-center">
          <p className="text-xs text-slate-500 mr-auto">
            Al guardarlos se podrán consultar aquí abajo («Ver el horario de un grupo»). Los grupos que ya estaban se sustituyen.
          </p>
          <button onClick={alCerrar} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold hover:bg-slate-50">Descartar</button>
          <button onClick={guardar} disabled={guardando}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold disabled:opacity-50">
            <Save className="w-4 h-4" /> {guardando ? 'Guardando…' : 'Guardar horarios de grupos'}
          </button>
        </div>
      )}
    </section>
  );
}

// ───────── Ver el horario de un grupo ─────────

interface VerProps {
  guardados: HorariosGruposGuardados | null;
  /** Nombre de cada docente por su correo (los que están de alta). */
  nombreDocente: (email: string) => string;
  /** Para la comprobación con lo guardado. */
  personas: PersonaGrupos[];
  horarios: FilaHorario[];
  equivalencias: Record<string, string>;
  grupos: string[];
  avisar: (texto: string, error?: boolean) => void;
}

/** Horario semanal de un grupo (asignatura, docente y aula), con lo guardado del PDF de Séneca. Imprimible. */
export function VerHorarioGrupo({ guardados, nombreDocente, personas, horarios, equivalencias, grupos, avisar }: VerProps) {
  const [nombre, setNombre] = useState('');
  const [comprobar, setComprobar] = useState(false);
  const lista = useMemo(() => [...(guardados?.grupos || [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })), [guardados]);
  const leidos = useMemo(() => (guardados ? gruposDeGuardados(guardados) : null), [guardados]);
  const grupo = lista.find((g) => g.nombre === nombre);

  const docente = (abrev: string) => {
    const p = guardados?.profesores[abrev];
    return (p?.email && nombreDocente(p.email)) || p?.nombre || abrev;
  };
  const asignatura = (a: string) => guardados?.asignaturas[a] || a;
  // Filas: las horas del centro (las de todos los grupos), para que las horas libres también se vean
  const franjas = useMemo(() => [...new Set(lista.flatMap((g) => g.clases.map((c) => c[1] + '-' + c[2])))].sort(), [lista]);

  return (
    <section id="horario-grupo" className="bg-white border border-slate-200 rounded-2xl p-4 text-sm space-y-3 print:border-0 print:p-0">
      <style>{'@media print { body * { visibility: hidden; } #horario-grupo, #horario-grupo * { visibility: visible; } #horario-grupo { position: absolute; left: 0; top: 0; width: 100%; } }'}</style>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <h2 className="text-sm font-bold mr-auto">Ver el horario de un grupo</h2>
        <select value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Grupo" disabled={!lista.length}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm bg-white max-w-xs">
          <option value="">{lista.length ? 'Elija un grupo…' : 'Sin horarios de grupos'}</option>
          {lista.map((g) => <option key={g.nombre} value={g.nombre}>{g.nombre}</option>)}
        </select>
        <button onClick={() => window.print()} disabled={!grupo}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-50">
          <Printer className="w-4 h-4" /> Imprimir
        </button>
      </div>
      {!lista.length && (
        <p className="text-xs text-slate-500 print:hidden">
          Suba arriba el PDF <b>Horarios de grupos</b> de Séneca y pulse «Guardar horarios de grupos».
        </p>
      )}
      {lista.length > 0 && !grupo && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 print:hidden">
          <span className="mr-auto">{lista.length} grupos guardados{guardados?.actualizado ? ' el ' + new Date(guardados.actualizado).toLocaleDateString('es-ES') : ''}.</span>
          <button onClick={() => setComprobar(!comprobar)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50">
            {comprobar ? 'Ocultar la comprobación' : 'Comprobar con los horarios del profesorado'}
          </button>
        </div>
      )}
      {comprobar && !grupo && leidos && (
        <ComprobarGrupos leidos={leidos} origenGrupos="guardados" guardados={guardados} personas={personas} horas={horasDeGuardados(horarios)}
          origenHoras="guardados" equivalencias={equivalencias} grupos={grupos} avisar={avisar} alGuardar={() => undefined} alCerrar={() => setComprobar(false)} />
      )}
      {grupo && (
        <>
          <div>
            <h3 className="text-sm font-bold">Horario de {grupo.nombre}{grupo.codigo && etiquetaGrupo(grupo.codigo) !== grupo.nombre ? ` (${etiquetaGrupo(grupo.codigo)})` : ''}</h3>
            {grupo.tutor && <p className="text-xs text-slate-500">Tutoría: {grupo.tutor}</p>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[640px] print:min-w-0">
              <thead>
                <tr>
                  <th className="border border-slate-200 bg-slate-50 px-2 py-1.5 w-24 text-left">Hora</th>
                  {DIAS.map((d) => <th key={d} className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-left">{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {franjas.map((f) => {
                  const [desde, hasta] = f.split('-');
                  return (
                    <tr key={f}>
                      <td className="border border-slate-200 px-2 py-1.5 tabular-nums font-semibold whitespace-nowrap align-top">{desde}–{hasta}</td>
                      {DIAS.map((_, i) => (
                        <td key={i} className="border border-slate-200 px-2 py-1.5 align-top">
                          {grupo.clases.filter((c) => c[0] === i + 1 && c[1] === desde).map((c, k) => (
                            <div key={k} className={k ? 'mt-1 pt-1 border-t border-slate-100' : ''}>
                              <div className="font-semibold">{asignatura(c[3])}</div>
                              <div className="text-slate-600">{docente(c[4])}{c[5] && <span className="text-slate-500"> · {c[5]}</span>}</div>
                            </div>
                          ))}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 print:hidden">
            En las horas con varias clases (desdobles y optativas) el grupo se reparte. Los nombres vienen de Séneca, que los corta.
          </p>
        </>
      )}
    </section>
  );
}
