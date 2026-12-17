import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, CalendarRange, Clock, DatabaseBackup, Power, GraduationCap, Layers, ShieldCheck, Users } from 'lucide-react';
import { llamarApi, conHorarioEfectivo, type DocentePanel, type FilaHorario, type HorarioPendiente, type Sustitucion } from './api';
import Profesorado from './components/Profesorado';
import Horarios from './components/Horarios';
import type { CuadranteGuardado } from './components/CuadranteDireccion';
import CursoEscolar, { type CursoArchivado } from './components/CursoEscolar';
import Grupos from './components/Grupos';
import { aplicarGruposCentro, type GrupoCentro } from '../../nucleo/grupos';
import HorarioNormas from './components/HorarioNormas';
import Modulos from './components/Modulos';
import { aplicarModulosCentro, type IdModuloOpcional } from '../../nucleo/modulos';
import { aplicarNormasCentro, type NormasCentro } from '../../nucleo/jornada';

// Gestión de profesorado, alumnado y copias: usa las pantallas de convivencia (se cargan al abrirla)
const GestionDatos = lazy(() => import('./components/GestionDatos'));

type Pestana = 'profesorado' | 'permisos' | 'horarios' | 'grupos' | 'normas' | 'modulos' | 'alumnado' | 'copias' | 'curso';

export interface AvisoPanel { texto: string; error: boolean; id: number }

