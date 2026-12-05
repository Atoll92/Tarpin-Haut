/* « Livraison Tarpin Chaud », the arcade delivery mode (game-src/71-arcade.js): two boards, drone and scooter, of scores in euros.
   A run is sent as its deliveries [[from, to, tPick, tDrop, crashes since the last drop], …] (places of ARC_PLACES, seconds since « Zou ! »),
   its elapsed time, its score in cents and its best chain. The server does not take the score: it computes it again with the engine's own
   function (ARC_CALC, read from 71-arcade.js by gamedata.ts), and checks that the run could be played:
     - each order is one the game could have given: the pick-up a restaurant (kind 'r') PICK away from the last drop (the start for
       the first), the drop a landmark (kind 'l') DROP away from its pick-up, places that exist;
     - the times go forward, and no leg is shorter in time than its distance (less the two zones' radius) at the craft's top speed
       (ARC_RULES.V: above `soft` the run is kept hidden, « suspect »; above `hard` it is refused);
     - the clock never ran out: each drop before 180 s plus the bonuses of the deliveries before it, the end before the clock of all of them;
     - the score and the best chain claimed are the ones computed (else refused).
   Stored in `runs` (board 'arcade:livraison-drone' | 'arcade:livraison-trott', mode 'arcade', score in cents, time_sec the run's length,
   gates_passed the deliveries, best_combo the best chain, flight the way it was flown): no migration. */
import type { Request, Response, Router } from 'express';
import type { Ctx, RunRow } from './app.ts';
import { bump, cleanId, int } from './db.ts';
import type { ArcadeCalc, ArcadeData } from './gamedata.ts';
import type { Status } from './anticheat.ts';

export const ARCADE_BOARDS = { drone: 'arcade:livraison-drone', trott: 'arcade:livraison-trott' } as const;
export type ArcadeCraft = keyof typeof ARCADE_BOARDS;

export interface ArcadeVerdict { status: Status; reasons: string[]; calc: ArcadeCalc | null }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** the way a run was flown, as app.ts's cleanFlight (not imported: app.ts imports this file) */
const cleanFlight = (v: unknown, craft: ArcadeCraft): string | null => (craft === 'trott' ? 'trott' : typeof v === 'string' && ['assist', 'mouse', 'manual', 'acro'].includes(v) ? v : null);

/** is this run possible in the game, and what is it worth? (pure: the tests call it directly) */
export function checkArcade(A: ArcadeData, craft: ArcadeCraft, claim: { deliveries: unknown; elapsed: unknown; scoreCents: unknown; bestChain: unknown }): ArcadeVerdict {
  const R = A.rules, P = A.places, hard: string[] = [], soft: string[] = [];
  const L = claim.deliveries, T = claim.elapsed;
  if (!Array.isArray(L) || L.length < 1 || L.length > R.MAX_N) return { status: 'rejected', reasons: ['deliveries-invalid'], calc: null };
  if (!fin(T) || T <= 0 || T > R.TMAX + 0.5) return { status: 'rejected', reasons: ['elapsed-invalid'], calc: null };
  const rows: number[][] = [];
  for (const e of L as unknown[]) {
    if (!Array.isArray(e) || e.length !== 5 || !e.every(fin)) return { status: 'rejected', reasons: ['delivery-malformed'], calc: null };
    const [from, to, , , crashes] = e as number[];
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= P.length || to >= P.length || from === to) return { status: 'rejected', reasons: ['delivery-place'], calc: null };
    if (P[from][5] !== 'r' || P[to][5] !== 'l') return { status: 'rejected', reasons: ['delivery-kind'], calc: null };
    if (!Number.isInteger(crashes) || crashes < 0 || crashes > 999) return { status: 'rejected', reasons: ['delivery-crashes'], calc: null };
    rows.push((e as number[]).slice());
  }
  const trott = craft === 'trott', V = trott ? R.V.car : R.V.quad, d = (i: number, j: number) => Math.hypot(P[i][2] - P[j][2], P[i][3] - P[j][3]);
  const calc = A.calc(P, R, trott, rows);
  let anchor = R.START, prevT = 0, bonusBefore = 0, fast = 0;
  for (let i = 0; i < rows.length && !hard.length; i++) {
    const [from, to, tp, td] = rows[i], n = i + 1;
    const dp = d(anchor, from), dd = d(from, to);
    if (dp < R.PICK[0] - 1 || dp > R.PICK[1] + 1) { hard.push(`pick-range:${n}:${dp.toFixed(0)}`); break; }
    if (dd < R.DROP[0] - 1 || dd > R.DROP[1] + 1) { hard.push(`drop-range:${n}:${dd.toFixed(0)}`); break; }
    if (!(tp > prevT) || !(td > tp)) { hard.push(`time-order:${n}`); break; }
    // the start: the craft waits at the start place's spot (3 units of room for where the start was set); a zone is entered at its rim
    const legs: [number, number, string][] = [[Math.max(0, dp - R.R - (i === 0 ? 3 : R.R)), tp - prevT, 'pick'], [Math.max(0, dd - 2 * R.R), td - tp, 'drop']];
    for (const [len, dt, k] of legs) {
      const v = len / dt;
      if (v > V[1]) { hard.push(`leg-speed:${n}:${k}:${v.toFixed(1)}u/s`); break; }
      if (v > V[0]) fast++;
    }
    if (td > R.T0 + bonusBefore + 0.5) { hard.push(`clock-out:${n}`); break; }
    bonusBefore += calc.legs[i][5];
    anchor = to; prevT = td;
  }
  if (!hard.length) {
    if (T < prevT - 0.01) hard.push('elapsed-before-last-drop');
    else if (T > R.T0 + calc.bonus + 0.5) hard.push(`elapsed-after-clock:${(R.T0 + calc.bonus).toFixed(0)}`);
    if (claim.scoreCents !== calc.score) hard.push(`score-mismatch:${calc.score}`);
    if (claim.bestChain !== calc.best) hard.push(`chain-mismatch:${calc.best}`);
  }
  if (fast) soft.push(`legs-fast:${fast}`);
  return { status: hard.length ? 'rejected' : soft.length ? 'suspect' : 'ok', reasons: [...hard, ...soft], calc };
}

