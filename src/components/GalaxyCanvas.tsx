import { useEffect, useRef } from 'react';

/** Galáxia espiral (textura própria) girando inclinada, com estrelas cintilando. */
export function GalaxyCanvas({ className = '', stars = 70 }: { className?: string; stars?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const S = 800;
    canvas.width = canvas.height = S;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const galaxy = new Image();
    galaxy.src = '/assets/loid-galaxia.webp';
    const twinkles = Array.from({ length: stars }, () => ({
      d: (0.12 + Math.random() * 0.8) * S * 0.48,
      a: Math.random() * Math.PI * 2,
      f: 1 + Math.random() * 3,
    }));

    let raf = 0;
    const draw = (now: number) => {
      const s = still ? 0 : now / 1000;
      const turn = s * ((Math.PI * 2) / 16); // uma volta a cada 16 s
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, S, S);
      g.translate(S / 2, S / 2);
      g.rotate(-0.3);
      g.scale(1, 0.55);
      g.rotate(-turn);
      if (galaxy.complete && galaxy.naturalWidth) g.drawImage(galaxy, -S / 2, -S / 2, S, S);

      g.globalCompositeOperation = 'lighter';
      g.fillStyle = '#fff';
      for (const p of twinkles) {
        g.globalAlpha = Math.max(0, Math.sin(s * p.f + p.a * 5)) ** 6;
        g.fillRect(Math.cos(p.a) * p.d, Math.sin(p.a) * p.d, 4, 5);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';

      // Brilho do núcleo, com pulso suave
      const radius = S * (0.13 + Math.sin(s * 1.4) * 0.008);
      const core = g.createRadialGradient(0, 0, 0, 0, 0, radius);
      core.addColorStop(0, 'rgba(255,250,235,.9)');
      core.addColorStop(0.35, 'rgba(255,200,160,.35)');
      core.addColorStop(1, 'rgba(255,60,100,0)');
      g.fillStyle = core;
      g.fillRect(-radius, -radius, radius * 2, radius * 2);

      if (!still) raf = requestAnimationFrame(draw);
      else if (!galaxy.complete) galaxy.onload = () => draw(0);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      galaxy.onload = null;
    };
  }, [stars]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
