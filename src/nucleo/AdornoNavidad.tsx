import React from 'react';

/**
 * Adorno de Navidad de la portada: guirnalda de luces que parpadean, copos de nieve que caen, Papá Noel en trineo y los
 * Reyes Magos en camello cruzando la pantalla de vez en cuando, y un «¡Felices fiestas!».
 * Sale solo entre el 1 de diciembre y el 6 de enero (Reyes) de cada año, según la fecha del dispositivo: no hay que
 * tocar nada para quitarlo ni para que vuelva el curso que viene. No tapa ni bloquea nada (no recibe clics) y con
 * «reducir movimiento» activado en el dispositivo se queda quieto.
 */
export function esTemporadaNavidad(hoy: Date = new Date()): boolean {
  const mes = hoy.getMonth(); // 0 = enero, 11 = diciembre
  return mes === 11 || (mes === 0 && hoy.getDate() <= 6);
}

const COLORES = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#ec4899'];
const BOMBILLAS = 24;

// Copos con posición, tamaño y ritmo fijos (pseudoaleatorios) para que no cambien en cada pintado.
const COPOS = Array.from({ length: 28 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return {
    izquierda: r(1) * 100,
    tamano: 10 + r(2) * 12,
    duracion: 9 + r(3) * 9,
    retraso: -r(4) * 18,
    vaiven: 15 + r(5) * 25,
    opacidad: 0.35 + r(6) * 0.4,
  };
});

const ESTILOS = `
@keyframes navidad-caer {
  0% { transform: translate3d(0, -10vh, 0) rotate(0deg); }
  100% { transform: translate3d(0, 110vh, 0) rotate(360deg); }
}
@keyframes navidad-vaiven {
  0%, 100% { margin-left: 0; }
  50% { margin-left: var(--vaiven); }
}
@keyframes navidad-luz {
  0%, 100% { opacity: 1; filter: drop-shadow(0 0 4px currentColor); }
  50% { opacity: 0.35; filter: none; }
}
@keyframes navidad-balanceo {
  0%, 100% { transform: rotate(-4deg); }
  50% { transform: rotate(4deg); }
}
.navidad-copo { position: absolute; top: 0; color: #7dd3fc; animation: navidad-caer linear infinite; }
.navidad-copo > span { display: block; animation: navidad-vaiven ease-in-out infinite; }
.navidad-luz { animation: navidad-luz 1.6s ease-in-out infinite; }
.navidad-balanceo { display: inline-block; transform-origin: 50% 0; animation: navidad-balanceo 3s ease-in-out infinite; }
@keyframes navidad-cruzar {
  0% { transform: translateX(-24rem); }
  40%, 100% { transform: translateX(105vw); }
}
@keyframes navidad-volar {
  0%, 100% { transform: translateY(0) rotate(-3deg); }
  50% { transform: translateY(14px) rotate(3deg); }
}
@keyframes navidad-andar {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}
.navidad-viaje { position: absolute; left: 0; white-space: nowrap; transform: translateX(-24rem); animation: navidad-cruzar 50s linear infinite; }
.navidad-volar { display: inline-block; animation: navidad-volar 2.4s ease-in-out infinite; }
.navidad-andar { display: inline-block; animation: navidad-andar 0.8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .navidad-copo, .navidad-copo > span, .navidad-luz, .navidad-balanceo, .navidad-viaje { animation: none; }
  .navidad-copo, .navidad-viaje { display: none; }
}
@media print { .navidad { display: none !important; } }
`;

/** Nieve cayendo sobre toda la pantalla (detrás de los clics). */
export const NieveNavidad: React.FC = () => (
  <div className="navidad fixed inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
    <style>{ESTILOS}</style>
    {COPOS.map((c, i) => (
      <div
        key={i}
        className="navidad-copo"
        style={{ left: `${c.izquierda}%`, fontSize: c.tamano, opacity: c.opacidad, animationDuration: `${c.duracion}s`, animationDelay: `${c.retraso}s` }}
      >
        <span style={{ animationDuration: `${c.duracion / 3}s`, ['--vaiven' as string]: `${c.vaiven}px` }}>❄</span>
      </div>
    ))}
    {/* Papá Noel en su trineo cruza volando por arriba; medio minuto después pasan los Reyes Magos por abajo. */}
    <div className="navidad-viaje top-24" style={{ animationDelay: '-46s' }}>
      <span className="navidad-volar"><TrineoPapaNoel /></span>
    </div>
    <div className="navidad-viaje bottom-1" style={{ animationDelay: '-21s' }}>
      <ReyesMagos />
    </div>
  </div>
);

// Dibujos propios (no emojis): los emojis miran a un lado u otro según el móvil u ordenador y algunos irían marcha atrás.
const Reno: React.FC<{ x: number; nariz?: boolean }> = ({ x, nariz }) => (
  <g transform={`translate(${x} 4)`} stroke="#78350f" strokeLinecap="round">
    <path d="M38 6 L35 0 M37 3 L33 2 M41 6 L43 0 M42 3 L46 1" fill="none" strokeWidth="1.5" />
    <path d="M12 26 L4 31 M16 27 L10 35 M31 27 L39 32 M34 26 L44 28" strokeWidth="2.5" />
    <path d="M29 19 L36 8 L41 9 L36 22 Z" fill="#92400e" strokeWidth="0" />
    <ellipse cx="22" cy="22" rx="14" ry="7" fill="#92400e" stroke="none" />
    <ellipse cx="42" cy="9.5" rx="6" ry="3.5" fill="#92400e" stroke="none" />
    <circle cx="41" cy="8.5" r="0.9" fill="#1c1917" stroke="none" />
    {nariz && <circle cx="48.5" cy="10" r="2.2" fill="#ef4444" stroke="none" className="navidad-luz" style={{ color: '#ef4444' }} />}
  </g>
);

