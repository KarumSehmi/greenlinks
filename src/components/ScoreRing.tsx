import { useEffect, useState } from 'react';

export function useCountUp(target: number, ms = 900): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setV(target);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function ScoreRing({ score, max, size = 150 }: { score: number; max: number; size?: number }) {
  const shown = useCountUp(score);
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        <defs>
          <linearGradient id="ring-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6ee7b7" />
            <stop offset="1" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} className="ring-bg" />
        <circle
          cx="50"
          cy="50"
          r={r}
          className="ring-fg"
          stroke="url(#ring-g)"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / max)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="ring-text">
        <strong>{shown}</strong>
        <span>/ {max}</span>
      </div>
    </div>
  );
}
