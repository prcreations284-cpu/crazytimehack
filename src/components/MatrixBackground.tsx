import { useEffect, useRef } from 'react';

interface MatrixBackgroundProps {
  intensity?: 'subtle' | 'medium';
}

interface SparkleParticle {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  alpha: number;
  color: string;
}

const CARNIVAL_COLORS = [
  '#FFC83D',
  '#FFD12E',
  '#168BEA',
  '#8737D5',
  '#E83E91',
  '#24B849',
  '#E52336',
];

/**
 * Ambient carnival game-show sparkle & bokeh backdrop over deep navy (#10152B).
 * Keeps the existing component name for clean drop-in compatibility.
 */
export function MatrixBackground({ intensity = 'subtle' }: MatrixBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let particles: SparkleParticle[] = [];
    const count = intensity === 'medium' ? 42 : 24;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.5 + Math.random() * 2.8,
        speedY: 0.25 + Math.random() * 0.55,
        driftX: (Math.random() - 0.5) * 0.25,
        alpha: 0.16 + Math.random() * 0.34,
        color: CARNIVAL_COLORS[i % CARNIVAL_COLORS.length],
      }));
    };

    resize();
    window.addEventListener('resize', resize);

    let lastFrame = 0;
    const interval = intensity === 'medium' ? 45 : 65;

    const draw = (time: number) => {
      animId = window.requestAnimationFrame(draw);
      if (time - lastFrame < interval) return;
      lastFrame = time;

      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        p.y -= p.speedY;
        p.x += p.driftX;
        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;
      }
    };

    animId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-75"
    />
  );
}
