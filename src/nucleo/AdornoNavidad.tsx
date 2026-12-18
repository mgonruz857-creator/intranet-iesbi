import React from 'react';

/**
 * Adorno de Navidad de la portada: copos de nieve que caen, Papá Noel en trineo y los
 * Reyes Magos en camello cruzando la pantalla de vez en cuando, y un «¡Felices fiestas!».
 * Sale solo entre el 1 de diciembre y el 6 de enero (Reyes) de cada año, según la fecha del dispositivo: no hay que
 * tocar nada para quitarlo ni para que vuelva el curso que viene. No tapa ni bloquea nada (no recibe clics) y con
 * «reducir movimiento» activado en el dispositivo se queda quieto.
 */
export function esTemporadaNavidad(hoy: Date = new Date()): boolean {
  const mes = hoy.getMonth(); // 0 = enero, 11 = diciembre
  return mes === 11 || (mes === 0 && hoy.getDate() <= 6);
}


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
  50%, 100% { transform: translateX(105vw); }
}
@keyframes navidad-cruzar-al-reves {
  0% { transform: translateX(105vw); }
  50%, 100% { transform: translateX(-24rem); }
}
@keyframes navidad-volar {
  0%, 100% { transform: translateY(0) rotate(-3deg); }
  50% { transform: translateY(14px) rotate(3deg); }
}
@keyframes navidad-andar {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}
.navidad-viaje { position: absolute; left: 0; white-space: nowrap; transform: translateX(-24rem); animation: navidad-cruzar 40s linear infinite; }
.navidad-al-reves { transform: translateX(105vw); animation-name: navidad-cruzar-al-reves; }
.navidad-volar { display: inline-block; animation: navidad-volar 2.4s ease-in-out infinite; }
.navidad-andar { display: inline-block; animation: navidad-andar 0.8s ease-in-out infinite; }
@keyframes navidad-saludar {
  0%, 60%, 100% { transform: rotate(0deg); }
  70%, 90% { transform: rotate(-28deg); }
  80% { transform: rotate(8deg); }
}
@keyframes navidad-fugaz {
  0% { transform: translate(-10vw, 0) rotate(12deg); opacity: 0; }
  2% { opacity: 1; }
  16% { transform: translate(110vw, 22vh) rotate(12deg); opacity: 0; }
  100% { transform: translate(110vw, 22vh) rotate(12deg); opacity: 0; }
}
.navidad-saludar { transform-box: fill-box; transform-origin: 0% 100%; animation: navidad-saludar 4s ease-in-out infinite; }
.navidad-fugaz { position: absolute; top: 6vh; left: 0; opacity: 0; animation: navidad-fugaz 16s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .navidad-copo, .navidad-copo > span, .navidad-luz, .navidad-balanceo, .navidad-viaje, .navidad-saludar, .navidad-fugaz { animation: none; }
  .navidad-copo, .navidad-viaje, .navidad-fugaz { display: none; }
}
@media print { .navidad { display: none !important; } }
`;

const Copos: React.FC<{ cuantos?: number }> = ({ cuantos = COPOS.length }) => (
  <>
    <style>{ESTILOS}</style>
    {COPOS.slice(0, cuantos).map((c, i) => (
      <div
        key={i}
        className="navidad-copo"
        style={{ left: `${c.izquierda}%`, fontSize: c.tamano, opacity: c.opacidad, animationDuration: `${c.duracion}s`, animationDelay: `${c.retraso}s` }}
      >
        <span style={{ animationDuration: `${c.duracion / 3}s`, ['--vaiven' as string]: `${c.vaiven}px` }}>❄</span>
      </div>
    ))}
  </>
);

/** Portada: nieve, Papá Noel y Reyes Magos sobre toda la pantalla, detrás de las tarjetas y sin recibir clics. */
export const NieveNavidad: React.FC = () => (
  <div className="navidad fixed inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
    <Copos />
    {/* A la vez: Papá Noel cruza volando por arriba de izquierda a derecha y los Reyes Magos por abajo de derecha a izquierda. */}
    <div className="navidad-viaje top-24" style={{ animationDelay: '-39.5s' }}>
      <span className="navidad-volar"><TrineoPapaNoel /></span>
    </div>
    <div className="navidad-viaje navidad-al-reves bottom-1" style={{ animationDelay: '-39.5s' }}>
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
  <svg viewBox="0 -4 230 68" className="w-56 sm:w-64 h-auto -scale-x-100" aria-hidden="true">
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

const Arbol: React.FC = () => {
  const bolas: [number, number, string][] = [
    [62, 52, '#ef4444'], [78, 60, '#facc15'], [52, 88, '#3b82f6'], [88, 96, '#ef4444'], [70, 104, '#ec4899'],
    [40, 132, '#facc15'], [64, 140, '#22d3ee'], [96, 136, '#f97316'], [32, 168, '#ec4899'], [58, 176, '#ef4444'],
    [84, 172, '#facc15'], [108, 170, '#3b82f6'],
  ];
  return (
    <svg viewBox="0 0 140 220" className="w-36 h-auto" aria-hidden="true">
      <rect x="60" y="186" width="20" height="22" fill="#78350f" />
      <path d="M70 26 L112 80 L28 80 Z M70 54 L124 124 L16 124 Z M70 92 L136 190 L4 190 Z" fill="#15803d" />
      <path d="M44 72 Q70 84 100 70 M30 116 Q72 132 112 112 M18 180 Q70 196 124 176" stroke="#facc15" strokeWidth="2" fill="none" />
      {bolas.map(([x, y, c], i) => (
        <circle key={i} cx={x} cy={y} r="5" fill={c} className="navidad-luz" style={{ color: c, animationDelay: `${(i % 4) * 0.4}s` }} />
      ))}
      <path className="navidad-luz" style={{ color: '#facc15' }} fill="#facc15"
        d="M70 4 L74 16 L86 16 L76 23 L80 35 L70 28 L60 35 L64 23 L54 16 L66 16 Z" />
      <rect x="22" y="198" width="26" height="18" rx="2" fill="#dc2626" />
      <path d="M35 198 V216 M22 207 H48" stroke="#facc15" strokeWidth="3" />
      <rect x="96" y="202" width="22" height="14" rx="2" fill="#2563eb" />
      <path d="M107 202 V216" stroke="#f8fafc" strokeWidth="3" />
    </svg>
  );
};

const MunecoNieve: React.FC = () => (
  <svg viewBox="0 0 150 210" className="w-36 h-auto" aria-hidden="true">
    <ellipse cx="75" cy="204" rx="58" ry="6" fill="#e0f2fe" />
    <path d="M44 112 L10 84" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
    <path className="navidad-saludar" d="M106 112 L140 80 M131 88 L140 92 M134 84 L134 74" stroke="#78350f" strokeWidth="4" strokeLinecap="round" fill="none" />
    <circle cx="75" cy="160" r="44" fill="#ffffff" stroke="#bae6fd" strokeWidth="2" />
    <circle cx="75" cy="102" r="32" fill="#ffffff" stroke="#bae6fd" strokeWidth="2" />
    <circle cx="75" cy="52" r="24" fill="#ffffff" stroke="#bae6fd" strokeWidth="2" />
    <circle cx="75" cy="96" r="3" fill="#1e293b" /><circle cx="75" cy="112" r="3" fill="#1e293b" /><circle cx="75" cy="150" r="3" fill="#1e293b" />
    <circle cx="67" cy="47" r="2.6" fill="#1e293b" /><circle cx="83" cy="47" r="2.6" fill="#1e293b" />
    <path d="M75 54 L94 58 L75 59 Z" fill="#f97316" />
    <path d="M65 63 Q75 69 85 63" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M50 72 Q75 82 100 72 L100 80 Q75 90 50 80 Z" fill="#dc2626" />
    <path d="M88 78 L94 104 L84 104 L82 80 Z" fill="#dc2626" />
    <rect x="50" y="28" width="50" height="6" rx="2" fill="#1e293b" />
    <rect x="58" y="2" width="34" height="28" rx="3" fill="#1e293b" />
    <rect x="58" y="22" width="34" height="5" fill="#dc2626" />
  </svg>
);

const EstrellaFugaz: React.FC = () => (
  <svg viewBox="0 0 120 20" className="navidad-fugaz w-40 h-auto" aria-hidden="true">
    <defs>
      <linearGradient id="navidad-estela" x1="0" x2="1">
        <stop offset="0" stopColor="#facc15" stopOpacity="0" />
        <stop offset="1" stopColor="#facc15" stopOpacity="0.8" />
      </linearGradient>
    </defs>
    <path d="M0 10 L100 7 L100 13 Z" fill="url(#navidad-estela)" />
    <path d="M108 2 L110 8 L116 8 L111 12 L113 18 L108 14 L103 18 L105 12 L100 8 L106 8 Z" fill="#facc15" />
  </svg>
);

/**
 * Pantalla de inicio de sesión: parecido a la portada pero distinto. Un poco de nieve, una estrella fugaz de vez en
 * cuando y, a los lados del formulario (solo en pantallas anchas, para no taparlo), un árbol con luces y un muñeco de
 * nieve que saluda. Va por encima de la pantalla pero nunca recibe clics.
 */
export const AdornoLogin: React.FC = () => (
  <div className="navidad fixed inset-0 overflow-hidden pointer-events-none z-30" aria-hidden="true">
    <Copos cuantos={16} />
    <EstrellaFugaz />
    <div className="hidden xl:block absolute bottom-4 left-[7%]"><Arbol /></div>
    <div className="hidden xl:block absolute bottom-4 right-[7%]"><MunecoNieve /></div>
  </div>
);

/** Saludo bajo el título. */
export const SaludoNavidad: React.FC = () => (
  <p className="navidad text-sm font-semibold text-red-700 mt-3">
    <span className="navidad-balanceo" aria-hidden="true">🎄</span> ¡Felices fiestas!{' '}
    <span className="navidad-balanceo" aria-hidden="true">⭐</span>
  </p>
);