export const arcadeRunOut = (r: RunRow) => ({ pilotId: r.player_id, pilotName: r.pilot_name, score: r.score / 100, deliveries: r.gates_passed ?? 0, bestChain: r.best_combo,
  timeSec: r.time_sec, flight: r.flight ?? undefined, createdAt: r.created_at });

export function makeArcade(ctx: Ctx) {
  const { db, game, limits, limited, pilotFor, ipOf, iso, dirty } = ctx;
  const topQ = db.prepare(`SELECT * FROM (
      SELECT r.*, ROW_NUMBER() OVER (PARTITION BY r.player_id ORDER BY r.score DESC, r.id ASC) AS rn
      FROM runs r JOIN players p ON p.id = r.player_id WHERE r.board = ? AND r.status = 'ok' AND p.banned = 0 AND (? = '' OR r.flight = ?))
    WHERE rn = 1 ORDER BY score DESC, id ASC LIMIT ?`);
  const top = (board: string, n: number, flight = '') => (topQ.all(board, flight, flight, n) as RunRow[]).map(arcadeRunOut);
  const ins = db.prepare(`INSERT INTO runs (player_id, pilot_name, board, course_id, mode, craft, flight, score, time_sec, time_left, gates_passed, won, best_combo, max_kmh, status, reasons, proof, created_at)
    VALUES (@player_id, @pilot_name, @board, @course_id, 'arcade', @craft, @flight, @score, @time_sec, NULL, @gates_passed, NULL, @best_combo, 0, @status, @reasons, 0, @created_at)`);
  const craftOf = (v: unknown): ArcadeCraft | null => (v === 'drone' || v === 'quad' ? 'drone' : v === 'trott' || v === 'car' ? 'trott' : null);
  const flightQ = (v: unknown, craft: ArcadeCraft) => (craft === 'trott' ? '' : typeof v === 'string' && ['assist', 'mouse', 'manual', 'acro'].includes(v) ? v : '');

  function mount(api: Router) {
    api.get('/arcade', (req: Request, res: Response) => {
      const craft = craftOf(req.query.craft) || 'drone', flight = flightQ(req.query.flight, craft);
      res.json({ craft, board: ARCADE_BOARDS[craft], runs: top(ARCADE_BOARDS[craft], 20, flight), ...(flight ? { flight } : {}) });
    });
    api.post('/arcade', (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown>;
      if (limited(res, limits.submitIp, 'sub:' + ipOf(req))) return;
      if (!cleanId(body.pilotId)) return void res.status(400).json({ error: 'pilotId requis' });
      const craft = craftOf(body.craft);
      if (!craft) return void res.status(400).json({ error: 'Engin inconnu (drone ou trott)' });
      const { p, ok } = pilotFor(req, res, { create: true, bind: true });
      if (!ok || !p) return;
      if (limited(res, limits.submitPilot, 'sub:' + p.id)) return;
      const v = checkArcade(game.arcade, craft, { deliveries: body.deliveries, elapsed: body.elapsed, scoreCents: body.scoreCents, bestChain: body.bestChain });
      if (v.status !== 'rejected' && !(v.calc && v.calc.score > 0)) return void res.status(400).json({ error: 'Score invalide' });
      const board = ARCADE_BOARDS[craft], score = v.calc ? v.calc.score : 0;
      const prev = (top(board, 200).find((x) => x.pilotId === p.id)?.score ?? 0) * 100;
      const r = ins.run({ player_id: p.id, pilot_name: p.name, board, course_id: 'arcade-livraison-' + craft, craft: craft === 'trott' ? 'car' : 'quad',
        flight: cleanFlight(body.flight, craft), score: v.status === 'rejected' ? 0 : score, time_sec: fin(body.elapsed) ? +body.elapsed.toFixed(2) : null,
        gates_passed: Array.isArray(body.deliveries) ? body.deliveries.length : 0, best_combo: v.calc ? v.calc.best : int(body.bestChain, 0, 999, 0),
        status: v.status, reasons: v.reasons.length ? JSON.stringify(v.reasons) : null, created_at: iso() });
      bump(db, 'arcade-' + v.status);
      dirty();
      const runs = top(board, 20);
      const rank = v.status === 'ok' ? runs.findIndex((x) => x.pilotId === p.id) + 1 : 0;
      const out = { status: v.status, runId: Number(r.lastInsertRowid), score: score / 100, rank, isBest: v.status === 'ok' && score > prev, runs, pilotId: p.id };
      if (v.status === 'rejected') return void res.status(422).json({ ...out, error: 'Score refusé par le contrôle', reasons: v.reasons });
      res.status(v.status === 'suspect' ? 202 : 200).json(v.status === 'suspect' ? { ...out, reasons: v.reasons } : out);
    });
  }
  return { mount, top };
}
