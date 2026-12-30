import { useEffect, useRef } from 'react';

/** Galáxia espiral desenhada ao vivo: braços de estrelas, poeira e núcleo, inclinada como na logo. */
export function GalaxyCanvas({ className = '', stars = 2600 }: { className?: string; stars?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const S = 640;
    canvas.width = canvas.height = S;
    const R = S * 0.46;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colors = ['#ff1f45', '#ff4d68', '#b30f2e', '#ff8a7a', '#fff1ee', '#8b5cff'];
    const spread = () => (Math.random() - 0.5) * (Math.random() + 0.25);
    const arm = (i: number, d: number) => ((i % 3) * Math.PI * 2) / 3 + Math.log(d * 9 + 1) * 2.5;

    const points = Array.from({ length: stars }, (_, i) => {
      const d = Math.pow(Math.random(), 0.8);
      const white = d < 0.22 || i % 29 === 0;
      return {
        d,
        a: arm(i, d) + spread() * (0.9 - d * 0.4),
        size: i % 61 === 0 ? 6 : 1.4 + Math.random() * 2.2,
        color: white ? colors[4] : colors[i % 41 === 0 ? 5 : i % 4],
        speed: i % 9 === 0 ? 1.7 - d : 1, // algumas estrelas correm por dentro dos braços
      };
    });

    // Nuvens dos braços, desenhadas uma vez e giradas inteiras
    const clouds = document.createElement('canvas');
    clouds.width = clouds.height = S;
    const c = clouds.getContext('2d')!;
    for (let i = 0; i < 420; i++) {
      const d = 0.08 + Math.random() * 0.86;
      const a = arm(i, d) + spread() * 0.45;
      const x = S / 2 + Math.cos(a) * d * R;
      const y = S / 2 + Math.sin(a) * d * R;
      const size = 14 + Math.random() * 34 * (1 - d * 0.4);
      const fill = c.createRadialGradient(x, y, 0, x, y, size);
      fill.addColorStop(0, d < 0.35 ? 'rgba(255,90,80,.22)' : 'rgba(220,20,60,.17)');
      fill.addColorStop(1, 'rgba(150,0,40,0)');
      c.fillStyle = fill;
      c.fillRect(x - size, y - size, size * 2, size * 2);
    }

    let raf = 0;
    const draw = (now: number) => {
      const t = still ? 0 : (now / 1000) * ((Math.PI * 2) / 14); // uma volta a cada 14 s
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, S, S);
      g.translate(S / 2, S / 2);
      g.rotate(-0.3);
      g.scale(1, 0.55);
      g.globalCompositeOperation = 'lighter';

      g.save();
      g.rotate(-t);
      g.drawImage(clouds, -S / 2, -S / 2);
      g.restore();

      for (const p of points) {
        const a = p.a - t * p.speed;
        g.fillStyle = p.color;
        g.globalAlpha = 1 - p.d * 0.45;
        g.fillRect(Math.cos(a) * p.d * R, Math.sin(a) * p.d * R, p.size, p.size);
      }
      g.globalAlpha = 1;

      const core = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
      core.addColorStop(0, 'rgba(255,255,255,1)');
      core.addColorStop(0.2, 'rgba(255,225,200,.9)');
      core.addColorStop(0.5, 'rgba(255,60,70,.4)');
      core.addColorStop(1, 'rgba(255,30,60,0)');
      g.fillStyle = core;
      g.fillRect(-R, -R, R * 2, R * 2);
      g.globalCompositeOperation = 'source-over';

      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [stars]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