export default function App() {
  const [pestana, setPestana] = useState<Pestana>('profesorado');
  const [profesores, setProfesores] = useState<DocentePanel[] | null>(null);
  const [horarios, setHorarios] = useState<FilaHorario[]>([]);
  const [equivalencias, setEquivalencias] = useState<Record<string, string>>({});
  const [correspondencias, setCorrespondencias] = useState<Record<string, string>>({});
  const [pendientes, setPendientes] = useState<HorarioPendiente[]>([]);
  const [sustituciones, setSustituciones] = useState<Sustitucion[]>([]);
  const [cuadrante, setCuadrante] = useState<CuadranteGuardado | null>(null);
  const [curso, setCurso] = useState('');
  const [archivados, setArchivados] = useState<CursoArchivado[]>([]);
  const [grupos, setGrupos] = useState<GrupoCentro[] | null>(null);
  const [alumnosPorGrupo, setAlumnosPorGrupo] = useState<Record<string, number>>({});
  const [versionGrupos, setVersionGrupos] = useState(0);
  const [normas, setNormas] = useState<NormasCentro | null>(null);
  const [modulos, setModulos] = useState<Record<IdModuloOpcional, boolean> | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState<AvisoPanel | null>(null);

  const avisar = useCallback((texto: string, esError = false) => setAviso({ texto, error: esError, id: Date.now() }), []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  const cargar = useCallback(async () => {
    const r = await llamarApi('panelLeer');
    if (!r.ok) { setError(r.error || 'No se han podido cargar los datos del centro.'); return; }
    setError('');
    setProfesores(r.profesores as DocentePanel[]);
    setHorarios(r.horarios as FilaHorario[]);
    setEquivalencias((r.equivalencias || {}) as Record<string, string>);
    setCorrespondencias((r.correspondencias || {}) as Record<string, string>);
    setPendientes((r.pendientes || []) as HorarioPendiente[]);
    setSustituciones((r.sustituciones || []) as Sustitucion[]);
    setCuadrante((r.cuadranteGuardias || null) as CuadranteGuardado | null);
    setCurso(String(r.curso || ''));
    setArchivados((r.cursosArchivados || []) as CursoArchivado[]);
    // Grupos del centro: se ponen en uso para todo el panel (horarios, alumnado…)
    aplicarGruposCentro(r.grupos ?? null);
    setGrupos((r.grupos || null) as GrupoCentro[] | null);
    setAlumnosPorGrupo((r.alumnosPorGrupo || {}) as Record<string, number>);
    setVersionGrupos((v) => v + 1);
    // Horario del centro y normas de Salidas
    aplicarNormasCentro(r.normas ?? null);
    setNormas((r.normas || null) as NormasCentro | null);
    if (r.modulos) aplicarModulosCentro(r.modulos);
    setModulos((r.modulos || null) as Record<IdModuloOpcional, boolean> | null);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const boton = (p: Pestana, texto: string, Icono: typeof Users) => (
    <button onClick={() => setPestana(p)}
      className={'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all ' +
        (pestana === p ? 'bg-sky-50 border-sky-200 text-sky-950' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50')}>
      <Icono className="w-4 h-4 text-sky-600" />
      <span>{texto}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <h1 className="font-bold text-sky-950">Panel del centro</h1>
            <p className="text-[11px] text-slate-500">Datos comunes a todos los módulos de la intranet</p>
          </div>
          <nav className="flex flex-wrap gap-1.5">
            {boton('profesorado', 'Profesorado', Users)}
            {boton('permisos', 'Permisos', ShieldCheck)}
            {boton('horarios', 'Horarios', CalendarClock)}
            {boton('grupos', 'Grupos', Layers)}
            {boton('normas', 'Horario y normas', Clock)}
            {boton('alumnado', 'Alumnado', GraduationCap)}
            {boton('modulos', 'Módulos', Power)}
            {boton('copias', 'Copias de seguridad', DatabaseBackup)}
            {boton('curso', 'Curso escolar', CalendarRange)}
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-4 space-y-4">
        {profesores && (() => {
          // Aviso permanente: se quita solo cuando ya no queda nada pendiente
          const conHorario = conHorarioEfectivo(horarios, sustituciones);
          const sinHorario = profesores.filter((p) => p.estado !== 'INACTIVO' && !conHorario.has(p.email.toLowerCase())).length;
          if (!sinHorario && !pendientes.length) return null;
          const partes = [
            sinHorario ? sinHorario + (sinHorario === 1 ? ' docente sin horario' : ' docentes sin horario') : '',
            pendientes.length ? pendientes.length + (pendientes.length === 1 ? ' horario de Séneca sin docente' : ' horarios de Séneca sin docente') : '',
          ].filter(Boolean);
          return (
            <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="mr-auto font-semibold">{partes.join(' · ')}</span>
              {pestana !== 'horarios' && (
                <button onClick={() => setPestana('horarios')} className="text-xs font-semibold text-sky-700 hover:underline">Resolver en Horarios</button>
              )}
            </div>
          );
        })()}
        {pestana === 'profesorado' || pestana === 'alumnado' || pestana === 'copias' ? (
          <Suspense fallback={<div className="p-10 text-center text-slate-500">Cargando…</div>}>
            <GestionDatos key={pestana} seccion={pestana} alCambiar={cargar}
              conHorario={profesores ? conHorarioEfectivo(horarios, sustituciones) : undefined} />
          </Suspense>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-2xl p-6 text-center text-sm text-red-700">{error}</div>
        ) : profesores === null ? (
          <div className="p-10 text-center text-slate-500">Cargando…</div>
        ) : pestana === 'curso' ? (
          <CursoEscolar curso={curso} archivados={archivados} profesores={profesores} sustituciones={sustituciones} avisar={avisar} alCambiar={cargar} irAAlumnado={() => setPestana('alumnado')} />
        ) : pestana === 'grupos' ? (
          <Grupos key={versionGrupos} guardados={grupos} alumnosPorGrupo={alumnosPorGrupo} avisar={avisar} alGuardar={cargar} />
        ) : pestana === 'normas' ? (
          <HorarioNormas key={versionGrupos} guardadas={normas} avisar={avisar} alGuardar={cargar} />
        ) : pestana === 'modulos' ? (
          <Modulos key={versionGrupos} modulos={modulos} avisar={avisar} alGuardar={cargar} />
        ) : pestana === 'permisos' ? (
          <Profesorado profesores={profesores} horarios={horarios} sustituciones={sustituciones} avisar={avisar} alCambiar={setProfesores} />
        ) : (
          <Horarios profesores={profesores} horarios={horarios} pendientes={pendientes} sustituciones={sustituciones} equivalencias={equivalencias} correspondencias={correspondencias} cuadrante={cuadrante} avisar={avisar} alGuardar={cargar} />
        )}
      </main>
      {aviso && (
        <div role="status" className={'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-md px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium ' +
          (aviso.error ? 'bg-red-600 text-white' : 'bg-slate-900 text-white')}>
          {aviso.texto}
        </div>
      )}
    </div>
  );
}
