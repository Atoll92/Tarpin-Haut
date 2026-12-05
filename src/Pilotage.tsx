/* The way a run was flown (« pilotage »), as the engine sends it with the run (chrono.flight, game-src/50-chrono.js) and the server keeps it
   (runs.flight, migration 3): a badge on the boards and their filter. Also the board of an official course (GET /api/runs?course=…&flight=…). */
import { useEffect, useState } from 'react';
import { fetchJsonSafe } from './serveur';

export type Flight = 'assist' | 'mouse' | 'manual' | 'acro' | 'trott';
export const FLIGHT_LABEL: Record<Flight, string> = { assist: 'Assisté', mouse: 'Souris', manual: 'Manuel', acro: 'Acro', trott: 'Trottinette' };
const FLIGHT_TONE: Record<Flight, string> = {
  assist: 'bg-[#1c2c38] text-[#9fb2bf]',
  mouse: 'bg-[#1c2c38] text-[#9fb2bf]',
  manual: 'bg-[#2a2412] text-[#ffd23a]',
  acro: 'bg-[#2e1710] text-[#ff9447]',
  trott: 'bg-[#123326] text-[#86dba8]',
};

export function FlightBadge({ flight }: { flight?: string | null }) {
  if (!flight || !(flight in FLIGHT_LABEL)) return null;
  const f = flight as Flight;
  return (
    <span title={`Piloté en mode ${FLIGHT_LABEL[f]}`} className={`rounded px-1.5 py-0.5 font-osd text-[10px] uppercase tracking-wider ${FLIGHT_TONE[f]}`}>
      {FLIGHT_LABEL[f]}
    </span>
  );
}

/** '' = every way of flying */
export function FlightFilter({ value, onChange, withTrott = false }: { value: '' | Flight; onChange: (f: '' | Flight) => void; withTrott?: boolean }) {
  const opts: ('' | Flight)[] = ['', 'assist', 'mouse', 'manual', 'acro', ...(withTrott ? (['trott'] as Flight[]) : [])];
  return (
    <div className="flex flex-wrap gap-1" role="group" data-pad-tabs="" aria-label="Filtrer par mode de pilotage">
      {opts.map((f) => (
        <button
          key={f || 'tous'}
          type="button"
          aria-pressed={value === f}
          onClick={() => onChange(f)}
          className={`rounded border px-2 py-1 font-osd text-[10px] uppercase tracking-wider transition ${
            value === f ? 'border-[#ffd23a] bg-[#ffd23a] font-bold text-[#091118]' : 'border-[#2b4558] text-[#9fb2bf] hover:text-[#f3efe4]'
          }`}
        >
          {f ? FLIGHT_LABEL[f] : 'Tous'}
        </button>
      ))}
    </div>
  );
}

interface CourseRun { pilotId: string | null; pilotName: string; timeSec: number; maxKmh: number; flight?: string; createdAt: string }