const TrineoPapaNoel: React.FC = () => (
  <svg viewBox="0 0 230 56" className="w-56 sm:w-72 h-auto" aria-hidden="true">
    <path d="M62 30 L120 18 M62 30 L172 18" stroke="#57534e" strokeWidth="0.8" fill="none" />
    <Reno x={112} />
    <Reno x={166} nariz />
    {/* saco, Papá Noel y trineo */}
    <ellipse cx="14" cy="20" rx="9" ry="10" fill="#a16207" />
    <path d="M10 11 Q14 6 18 11" stroke="#713f12" strokeWidth="2" fill="none" />
    <circle cx="36" cy="22" r="10" fill="#dc2626" />
    <circle cx="40" cy="9" r="5" fill="#fcd9b6" />
    <path d="M36 16 Q40 22 44 15 Q42 12 40 13 Q38 12 36 16 Z" fill="#f8fafc" />
    <path d="M35 7 Q38 -1 47 3 L44 6 Z" fill="#dc2626" />
    <circle cx="47" cy="3" r="1.8" fill="#f8fafc" />
    <rect x="34" y="6" width="12" height="2.5" rx="1.2" fill="#f8fafc" />
    <path d="M2 44 L2 28 Q2 24 7 26 L12 31 L52 31 Q62 31 64 41 L64 44 Z" fill="#b91c1c" />
    <path d="M6 36 L58 36" stroke="#facc15" strokeWidth="1.5" />
    <path d="M14 44 L14 50 M48 44 L48 50" stroke="#78716c" strokeWidth="2" />
    <path d="M0 50 L60 50 Q70 50 70 42" stroke="#78716c" strokeWidth="2.5" fill="none" strokeLinecap="round" />
  </svg>
);

const Camello: React.FC<{ x: number; manto: string; corona: string; retraso: number }> = ({ x, manto, corona, retraso }) => (
  <g transform={`translate(${x} 0)`}>
    <g className="navidad-andar" style={{ animationDelay: `${retraso}s` }}>
      <path d="M14 46 L13 62 M20 46 L21 62 M38 46 L37 62 M44 45 L45 62" stroke="#854d0e" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M8 42 Q9 30 19 32 Q23 21 29 32 Q33 23 39 32 Q45 34 46 40 L48 27 Q49 21 54 21 L59 23 L57 26 L53 26 L51 42 Q49 46 44 46 L12 46 Q8 46 8 42 Z"
        fill="#a16207"
      />
      <path d="M23 31 Q27 12 30 10 Q33 12 36 31 Z" fill={manto} />
      <circle cx="30" cy="7" r="3.8" fill="#e8b48a" />
      <path d="M26 4 L26 0 L28 2 L30 -1 L32 2 L34 0 L34 4 Z" fill={corona} />
    </g>
  </g>
);

const ReyesMagos: React.FC = () => (
  <svg viewBox="0 -4 230 68" className="w-56 sm:w-64 h-auto" aria-hidden="true">
    <Camello x={0} manto="#7c3aed" corona="#facc15" retraso={0} />
    <Camello x={62} manto="#15803d" corona="#facc15" retraso={0.27} />
    <Camello x={124} manto="#1d4ed8" corona="#facc15" retraso={0.53} />
    {/* estrella de Belén guiando */}
    <path
      className="navidad-luz"
      style={{ color: '#facc15' }}
      d="M212 4 L215 13 L224 13 L217 18 L220 27 L212 21 L204 27 L207 18 L200 13 L209 13 Z"
      fill="#facc15"
    />
  </svg>
);

/** Guirnalda de luces de colores que parpadean, colgada en lo alto de la cabecera. */
export const GuirnaldaNavidad: React.FC = () => {
  const ancho = 600;
  const paso = ancho / BOMBILLAS;
  const cuerda = (x: number) => 6 + 10 * Math.sin((Math.PI * x) / (ancho / 3)) ** 2;
  let d = `M 0 ${cuerda(0)}`;
  for (let x = 5; x <= ancho; x += 5) d += ` L ${x} ${cuerda(x).toFixed(1)}`;
  return (
    <svg viewBox={`0 0 ${ancho} 36`} className="navidad w-full max-w-xl h-9" aria-hidden="true">
      <path d={d} fill="none" stroke="#166534" strokeWidth="2" />
      {Array.from({ length: BOMBILLAS }, (_, i) => {
        const x = paso / 2 + i * paso;
        const y = cuerda(x);
        const color = COLORES[i % COLORES.length];
        return (
          <g key={i}>
            <rect x={x - 2.5} y={y} width="5" height="4" rx="1" fill="#475569" />
            <ellipse
              className="navidad-luz"
              cx={x}
              cy={y + 10}
              rx="4.5"
              ry="7"
              fill={color}
              style={{ color, animationDelay: `${(i % 3) * 0.53}s` }}
            />
          </g>
        );
      })}
    </svg>
  );
};

/** Saludo bajo el título. */
export const SaludoNavidad: React.FC = () => (
  <p className="navidad text-sm font-semibold text-red-700 mt-3">
    <span className="navidad-balanceo" aria-hidden="true">🎄</span> ¡Felices fiestas!{' '}
    <span className="navidad-balanceo" aria-hidden="true">⭐</span>
  </p>
);
