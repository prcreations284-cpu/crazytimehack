import { useEffect, useRef, useState } from 'react';
import { SIMULATION_TERMINAL_MESSAGES } from '../utils/simulation.ts';

interface AnalysisOverlayProps {
  durationSec: number;
  errorMessage: string | null;
  onCancel: () => void;
  onComplete: () => void;
}

const WHEEL_COLORS = [
  '#FFD12E',
  '#168BEA',
  '#8737D5',
  '#E83E91',
  '#0879D9',
  '#24B849',
  '#8737D5',
  '#E52336',
];

export function AnalysisOverlay({
  durationSec,
  errorMessage,
  onCancel,
  onComplete,
}: AnalysisOverlayProps) {
  const safeDurationMs = Math.max(3, Math.min(20, durationSec)) * 1000;
  const [progress, setProgress] = useState(0);
  const [visibleLines, setVisibleLines] = useState<string[]>([SIMULATION_TERMINAL_MESSAGES[0]]);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (errorMessage) return;

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / safeDurationMs);
      const pct = Math.floor(ratio * 100);
      setProgress(pct);

      const lineCount = Math.min(
        SIMULATION_TERMINAL_MESSAGES.length,
        Math.max(1, Math.floor(ratio * SIMULATION_TERMINAL_MESSAGES.length) + 1),
      );
      setVisibleLines(SIMULATION_TERMINAL_MESSAGES.slice(0, lineCount));

      if (ratio < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else if (!completedRef.current) {
        completedRef.current = true;
        window.setTimeout(() => {
          onCompleteRef.current();
        }, 250);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [safeDurationMs, errorMessage]);

  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Running AI simulation analysis"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#10152B]/98 px-4"
    >
      {/* Colourful game-show spotlight radials */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255,200,61,0.2), transparent 40%), radial-gradient(circle at 22% 72%, rgba(232,62,145,0.2), transparent 36%), radial-gradient(circle at 78% 28%, rgba(22,139,234,0.2), transparent 38%), radial-gradient(circle at 80% 78%, rgba(36,184,73,0.16), transparent 35%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center">
        <p className="mb-2 font-mono text-xs font-bold tracking-[0.26em] text-[#FFD12E] uppercase">
          Global Simulation Running
        </p>
        <h2 className="mb-8 text-center font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Synchronizing Crazy Time Round
        </h2>

        {/* Colourful Prize-Wheel Circular Scanner */}
        <div className="relative mb-8 flex h-60 w-60 items-center justify-center">
          {/* Outer rotating multi-colour wheel ring */}
          <svg
            viewBox="0 0 220 220"
            className="animate-spin-slow absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {WHEEL_COLORS.map((color, idx) => {
              const segLen = (2 * Math.PI * 102) / WHEEL_COLORS.length;
              return (
                <circle
                  key={`${color}-${idx}`}
                  cx="110"
                  cy="110"
                  r="102"
                  fill="none"
                  stroke={color}
                  strokeWidth="6"
                  strokeDasharray={`${segLen - 6} ${2 * Math.PI * 102 - (segLen - 6)}`}
                  strokeDashoffset={-idx * segLen}
                  strokeLinecap="round"
                  opacity="0.88"
                />
              );
            })}
          </svg>

          {/* Inner counter-rotating gold dashed ring */}
          <svg
            viewBox="0 0 220 220"
            className="animate-spin-reverse absolute inset-0 h-full w-full opacity-65"
            aria-hidden="true"
          >
            <circle
              cx="110"
              cy="110"
              r="68"
              fill="none"
              stroke="#FFC83D"
              strokeWidth="2"
              strokeDasharray="10 10"
            />
          </svg>

          {/* Main gold/rainbow progress arc */}
          <svg viewBox="0 0 220 220" className="relative h-full w-full -rotate-90">
            <defs>
              <linearGradient id="carnivalScanGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFD12E" />
                <stop offset="35%" stopColor="#E83E91" />
                <stop offset="68%" stopColor="#168BEA" />
                <stop offset="100%" stopColor="#24B849" />
              </linearGradient>
            </defs>
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="10"
            />
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="none"
              stroke="url(#carnivalScanGradient)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 80ms linear' }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-5xl font-extrabold text-[#FFD12E] tabular-nums">
              {progress}%
            </span>
            <span className="mt-1 text-xs font-semibold text-[#C3CBE0]">
              {errorMessage ? 'Paused' : progress < 100 ? 'Analyzing' : 'Ready!'}
            </span>
          </div>
        </div>

        {/* Status Window */}
        <div className="show-card-elevated w-full rounded-2xl p-5 font-mono text-xs sm:text-[13px]">
          {errorMessage ? (
            <div className="space-y-3">
              <p className="font-bold text-[#FF6B7A]">Simulation interrupted</p>
              <p className="text-[#C3CBE0]">{errorMessage}</p>
              <button type="button" onClick={onCancel} className="btn-primary mt-2 px-5 py-2.5 text-xs">
                Return to Dashboard
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleLines.map((line, idx) => {
                const isCurrent = idx === visibleLines.length - 1;
                const lineColor = WHEEL_COLORS[idx % WHEEL_COLORS.length];
                return (
                  <div
                    key={line}
                    className={`flex items-start gap-2.5 ${isCurrent ? 'font-bold text-[#FFD12E]' : 'text-[#C3CBE0]'}`}
                  >
                    <span className="select-none" style={{ color: isCurrent ? '#FFD12E' : lineColor }}>
                      {isCurrent ? '▶' : '✓'}
                    </span>
                    <span>{line}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="mt-5 max-w-lg text-center text-[11px] leading-relaxed text-[#C3CBE0]">
          Demonstration only: this simulation displays synchronized randomized suggestions and does not connect to or predict live casino server results.
        </p>
      </div>
    </div>
  );
}
