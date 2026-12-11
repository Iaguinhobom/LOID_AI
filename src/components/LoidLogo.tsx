import { useId } from 'react';

interface LoidLogoProps {
  size?: number;
  className?: string;
}

/**
 * Celestial galactic avatar inspired by Alien X:
 * deep obsidian-black silhouette filled with crimson & white stars,
 * subtle red cosmic rim, sharp crimson eyes, and a smooth crown (NO antennae).
 */
export function LoidLogo({ size = 32, className = '' }: LoidLogoProps) {
  const uid = useId().replace(/:/g, '');
  const voidGrad = `loid-void-${uid}`;
  const crimsonEye = `loid-eye-${uid}`;
  const nebulaGrad = `loid-nebula-${uid}`;
  const glowFilter = `loid-glow-${uid}`;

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
        <radialGradient id={voidGrad} cx="50%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#14090d" />
          <stop offset="55%" stopColor="#070709" />
          <stop offset="100%" stopColor="#020203" />
        </radialGradient>

        <radialGradient id={nebulaGrad} cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#f02e47" stopOpacity="0.28" />
          <stop offset="60%" stopColor="#941023" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={crimsonEye} x1="18" y1="29" x2="46" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff8896" />
          <stop offset="45%" stopColor="#ff223d" />
          <stop offset="100%" stopColor="#b00d24" />
        </linearGradient>

        <filter id={glowFilter} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.7" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Subtle cosmic crimson aura halo */}
      <circle cx="32" cy="33" r="27" fill={`url(#${nebulaGrad})`} />

      {/* Smooth cosmic humanoid head & shoulder silhouette (zero antennae/horns) */}
      <path
        d="M14 57 C14 48 19.5 44.5 25.5 43.5 L26.5 41.2 C22.2 38.6 19.5 32.8 19.5 25.8 C19.5 15.8 24.8 10 32 10 C39.2 10 44.5 15.8 44.5 25.8 C44.5 32.8 41.8 38.6 37.5 41.2 L38.5 43.5 C44.5 44.5 50 48 50 57 Z"
        fill={`url(#${voidGrad})`}
        stroke="#e03048"
        strokeOpacity="0.72"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />

      {/* Inner crimson nebula swirl */}
      <ellipse cx="32" cy="27" rx="9" ry="12" fill={`url(#${nebulaGrad})`} />

      {/* Cosmic starfield specks inside silhouette */}
      <circle cx="28" cy="15.5" r="0.9" fill="#ffffff" opacity="0.9" />
      <circle cx="36.5" cy="17.5" r="0.7" fill="#ff7d8c" opacity="0.85" />
      <circle cx="24" cy="21" r="0.65" fill="#ffd6dc" opacity="0.8" />
      <circle cx="39.5" cy="22.5" r="0.8" fill="#ffffff" opacity="0.85" />
      <circle cx="32" cy="19.5" r="0.55" fill="#ff5268" opacity="0.9" />
      <circle cx="32" cy="36.5" r="0.65" fill="#ffffff" opacity="0.75" />
      <circle cx="23" cy="50" r="0.8" fill="#ffffff" opacity="0.85" />
      <circle cx="40.5" cy="51.5" r="0.75" fill="#ff6b7d" opacity="0.85" />
      <circle cx="32" cy="49" r="0.6" fill="#ffd9de" opacity="0.75" />
      <circle cx="28" cy="53.5" r="0.55" fill="#ff475e" opacity="0.8" />
      <circle cx="36.5" cy="47" r="0.5" fill="#ffffff" opacity="0.7" />

      {/* Four-point cosmic star sparkle on forehead */}
      <path
        d="M32 13.5 L32.8 15.7 L35 16.5 L32.8 17.3 L32 19.5 L31.2 17.3 L29 16.5 L31.2 15.7 Z"
        fill="#ffd2d8"
        opacity="0.85"
      />

      {/* Sharp luminous crimson eyes */}
      <path
        d="M22.2 26.8 L30.2 29.5 L28.8 32.4 L22.6 29.8 Z"
        fill={`url(#${crimsonEye})`}
        filter={`url(#${glowFilter})`}
      />
      <path
        d="M41.8 26.8 L33.8 29.5 L35.2 32.4 L41.4 29.8 Z"
        fill={`url(#${crimsonEye})`}
        filter={`url(#${glowFilter})`}
      />

      {/* Bright eye core highlights */}
      <path d="M24.2 28.1 L28.8 29.8 L28.2 31.1 L24.4 29.4 Z" fill="#ffe3e7" opacity="0.75" />
      <path d="M39.8 28.1 L35.2 29.8 L35.8 31.1 L39.6 29.4 Z" fill="#ffe3e7" opacity="0.75" />

      {/* Subtle crimson collar line */}
      <path
        d="M26 44.2 Q32 47.4 38 44.2"
        stroke="#ff3d56"
        strokeOpacity="0.65"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}
