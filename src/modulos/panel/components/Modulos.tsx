import { useState } from 'react';
import { CalendarClock, DoorOpen, Save } from 'lucide-react';
import { llamarApi } from '../api';
import { aplicarModulosCentro, type IdModuloOpcional } from '../../../nucleo/modulos';

interface Props {
  /** Estado actual según el servidor (null si es un servidor antiguo que no lo manda). */
  modulos: Record<IdModuloOpcional, boolean> | null;
  avisar: (texto: string, error?: boolean) => void;
  alGuardar: () => void;
}

const LISTA: { id: IdModuloOpcional; nombre: string; texto: string; Icono: typeof DoorOpen }[] = [
  { id: 'salidas', nombre: 'Salidas al baño', texto: 'Autorizar y registrar las salidas del alumnado durante las clases.', Icono: DoorOpen },
  { id: 'guardias', nombre: 'Guardias', texto: 'Ausencias del profesorado, reparto de guardias y parte del día.', Icono: CalendarClock },
];

/**
 * Panel → Módulos (17/12/2026, fase 3 de «todo desde el panel»): enciende o apaga Salidas y Guardias para todo el
 * profesorado. Apagado = en la portada sale «Próximamente» y el servidor no atiende sus peticiones; sus datos se
 * conservan. Convivencia y el Panel están siempre encendidos.
 */
export default function Modulos({ modulos, avisar, alGuardar }: Props) {
  const [estado, setEstado] = useState<Record<IdModuloOpcional, boolean> | null>(modulos);
  const [guardando, setGuardando] = useState(false);

  if (!estado) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">
        El servidor todavía no permite encender y apagar módulos desde aquí: falta pegar el Intranet.gs nuevo.
      </section>
    );
  }
  const cambiado = !!modulos && LISTA.some(({ id }) => estado[id] !== modulos[id]);

  async function guardar() {
    if (!estado) return;
    const apagando = LISTA.filter(({ id }) => modulos?.[id] && !estado[id]).map((m) => m.nombre);
    if (apagando.length && !confirm(`¿Apagar ${apagando.join(' y ')}? El profesorado dejará de poder usarlo (los datos se conservan).`)) return;
    setGuardando(true);
    const r = await llamarApi('guardarModulos', { modulos: estado }, 60000);
    setGuardando(false);
    if (!r.ok) { avisar(r.error || 'No se han podido guardar los módulos.', true); return; }
    aplicarModulosCentro(r.modulos);
    avisar('Guardado. El profesorado lo verá al volver a entrar o recargar la página.');
    alGuardar();
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-sm">
      <div>
        <h2 className="text-sm font-bold">Módulos de la intranet</h2>
        <p className="text-xs text-slate-600 mt-1">
          Un módulo <strong>apagado</strong> sale como «Próximamente» en la portada y nadie puede usarlo; sus datos se
          conservan y vuelven a estar al encenderlo. Convivencia y el Panel están siempre encendidos.
        </p>
      </div>
      <ul className="space-y-2">
        {LISTA.map(({ id, nombre, texto, Icono }) => (
          <li key={id}>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <span className={`p-2 rounded-xl ${estado[id] ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-400'}`}>
                <Icono className="w-5 h-5" />
              </span>
              <span className="mr-auto">
                <span className="block font-semibold">{nombre}</span>
                <span className="block text-xs text-slate-500">{texto}</span>
              </span>
              <span className={`text-xs font-semibold ${estado[id] ? 'text-emerald-700' : 'text-slate-500'}`}>
                {estado[id] ? 'Encendido' : 'Apagado'}
              </span>
              <input type="checkbox" checked={estado[id]} onChange={(e) => setEstado({ ...estado, [id]: e.target.checked })}
                className="w-5 h-5" aria-label={`${nombre} encendido`} />
            </label>
          </li>
        ))}
      </ul>
      {cambiado && (
        <div className="flex justify-end">
          <button onClick={guardar} disabled={guardando}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /> {guardando ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      )}
    </section>
  );
}
