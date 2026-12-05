/* « Le fantôme du rival »: the ghost of the pilot just ahead of you on a course's board (official courses, sprints, the daily challenge,
   community circuits 'c:<id>'), as in Trackmania or Neon White.
   Contract:
     A run sent to POST /api/runs or POST /api/daily/submit may carry `pbGhost`: the flight sampled every quarter second, in the format of
     the game's record ghost (game-src/50-chrono.js, chronoEncodePb): { v: 2, d: [t_cs, x_cm, y_cm, z_cm, qx_milli, qy_milli, qz_milli,
     qw_milli, …] } (integers, 8 a row, game units × 100 and quaternion × 1000). It is kept when the run passed the anti-cheat with its proof
     (status 'ok', proofOk) and is now the pilot's best run on that board; one ghost a pilot a board (its overall best, with the flight
     mode of that run). It is checked first: rows in time order, a quarter second or so apart, a unit quaternion each, ending at the run's
     time; it must go through every gate of the course in order, agree with the run's own half-second proof samples (within 2.5 units, nine
     in ten of them), and
     pass the anti-cheat's frame checks (checkFrames: no impossible speed, no teleport). Stored as a column-delta Int32 buffer, deflated:
     about 15 to 40 KB for a Corniche lap (at most GHOST.MAX_BYTES).
     GET /api/ghost/next?course=<id | c:<id> | daily>&pilotId=…&time=…&flight=…
       → { ghost: { v: 2, d }, pilotName, pilotId, timeSec, score?, rank, flight?, kind: 'rang' | 'proche' | 'debut', myBest }
         or { ghost: null, reason: 'premier' | 'aucun', myBest }.
       The reference is `time` (seconds; course boards) or else the pilot's own best on that board. The ghost is that of the pilot ranked
       just above it (kind 'rang', myBest); if that pilot has no ghost, the nearest faster ghost within reach (time ≥ 0.7 × the reference; on the
       daily board, the nearest better score) (kind 'proche'). With no reference (a first run), the slowest ghost of the board (kind 'debut').
       `flight` (assist|mouse|manual|acro|trott) keeps to ghosts flown that way. Banned pilots and runs no longer 'ok' are never served.
     Deleted with the pilot (players ON DELETE CASCADE) and with its run (an admin decision, a circuit's new version, the retention of
     daily runs); moved on « lier » (mergeGhosts, the faster of the two kept per board); in « Mes données » export. */
import zlib from 'node:zlib';
import type { Request, Response, Router } from 'express';
import { cleanId, type DB } from './db.ts';
import type { Course } from './gamedata.ts';
import { checkFrames, readSamples } from './anticheat.ts';
import type { Ctx } from './app.ts';

export const GHOST = {
  MIN_ROWS: 8,
  MAX_ROWS: 2700,        // the game keeps 2 600 rows (650 s) and a last one at the finish
  MAX_BYTES: 160 * 1024, // deflated
  MAX_GAP: 3,            // s between two rows (a crash and its respawn take ~1.7 s)
  END_TOL: 1,            // s: the last row against the run's time
  PROOF_TOL: 2.5,        // u: a proof sample against the ghost at the same time
  PROOF_MISS: 0.1,       // share of proof samples allowed off (respawns between rows)
  GATE_TOL: 2,           // u beyond the hoop's radius: the ghost's path against each gate's centre
  REACH: 0.7,            // the fallback ghost: no faster than 0.7 × the reference time
};

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 2e9;

/** the wire format → rows [t, x, y, z, qx, qy, qz, qw], or null when malformed */
export function decodeGhost(raw: unknown): number[][] | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as { v?: unknown; d?: unknown };
  if (o.v !== 2 || !Array.isArray(o.d) || o.d.length % 8 !== 0) return null;
  const n = o.d.length / 8;
  if (n < GHOST.MIN_ROWS || n > GHOST.MAX_ROWS) return null;
  const d = o.d as unknown[], out: number[][] = [];
  for (let i = 0; i < d.length; i += 8) {
    for (let k = 0; k < 8; k++) if (!isInt(d[i + k])) return null;
    const r = d as number[];
    out.push([r[i] / 100, r[i + 1] / 100, r[i + 2] / 100, r[i + 3] / 100, r[i + 4] / 1000, r[i + 5] / 1000, r[i + 6] / 1000, r[i + 7] / 1000]);
  }
  return out;
}

