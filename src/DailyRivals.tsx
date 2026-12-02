import { useCallback, useState } from 'react';

/* The daily challenge and the old « Contre la montre IA » of the circuits are one screen since 2 December 2026 (the owner: « oui »):
   the countdown is always the AI's best time, the ghost of the day's best pilot always flies with you, and here the AI rivals can be
   switched on as opponents in the air, from none to three. The choice is kept on the device. */
const KEY = 'tarpin-defi-rivaux';

export function useDailyRivals(fallback = 2): [number, (n: number) => void] {
  const [n, setN] = useState<number>(() => {
    try {
      const v = parseInt(localStorage.getItem(KEY) || '', 10);
      return Number.isFinite(v) && v >= 0 && v <= 3 ? v : fallback;
    } catch {
      return fallback;
    }
  });
  const set = useCallback((v: number) => {
    const c = Math.max(0, Math.min(3, Math.round(v)));
    setN(c);
    try {
      localStorage.setItem(KEY, String(c));
    } catch {
      /* storage may be unavailable */
    }
  }, []);
  return [n, set];
}

export default function DailyRivals({ value, onChange, ghostPilot }: { value: number; onChange: (n: number) => void; ghostPilot?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 font-osd text-[11px] uppercase tracking-wider text-[#9fb2bf]">
        <span>Adversaires dans le ciel</span>
        <span className="normal-case tracking-normal text-[#35d4ff]">
          {ghostPilot ? `+ le fantôme de ${ghostPilot}` : '+ le fantôme du meilleur du jour, dès qu’il y en a un'}
        </span>
      </div>
      <div className="flex overflow-hidden rounded border border-[#2b4558] bg-[#142736]" role="group" aria-label="Rivaux IA">
        {[0, 1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(n)}
            className={`flex-1 py-2 font-osd text-xs uppercase transition ${
              value === n ? 'bg-[#ff7a1a] font-bold text-[#091118]' : 'text-[#9fb2bf] hover:text-[#f3efe4]'
            }`}
          >
            {n === 0 ? 'Seul contre le chrono' : n === 1 ? '1 rival IA' : `${n} rivaux IA`}
          </button>
        ))}
      </div>
    </div>
  );
}
