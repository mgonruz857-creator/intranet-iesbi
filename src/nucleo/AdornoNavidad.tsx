import React from 'react';

/**
 * Adorno de Navidad de la portada: guirnalda de luces que parpadean, copos de nieve que caen y un «¡Felices fiestas!».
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
@media (prefers-reduced-motion: reduce) {
  .navidad-copo, .navidad-copo > span, .navidad-luz, .navidad-balanceo { animation: none; }
  .navidad-copo { display: none; }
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
  </div>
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