function fmt(sec: number): string {
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

/** the server's board of an official course; without a server (GitHub Pages) a line says the record stays on the device */
interface ArcadeRun { pilotId: string | null; pilotName: string; score: number; deliveries: number; bestChain: number; flight?: string; createdAt: string }
const eur = (v: number) => v.toFixed(2).replace('.', ',') + ' €';

/** « Livraison Tarpin Chaud »: the server's board of a craft (top 10, each pilot's best), else the device's own best */
export function ArcadeBoard({ craft, pilotId }: { craft: 'drone' | 'trott'; pilotId?: string }) {
  const [flight, setFlight] = useState<'' | Flight>('');
  const [runs, setRuns] = useState<ArcadeRun[] | null | 'off'>(null);
  useEffect(() => {
    let live = true;
    setRuns(null);
    fetchJsonSafe<{ runs: ArcadeRun[] }>(`./api/arcade?craft=${craft}${flight && craft === 'drone' ? '&flight=' + flight : ''}`).then((j) => {
      if (live) setRuns(j && Array.isArray(j.runs) ? j.runs : 'off');
    });
    return () => { live = false; };
  }, [craft, flight]);
  const mine = typeof window !== 'undefined' ? window.__tarpin?.arcade?.best(craft === 'trott' ? 'car' : 'quad') : null;
  const empty = 'rounded border border-[#2b4558] bg-[#0c1822] p-3 text-center text-xs text-[#9fb2bf]';
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">Classement {craft === 'trott' ? 'trottinette' : 'drone'}</div>
        {craft === 'drone' ? <FlightFilter value={flight} onChange={setFlight} /> : null}
      </div>
      {runs === 'off' || runs === null || runs.length === 0 ? (
        <div className={empty}>
          {runs === null
            ? 'Chargement…'
            : `${runs === 'off' ? 'Classement en ligne indisponible ici. ' : ''}${mine ? `Votre meilleur score : ${eur(mine.s / 100)} (${mine.n} livraisons, série de ${mine.best}).` : 'Aucun score pour l’instant.'}`}
        </div>
      ) : (
        <div className="space-y-1">
          {runs.slice(0, 10).map((r, i) => (
            <div
              key={`${r.pilotId}-${r.createdAt}`}
              className={`flex items-center justify-between rounded border px-3 py-1.5 font-osd text-sm tabular-nums ${
                pilotId && r.pilotId === pilotId ? 'border-[#86dba8] bg-[#10241c]' : 'border-[#2b4558] bg-[#0c1822]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className={i === 0 ? 'text-[#ffd23a]' : 'text-[#9fb2bf]'}>#{i + 1}</span>
                <span className="font-body font-semibold text-[#f3efe4]">{r.pilotName}</span>
                <FlightBadge flight={r.flight} />
              </div>
              <span className="text-[#ffd23a]">
                {eur(r.score)} <span className="text-[11px] text-[#9fb2bf]">· {r.deliveries} liv.</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CourseBoard({ courseId, pilotId }: { courseId: string; pilotId?: string }) {
  const [flight, setFlight] = useState<'' | Flight>('');
  const [runs, setRuns] = useState<CourseRun[] | null | 'off'>(null);
  useEffect(() => {
    let live = true;
    setRuns(null);
    fetchJsonSafe<{ runs: CourseRun[] }>(`./api/runs?course=${encodeURIComponent(courseId)}${flight ? '&flight=' + flight : ''}`).then((j) => {
      if (live) setRuns(j && Array.isArray(j.runs) ? j.runs : 'off');
    });
    return () => { live = false; };
  }, [courseId, flight]);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="font-osd text-xs uppercase tracking-wider text-[#9fb2bf]">Classement du parcours</div>
        <FlightFilter value={flight} onChange={setFlight} />
      </div>
      {runs === 'off' ? (
        <div className="rounded border border-[#2b4558] bg-[#0c1822] p-3 text-center text-xs text-[#9fb2bf]">
          Classement en ligne indisponible ici : votre record reste sur cet appareil.
        </div>
      ) : runs === null ? (
        <div className="rounded border border-[#2b4558] bg-[#0c1822] p-3 text-center text-xs text-[#9fb2bf]">Chargement…</div>
      ) : runs.length === 0 ? (
        <div className="rounded border border-[#2b4558] bg-[#0c1822] p-3 text-center text-xs text-[#9fb2bf]">
          {flight ? `Aucun temps en mode ${FLIGHT_LABEL[flight]} pour l’instant.` : 'Aucun temps pour l’instant : le vôtre ouvrira le classement.'}
        </div>
      ) : (
        <div className="space-y-1">
          {runs.slice(0, 10).map((r, i) => (
            <div
              key={`${r.pilotId}-${r.createdAt}`}
              className={`flex items-center justify-between rounded border px-3 py-1.5 font-osd text-sm tabular-nums ${
                pilotId && r.pilotId === pilotId ? 'border-[#86dba8] bg-[#10241c]' : 'border-[#2b4558] bg-[#0c1822]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className={i === 0 ? 'text-[#ffd23a]' : 'text-[#9fb2bf]'}>#{i + 1}</span>
                <span className="font-body font-semibold text-[#f3efe4]">{r.pilotName}</span>
                <FlightBadge flight={r.flight} />
              </div>
              <span className="text-[#ffd23a]">{fmt(r.timeSec)}</span>
            </div>
          ))}
          {(() => {
            // « le fantôme du rival » (game-src/61-rival.js): in a race, the best run of the pilot just ahead flies with you
            const me = pilotId ? runs.findIndex((r) => r.pilotId === pilotId) : -1;
            const rival = me === 0 ? null : me > 0 ? runs[me - 1] : runs[runs.length - 1];
            return rival ? (
              <div className="pt-1 text-[11px] text-[#9fb2bf]">
                En course, le fantôme corail de <b className="text-[#ff9a6b]">{rival.pilotName}</b> ({fmt(rival.timeSec)}), juste devant vous, vole avec vous
                (réglage « Fantôme du rival » du menu).
              </div>
            ) : null;
          })()}
        </div>
      )}
    </div>
  );
}
