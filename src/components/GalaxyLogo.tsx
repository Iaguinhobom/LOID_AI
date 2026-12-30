import { GalaxyCanvas } from './GalaxyCanvas';

/** Logo LOID IA: galáxia viva sobre o nome, desenhado em traço fino. */
export function GalaxyLogo() {
  return (
    <div role="img" aria-label="LOID AI" className="loid-galaxy-logo">
      <GalaxyCanvas className="loid-galaxy-canvas" />
      <svg viewBox="0 0 300 108" fill="none" aria-hidden="true" className="loid-wordmark">
        <defs>
          <linearGradient id="loidWm" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#ffb3bb" />
          </linearGradient>
        </defs>
        {/* L, O, I, D */}
        <g stroke="url(#loidWm)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10V54H62" />
          <circle cx="116" cy="32" r="22" />
          <path d="M176 10V54" />
          <path d="M218 10H238C268 10 278 20 278 32S268 54 238 54H218Z" />
        </g>
        {/* núcleo vermelho dentro do O */}
        <circle cx="116" cy="32" r="6" fill="#ff2438" />
        {/* IA entre duas linhas de luz */}
        <g stroke="#ff3b4e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M132 82V102" />
          <path d="M148 102L159 82L170 102" />
          <path d="M30 92H108M194 92H270" strokeWidth="1" opacity=".55" />
        </g>
      </svg>
    </div>
  );
}
