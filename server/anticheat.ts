/* Is a race time possible? Three layers, from the claim alone to the replay sample sent with it.
   Speeds are in game units a second (Marseille global: 1 unit = 4 m), from the flight model of game-src/02-drone.js and 38-pro.js:
     assisted quad  5.6 u/s commanded (22 m/s);  manual  13 u/s level, ~17 diving (thrust 2.35 g, drag (0.3 + 0.1 v) v);
     acro (default thrust 3.2 g)  ~16 level, ~19 diving;  Pilote Pro at its extremes (thrust 8 g, drag × 0.4)  ~43 u/s.
   The strong AI rival flies the Grand Tour in 6:56 (416 s, k45, 2 December 2026). Verdicts:
     ok        shown on the boards;
     suspect   kept but hidden until approved (POST /api/admin/runs/:id): possible only with Pilote Pro pushed far, or too good to be sure;
     rejected  impossible in the game: kept 30 days for review, never shown. */
import type { Course, Vec3 } from './gamedata.ts';

export const PHYS = {
  V_SOFT: 20,       // u/s (80 m/s, 288 km/h): more than the game's own settings give, diving included
  V_HARD: 45,       // u/s (180 m/s): more than Pilote Pro gives at its extremes
  A_SOFT: 60,       // u/s², between samples half a second apart
  GATE_TOL: 2.5,    // u: the hoop's radius (0.5) and one frame of flight at V_HARD (1.5), with room
  RESPAWN_TOL: 3,   // u: a crash or « R » puts the craft back at the last gate passed, or at the start
  A_RESPAWN: 80,    // u/s²: how hard the craft may pull away from where it was put back before the next sample (Pilote Pro, thrust 8 g: ~68)
  AI_RATIO: 0.5,    // under half the strong AI's time: suspect
  TIME_TOL: 0.25,   // s: the last gate's time against the time claimed
  SAMPLE: 0.5,      // s: the game samples the flight every half second
};

/** the strong AI's measured times; other courses get the Grand Tour's average speed over their own shortest path */
export const AI_STRONG_SEC: Record<string, number> = { 'grand-tour-marseille': 416, 'corniche-velodrome-cma': 372,
  'sprint-bonne-mere': 66, 'sprint-panier-major': 64, 'sprint-auffes-pharo': 73, 'sprint-goudes-callelongue': 74 };      // the calanques sprint: k65, 4 December 2026      // the sprints: the strong lead rival, k65 (3 December 2026)   // Corniche: the strong rival's lead lap, k65 (3 December 2026)

export type Status = 'ok' | 'suspect' | 'rejected';
export interface Verdict { status: Status; reasons: string[]; proofOk: boolean; maxSpeed: number }

export interface RaceClaim { timeSec: number; gatesPassed: number; won: boolean }
export interface Proof { v?: unknown; course?: unknown; gates?: unknown; frames?: unknown }

export function aiReference(course: Course, all: Map<string, Course>): number {
  if (Object.hasOwn(AI_STRONG_SEC, course.id)) return AI_STRONG_SEC[course.id];
  const gt = all.get('grand-tour-marseille');
  const v = gt ? gt.minPath / AI_STRONG_SEC['grand-tour-marseille'] : 6.6;
  return course.minPath / v;
}

const dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** [t, x, y, z] rows (a ghost's 8-number frames are read the same way), or null when malformed */
export function readSamples(raw: unknown, max = 2400): number[][] | null {
  if (!Array.isArray(raw) || raw.length > max) return null;
  const out: number[][] = [];
  for (const f of raw) {
    if (!Array.isArray(f) || f.length < 4 || !f.slice(0, 4).every(fin)) return null;
    out.push([f[0], f[1], f[2], f[3]]);
  }
  return out;
}

export function checkRace(course: Course, all: Map<string, Course>, claim: RaceClaim, proof: Proof | null, opts: { proofMissing: 'suspect' | 'reject' }): Verdict {
  const hard: string[] = [], soft: string[] = [];
  const N = course.gates.length;
  const { timeSec: T, gatesPassed: gp, won } = claim;
  let maxSpeed = 0, proofOk = false;

  // 1. the claim alone
  if (!fin(T) || T <= 0 || T > 3600) hard.push('time-invalid');
  if (!Number.isInteger(gp) || gp < 0 || gp > N) hard.push('gates-invalid');
  if (won && gp !== N) hard.push('won-without-all-gates');
  if (hard.length) return { status: 'rejected', reasons: hard, proofOk, maxSpeed };
  if (gp > 0) {
    const floor = course.minPathTo[gp - 1];
    if (T < floor / PHYS.V_HARD) hard.push(`floor-hard:${(floor / PHYS.V_HARD).toFixed(1)}s`);
    else if (T < floor / PHYS.V_SOFT) soft.push(`floor-soft:${(floor / PHYS.V_SOFT).toFixed(1)}s`);
  }
  if (won) {
    const ref = aiReference(course, all) * PHYS.AI_RATIO;
    if (T < ref) soft.push(`faster-than-half-ai:${ref.toFixed(1)}s`);
  }

  // 2. the replay sample: one [t, x, y, z] at each gate, and the flight every half second
  if (!proof || proof.gates === undefined) {
    if (won) (opts.proofMissing === 'reject' ? hard : soft).push('proof-missing');
  } else {
    const before = hard.length + soft.length;
    if (proof.v !== 1) hard.push('proof-version');
    if (proof.course !== course.id) hard.push('proof-course');
    const gates = readSamples(proof.gates, 128);
    if (!gates) hard.push('proof-gates-malformed');
    else if (gates.length !== gp) hard.push(`proof-gates-count:${gates.length}/${gp}`);
    else {
      let prevT = 0, prevP: ArrayLike<number> = course.spawn;
      for (let i = 0; i < gates.length; i++) {
        const [t, ...p] = gates[i];
        if (!(t > prevT) || t > T + PHYS.TIME_TOL) { hard.push(`gate-time:${i + 1}`); break; }
        const off = dist(p, course.gates[i].pos);
        if (off > PHYS.GATE_TOL - 0.5 + course.gates[i].r) {   // a community circuit may have bigger hoops (sizes)
          hard.push(`gate-far:${i + 1}:${off.toFixed(1)}u`); break; }
        // the straight line between two passes is the shortest way; the start's height is not known, so it is measured flat and 3 u shorter
        const d = i === 0 ? Math.max(0, Math.hypot(p[0] - prevP[0], p[2] - prevP[2]) - 3) : dist(p, prevP);
        const v = d / (t - prevT);
        if (v > PHYS.V_HARD) { hard.push(`leg-speed:${i + 1}:${v.toFixed(1)}u/s`); break; }
        if (v > PHYS.V_SOFT) soft.push(`leg-fast:${i + 1}:${v.toFixed(1)}u/s`);
        prevT = t; prevP = p;
      }
      if (won && !hard.length && gates.length && Math.abs(gates[gates.length - 1][0] - T) > PHYS.TIME_TOL) hard.push('finish-time-mismatch');
    }
    const frames = readSamples(proof.frames);
    if (!frames) hard.push('proof-frames-malformed');
    else if (gates && !hard.length) {
      const f = checkFrames(course, frames, gates, T);
      hard.push(...f.hard); soft.push(...f.soft); maxSpeed = f.maxSpeed;
    }
    proofOk = hard.length + soft.length === before;
  }
  const status: Status = hard.length ? 'rejected' : soft.length ? 'suspect' : 'ok';
  return { status, reasons: [...hard, ...soft], proofOk, maxSpeed };
}

/** the half-second samples: in time order, no speed the craft cannot reach unless it is put back at a gate, near each gate when it is passed */
export function checkFrames(course: Course, frames: number[][], gates: number[][], T: number): { hard: string[]; soft: string[]; maxSpeed: number } {
  const hard: string[] = [], soft: string[] = [];
  let maxSpeed = 0, fast = 0, jerky = 0;
  const expected = T / PHYS.SAMPLE;
  if (frames.length < Math.min(10, expected * 0.5) || frames.length < expected * 0.4) soft.push(`frames-sparse:${frames.length}`);
  if (frames.length && frames[frames.length - 1][0] > T + 1) hard.push('frames-after-finish');
  const lastGateAt = (t: number) => { let k = 0; while (k < gates.length && gates[k][0] <= t + 0.05) k++; return k; };
  let prevV: number[] | null = null, prevMid = 0;
  for (let i = 1; i < frames.length && !hard.length; i++) {
    const a = frames[i - 1], b = frames[i], dt = b[0] - a[0];
    if (!(dt > 0)) { hard.push(`frames-order:${i}`); break; }
    const v = [(b[1] - a[1]) / dt, (b[2] - a[2]) / dt, (b[3] - a[3]) / dt], sp = Math.hypot(v[0], v[1], v[2]);
    if (sp > PHYS.V_SOFT) {
      const k = lastGateAt(b[0]);
      const home = k ? course.gates[k - 1].pos : course.spawn;
      const back = k ? dist(b.slice(1), home) : Math.hypot(b[1] - home[0], b[3] - home[2]);
      // put back after a crash or « R »: costs time, never gains it. The next sample may come up to half a second later, and a strong
      // quad has flown off by then (from rest: a t² / 2), so the craft only has to be that close to where it was put back
      if (back <= PHYS.RESPAWN_TOL + (k ? 0 : 2) + 0.5 * PHYS.A_RESPAWN * Math.min(dt, 1) ** 2) { prevV = null; continue; }
      if (sp > PHYS.V_HARD) { hard.push(`frame-speed:${i}:${sp.toFixed(1)}u/s`); break; }
      fast++;
    }
    if (sp > maxSpeed) maxSpeed = sp;
    const mid = (a[0] + b[0]) / 2;
    if (prevV) {
      const acc = Math.hypot(v[0] - prevV[0], v[1] - prevV[1], v[2] - prevV[2]) / Math.max(0.05, mid - prevMid);
      if (acc > PHYS.A_SOFT) jerky++;
    }
    prevV = v; prevMid = mid;
  }
  if (fast >= 3) soft.push(`frames-fast:${fast}`);
  if (jerky >= 4) soft.push(`frames-accel:${jerky}`);
  // where the samples put the craft when each gate was passed
  let far = 0;
  for (let g = 0; g < gates.length && !hard.length; g++) {
    const t = gates[g][0];
    let j = 0;
    while (j < frames.length - 1 && frames[j + 1][0] < t) j++;
    const a = frames[j], b = frames[Math.min(j + 1, frames.length - 1)];
    if (!a || !b || t < a[0] - 1 || t > b[0] + 1) { far++; continue; }
    const u = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
    const p: Vec3 = [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u];
    if (dist(p, gates[g].slice(1)) > 3 + 0.3 * dist(a.slice(1), b.slice(1))) far++;
  }
  if (far > 2) soft.push(`frames-miss-gates:${far}`);
  return { hard, soft, maxSpeed };
}

/** the top speed a run may claim, km/h: what its samples show (averages over half a second, so with room), never above what the game allows */
export function maxKmhCap(maxSpeedUnits: number, S: number): number {
  const hardCap = Math.round(PHYS.V_HARD * S * 3.6);
  if (!(maxSpeedUnits > 0)) return Math.round(PHYS.V_SOFT * S * 3.6);
  return Math.min(hardCap, Math.round(maxSpeedUnits * S * 3.6 * 1.6 + 30));
}
