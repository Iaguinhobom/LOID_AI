import { useEffect, useRef, type RefObject } from 'react';

const COLORS: Record<string, string> = {
  listening: '255,77,104',
  thinking: '150,110,255',
  speaking: '255,140,120',
  muted: '110,107,120',
};

/** Planeta LOID com anéis de partículas que reagem à voz. */
export function VoiceOrb({ phaseRef, levelRef }: { phaseRef: RefObject<string>; levelRef: RefObject<number> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const S = 640;
    canvas.width = canvas.height = S;
    let raf = 0;
    let energy = 0;
    let t = 0;

    const draw = () => {
      const phase = phaseRef.current;
      const rgb = COLORS[phase] ?? COLORS.muted;
      const target =
        phase === 'speaking'
          ? 0.35 + 0.3 * Math.abs(Math.sin(t * 7) * Math.sin(t * 2.3))
          : phase === 'listening'
            ? levelRef.current
            : phase === 'thinking'
              ? 0.2
              : 0;
      energy += (target - energy) * 0.18;
      t += still ? 0 : phase === 'thinking' ? 0.03 : 0.012;

      g.clearRect(0, 0, S, S);
      g.save();
      g.translate(S / 2, S / 2);

      const r = 108 + energy * 26;
      const glow = g.createRadialGradient(0, 0, r * 0.7, 0, 0, 300);
      glow.addColorStop(0, `rgba(${rgb},${0.45 + energy * 0.3})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = glow;
      g.fillRect(-S / 2, -S / 2, S, S);

      // Ondas ao redor do núcleo
      for (let w = 0; w < 3; w++) {
        g.beginPath();
        for (let i = 0; i <= 120; i++) {
          const a = (i / 120) * Math.PI * 2;
          const rr = r + 26 + w * 16 + Math.sin(a * (3 + w) + t * (3 + w)) * (3 + energy * 30);
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.strokeStyle = `rgba(${rgb},${0.42 - w * 0.12})`;
        g.lineWidth = 2;
        g.stroke();
      }

      // Anel orbital: metade atrás do planeta, metade na frente
      const ring = (front: boolean) => {
        g.save();
        g.rotate(-0.38);
        for (let i = 0; i < 220; i++) {
          const a = (i / 220) * Math.PI * 2 + t * (1 + (i % 3) * 0.15);
          if (Math.sin(a) > 0 !== front) continue;
          const d = 190 + (i % 7) * 7 + energy * 30;
          g.fillStyle = `rgba(${i % 5 ? rgb : '255,255,255'},${front ? 0.95 : 0.35})`;
          g.beginPath();
          g.arc(Math.cos(a) * d, Math.sin(a) * d * 0.28, i % 11 ? 1.8 : 3.6, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      };

      ring(false);
      const core = g.createRadialGradient(-r * 0.35, -r * 0.4, 4, 0, 0, r);
      core.addColorStop(0, '#2a1a26');
      core.addColorStop(0.6, '#0b0810');
      core.addColorStop(1, '#030306');
      g.fillStyle = core;
      g.shadowColor = `rgb(${rgb})`;
      g.shadowBlur = 30 + energy * 50;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = `rgba(${rgb},0.8)`;
      g.lineWidth = 2;
      g.stroke();
      ring(true);
      g.restore();

      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [phaseRef, levelRef]);

  return <canvas ref={canvasRef} aria-hidden="true" className="h-full w-full" />;
}