/** column deltas in an Int32Array, deflated */
export function packGhost(d: number[]): Buffer {
  const a = new Int32Array(d.length);
  for (let i = 0; i < d.length; i++) a[i] = i < 8 ? d[i] : d[i] - d[i - 8];
  return zlib.deflateRawSync(Buffer.from(a.buffer), { level: 6 });      // level 9 held the event loop 29-98 ms a record (perf review); 6: 3-14 ms, 3-6 % larger
}
export function unpackGhost(b: Buffer): number[] {
  const raw = zlib.inflateRawSync(b, { maxOutputLength: GHOST.MAX_ROWS * 32 });
  const a = new Int32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), d = new Array<number>(a.length);
  for (let i = 0; i < a.length; i++) d[i] = i < 8 ? a[i] : a[i] + d[i - 8];
  return d;
}

const dist3 = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** distance from point p to segment a–b (3D) */
function segDist(p: ArrayLike<number>, a: ArrayLike<number>, b: ArrayLike<number>): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const u = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L)) : 0;
  return Math.hypot(a[0] + ab[0] * u - p[0], a[1] + ab[1] * u - p[1], a[2] + ab[2] * u - p[2]);
}

/** is this ghost the flight of that run? '' when it is, else the reason (kept in the run's reasons, the run itself stands) */
export function checkGhost(course: Course, rows: number[][], T: number, proofGates: number[][] | null, proofFrames: number[][] | null): string {
  if (!(T > 0)) return 'ghost-time';
  if (rows[0][0] < 0 || rows[0][0] > GHOST.MAX_GAP) return 'ghost-start';
  const capped = rows.length >= 2550;                                  // the game stops sampling at 650 s: then only the finish row follows
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], qn = Math.hypot(r[4], r[5], r[6], r[7]);
    if (!(qn > 0.95 && qn < 1.05)) return `ghost-quat:${i}`;
    if (i) {
      const dt = r[0] - rows[i - 1][0];
      if (!(dt > 0)) return `ghost-order:${i}`;
      if (dt > GHOST.MAX_GAP && !(capped && i === rows.length - 1)) return `ghost-gap:${i}`;
    }
  }
  const last = rows[rows.length - 1][0];
  if (Math.abs(last - T) > GHOST.END_TOL) return 'ghost-end';
  if (!capped && rows.length < (T / 0.25) * 0.5) return 'ghost-sparse';
  // through every gate, in order
  let k = 1;
  for (let g = 0; g < course.gates.length; g++) {
    const G = course.gates[g], tol = G.r + GHOST.GATE_TOL;
    while (k < rows.length && segDist(G.pos, rows[k - 1].slice(1), rows[k].slice(1)) > tol) k++;
    if (k >= rows.length) return `ghost-gate:${g + 1}`;
  }
  // the same flight as the run's proof
  if (proofFrames && proofFrames.length) {
    let off = 0, j = 0;
    for (const f of proofFrames) {
      if (f[0] < rows[0][0] || f[0] > last) continue;
      while (j < rows.length - 2 && rows[j + 1][0] < f[0]) j++;
      const a = rows[j], b = rows[j + 1], u = Math.max(0, Math.min(1, (f[0] - a[0]) / Math.max(1e-3, b[0] - a[0])));
      const p = [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u];
      // a respawn between two rows: the proof sample is taken at once where the craft was put back, the next row is beside it
      if (Math.min(dist3(p, f.slice(1)), dist3(a.slice(1), f.slice(1)), dist3(b.slice(1), f.slice(1))) > GHOST.PROOF_TOL) off++;
    }
    if (off > Math.max(3, proofFrames.length * GHOST.PROOF_MISS)) return `ghost-proof:${off}`;
  }
  if (proofGates) {
    const f = checkFrames(course, rows.map((r) => [r[0], r[1], r[2], r[3]]), proofGates, T);
    if (f.hard.length) return 'ghost-' + f.hard[0];
  }
  return '';
}

interface GhostCand { player_id: string; run_id: number; time_sec: number | null; score: number; flight: string | null; name: string }
interface BestRow { player_id: string; id: number; time_sec: number | null; score: number }

