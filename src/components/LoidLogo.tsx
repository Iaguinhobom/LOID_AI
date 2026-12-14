import { useId } from 'react';

interface LoidLogoProps {
  size?: number;
  className?: string;
}

/**
 * Grok-inspired Relativistic Black Hole emblem rendered in obsidian black & crimson red:
 * deep pitch-black singularity sphere surrounded by a tilted crimson accretion disk,
 * Doppler-bright inner plasma edge, and gravitational lensing photon ring.
 */
export function LoidLogo({ size = 32, className = '' }: LoidLogoProps) {
  const uid = useId().replace(/:/g, '');
  const auraId = `loid-bh-aura-${uid}`;
  const diskFrontId = `loid-bh-front-${uid}`;
  const diskBackId = `loid-bh-back-${uid}`;
  const lensId = `loid-bh-lens-${uid}`;
  const coreId = `loid-bh-core-${uid}`;
  const glowId = `loid-bh-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
          <stop offset="28%" stopColor="#000000" stopOpacity="1" />
          <stop offset="52%" stopColor="#C83249" stopOpacity="0.48" />
          <stop offset="76%" stopColor="#7A0B1B" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={coreId} cx="46%" cy="46%" r="56%">
          <stop offset="0%" stopColor="#000000" />
          <stop offset="76%" stopColor="#020204" />
          <stop offset="94%" stopColor="#120307" />
          <stop offset="100%" stopColor="#3B0812" />
        </radialGradient>

        <linearGradient id={diskBackId} x1="8" y1="42" x2="56" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9E1126" stopOpacity="0.25" />
          <stop offset="35%" stopColor="#E0344D" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#FF9AA8" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#850E20" stopOpacity="0.3" />
        </linearGradient>

        <linearGradient id={diskFrontId} x1="6" y1="44" x2="58" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A6142A" stopOpacity="0.35" />
          <stop offset="28%" stopColor="#FF3D58" stopOpacity="0.96" />
          <stop offset="52%" stopColor="#FFE1E6" stopOpacity="1" />
          <stop offset="74%" stopColor="#E62441" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#7A0C1D" stopOpacity="0.25" />
        </linearGradient>

        <linearGradient id={lensId} x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7A8C" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#C83249" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#5E0816" stopOpacity="0.35" />
        </linearGradient>

        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Ambient deep-crimson gravitational halo */}
      <circle cx="32" cy="32" r="30" fill={`url(#${auraId})`} />

      {/* Back half of gravitational lensing arch */}
      <g transform="rotate(-24 32 32)">
        <ellipse
          cx="32"
          cy="32"
          rx="27.5"
          ry="8.2"
          stroke={`url(#${diskBackId})`}
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M15.5 31.5 C16.5 17.5, 47.5 17.5, 48.5 31.5"
          stroke={`url(#${lensId})`}
          strokeWidth="2.1"
          strokeLinecap="round"
          filter={`url(#${glowId})`}
        />
      </g>

      {/* Pitch-black Event Horizon (Singularity Core) */}
      <circle
        cx="32"
        cy="32"
        r="14.2"
        fill={`url(#${coreId})`}
        stroke="#FF4D66"
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />

      {/* Razor-thin photon ring hugging the black shadow */}
      <circle
        cx="32"
        cy="32"
        r="15.1"
        stroke="#FF6B7F"
        strokeOpacity="0.45"
        strokeWidth="0.75"
        strokeDasharray="24 6 14 4"
      />

      {/* Front relativistic accretion slash cutting across the black hole */}
      <g transform="rotate(-24 32 32)" filter={`url(#${glowId})`}>
        <path
          d="M5.5 31.6 C13 38.8, 51 38.8, 58.5 31.6"
          stroke={`url(#${diskFrontId})`}
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        <path
          d="M10.5 32.1 C19.5 36.8, 44.5 36.8, 53.5 32.1"
          stroke="#FFDCE1"
          strokeOpacity="0.78"
          strokeWidth="1.05"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