export function makeGhosts(ctx: Ctx) {
  const { db, iso, limited, limits, ipOf } = ctx;
  const isDaily = (board: string) => board.startsWith('daily:');
  /* each pilot's best ok run on a board (course boards by time, the daily by score then time), banned pilots left out */
  const bestSql = (order: string) => `SELECT player_id, id, time_sec, score FROM (
      SELECT r.player_id, r.id, r.time_sec, r.score, ROW_NUMBER() OVER (PARTITION BY r.player_id ORDER BY ${order}, r.id ASC) AS rn
      FROM runs r JOIN players p ON p.id = r.player_id WHERE r.board = ? AND r.status = 'ok' AND p.banned = 0 AND (? = '' OR r.flight = ?)) WHERE rn = 1`;
  const ORDER_C = 'r.time_sec ASC', ORDER_D = 'r.score DESC, coalesce(r.time_sec, 1e9) ASC';
  const bestC = db.prepare(bestSql(ORDER_C) + ' ORDER BY time_sec ASC'), bestD = db.prepare(bestSql(ORDER_D) + ' ORDER BY score DESC, coalesce(time_sec, 1e9) ASC');
  const cands = db.prepare(`SELECT g.player_id, g.run_id, g.time_sec, g.score, g.flight, p.name FROM run_ghosts g
      JOIN players p ON p.id = g.player_id JOIN runs r ON r.id = g.run_id
      WHERE g.board = ? AND p.banned = 0 AND r.status = 'ok' AND (? = '' OR g.flight = ?)`);
  const blobQ = db.prepare('SELECT data FROM run_ghosts WHERE board = ? AND player_id = ?');      // only the chosen ghost's blob is read (cands carries none)
  const putQ = db.prepare(`INSERT INTO run_ghosts (board, player_id, run_id, time_sec, score, flight, rows, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(board, player_id) DO UPDATE SET run_id = excluded.run_id, time_sec = excluded.time_sec, score = excluded.score, flight = excluded.flight,
      rows = excluded.rows, data = excluded.data, created_at = excluded.created_at`);

  const better = (board: string, a: { time_sec: number | null; score: number }, b: { time_sec: number | null; score: number }) =>
    isDaily(board) ? a.score > b.score || (a.score === b.score && (a.time_sec ?? 1e9) < (b.time_sec ?? 1e9)) : (a.time_sec ?? 1e9) < (b.time_sec ?? 1e9);

  /** after a run is inserted (inside the submit's transaction or just after it): keep its ghost when it is the pilot's best on the board.
      Returns '' (kept or nothing sent), 'pas-meilleur', or the check's reason. */
  function offer(o: { board: string; course: Course; playerId: string | null; runId: number; timeSec: number | null; score: number; flight: string | null;
    status: string; proofOk: boolean; raw: unknown; proofGates: unknown; proofFrames: unknown }): string {
    if (o.raw === undefined || o.raw === null || !o.playerId) return '';
    if (o.status !== 'ok' || !o.proofOk || !(Number(o.timeSec) > 0)) return 'ghost-run-not-ok';
    const rows = decodeGhost(o.raw);
    if (!rows) return 'ghost-malformed';
    const why = checkGhost(o.course, rows, Number(o.timeSec), readSamples(o.proofGates, 128), readSamples(o.proofFrames));
    if (why) return why;
    const all = (isDaily(o.board) ? bestD : bestC).all(o.board, '', '') as BestRow[];
    const mine = all.find((r) => r.player_id === o.playerId);
    if (!mine || mine.id !== o.runId) return 'pas-meilleur';
    const data = packGhost((o.raw as { d: number[] }).d);
    if (data.length > GHOST.MAX_BYTES) return 'ghost-too-big';
    putQ.run(o.board, o.playerId, o.runId, o.timeSec, o.score, o.flight, rows.length, data, iso());
    return '';
  }

  function out(board: string, c: GhostCand, rank: number, kind: string, myBest: unknown) {
    const row = blobQ.get(board, c.player_id) as { data: Buffer } | undefined;
    if (!row) return { myBest, ghost: null, reason: 'aucun' };
    return { myBest, ghost: { v: 2, d: unpackGhost(row.data) }, pilotName: c.name, pilotId: c.player_id, timeSec: c.time_sec, ...(c.score ? { score: c.score } : {}),
      rank, flight: c.flight ?? undefined, kind };
  }

  /** the rival's ghost for a board (see the contract at the top) */
  function next(board: string, pilotId: string, time: number, flight: string) {
    const daily = isDaily(board);
    const best = ((daily ? bestD : bestC).all(board, flight, flight) as BestRow[]);
    const rankOf = new Map(best.map((r, i) => [r.player_id, i + 1]));
    const mineRow = pilotId ? best.find((r) => r.player_id === pilotId) : undefined;
    const myBest = mineRow ? { timeSec: mineRow.time_sec, score: mineRow.score, rank: rankOf.get(pilotId) } : null;
    const gs = (cands.all(board, flight, flight) as GhostCand[]).filter((c) => c.player_id !== pilotId);
    const ref: { time_sec: number | null; score: number } | null = !daily && time > 0 ? { time_sec: time, score: 0 } : mineRow || null;
    if (!ref) {
      if (!gs.length) return { ghost: null, reason: 'aucun', myBest };
      let slow = gs[0];
      for (const c of gs) if (better(board, slow, c)) slow = c;
      return out(board, slow, rankOf.get(slow.player_id) ?? 0, 'debut', myBest);
    }
    const ahead = best.filter((r) => r.player_id !== pilotId && better(board, r, ref));
    if (!ahead.length) return { ghost: null, reason: 'premier', myBest };
    const just = ahead[ahead.length - 1];
    const g = gs.find((c) => c.player_id === just.player_id);
    if (g) return out(board, g, rankOf.get(g.player_id) ?? 0, 'rang', myBest);
    // the pilot just ahead has no ghost: the nearest faster one within reach
    const reach = gs.filter((c) => better(board, c, ref) && (daily || (c.time_sec ?? 0) >= GHOST.REACH * (ref.time_sec ?? 0)));
    if (!reach.length) return { ghost: null, reason: 'aucun', myBest };
    let near = reach[0];
    for (const c of reach) if (better(board, near, c)) near = c;
    return out(board, near, rankOf.get(near.player_id) ?? 0, 'proche', myBest);
  }

  function mount(api: Router, boardOf: (course: string) => string | null, flightFilter: (v: unknown) => string) {
    api.get('/ghost/next', (req: Request, res: Response) => {
      if (limited(res, limits.ghostIp, 'ghost:' + ipOf(req))) return;
      const board = boardOf(String(req.query.course || ''));
      if (!board) return void res.status(404).json({ error: 'Parcours inconnu' });
      const t = Number(req.query.time);
      res.json(next(board, cleanId(req.query.pilotId), Number.isFinite(t) && t > 0 && t < 3600 ? t : 0, flightFilter(req.query.flight)));
    });
  }

  return { offer, next, mount };
}

/** « lier »: the ghosts of `src` go to `dst`, the faster of the two kept on a board both have (runs already moved to dst) */
export function mergeGhosts(db: DB, src: string, dst: string): void {
  const rows = db.prepare('SELECT board, player_id, time_sec, score FROM run_ghosts WHERE player_id IN (?, ?)').all(src, dst) as { board: string; player_id: string; time_sec: number | null; score: number }[];
  const by = new Map<string, { s?: typeof rows[0]; d?: typeof rows[0] }>();
  for (const r of rows) { const e = by.get(r.board) || {}; if (r.player_id === src) e.s = r; else e.d = r; by.set(r.board, e); }
  const del = db.prepare('DELETE FROM run_ghosts WHERE board = ? AND player_id = ?');
  for (const [board, { s, d }] of by) {
    if (!s || !d) continue;
    const sBetter = board.startsWith('daily:') ? s.score > d.score || (s.score === d.score && (s.time_sec ?? 1e9) < (d.time_sec ?? 1e9)) : (s.time_sec ?? 1e9) < (d.time_sec ?? 1e9);
    del.run(board, sBetter ? dst : src);
  }
  db.prepare('UPDATE run_ghosts SET player_id = ? WHERE player_id = ?').run(dst, src);
}
