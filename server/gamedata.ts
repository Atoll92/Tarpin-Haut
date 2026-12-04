/* What the server knows of the game, read from the engine's own sources so that it can never drift from them:
   the official courses (gates, spawn) of game-src/32-circuit.js, the quarters of game-src/35-quartier.js and the districts' rectangles of
   game-src/20-districts.js (where a community circuit's gates may stand). Only the object literals are evaluated, in an empty context.
   Lookups go through Maps: a course id or a quarter sent by a client is never looked up among an object's inherited properties. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './config.ts';

export type Vec3 = [number, number, number];

export interface Course {
  id: string;
  title: string;
  km: number;
  spawn: Vec3;
  gates: { pos: Vec3; r: number; name: string }[];
  aiBestSec: number;
  /** straight lines spawn → gate 1 → … → last gate, each shortened by the hoops' radii: no flight can be shorter (game units) */
  minPath: number;
  /** the same, up to gate k (index k-1), for a race that stopped early */
  minPathTo: number[];
}

export interface GameData {
  /** metres to a game unit in Marseille global */
  S: number;
  courses: Map<string, Course>;
  quartiers: Map<string, string>;
  /** the levels a community circuit may be laid in (CIRC.LEVELS of 32-circuit.js) and where its gates may stand */
  levels: Map<string, LevelBounds>;
}

/** rectangles [x0, z0, x1, z1] in game units (a gate must be inside one of them, with `margin`), and the heights allowed */
export interface LevelBounds { rects: [number, number, number, number][]; margin: number; yMin: number; yMax: number; S: number }

export function insideLevel(b: LevelBounds, x: number, y: number, z: number): boolean {
  if (!(y >= b.yMin && y <= b.yMax)) return false;
  return b.rects.some((r) => x >= r[0] - b.margin && x <= r[2] + b.margin && z >= r[1] - b.margin && z <= r[3] + b.margin);
}

function literal(src: string, name: string, open: string, close: string): unknown {
  const head = `const ${name} = `;
  const i = src.indexOf(head);
  if (i < 0) throw new Error(`${name} not found`);
  const a = src.indexOf(open, i);
  // find the matching closing bracket (strings and comments in these literals hold no brackets that matter but quotes are skipped)
  let depth = 0, j = a, q: string | null = null;
  for (; j < src.length; j++) {
    const c = src[j];
    if (q) { if (c === '\\') j++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) break;
  }
  return vm.runInNewContext('(' + src.slice(a, j + 1) + ')', {}, { timeout: 200 });
}

interface RawCourse { id: string; title: string; km: number; spawn: [number, number]; spawnFallbackY?: number; aiBestSec?: number; gates: [number, number, number, number, string?][] }

/** a community circuit as the anti-cheat reads it: its gates are the reference, its start a few metres before the first gate (circStart of
   32-circuit.js) unless the author gave one */
export function communityCourse(id: number, nom: string, gates: number[][], spawn: [number, number] | null, km: number, sizes: number[] | null = null): Course {
  const g0 = gates[0];
  const sp: [number, number] = spawn || [g0[0] + Math.sin(g0[3]) * 5, g0[2] + Math.cos(g0[3]) * 5];
  return buildCourse({ id: 'c:' + id, title: nom, km, spawn: sp, spawnFallbackY: g0[1], gates: gates.map((g) => [g[0], g[1], g[2], g[3]] as [number, number, number, number]) }, 0.5, sizes);
}

/** r: the hoops' radius; sizes: one radius a gate (community circuits) */
export function buildCourse(c: RawCourse, r = 0.5, sizes: number[] | null = null): Course {
  const spawn: Vec3 = [c.spawn[0], c.spawnFallbackY ?? 0, c.spawn[1]];
  const gates = c.gates.map((g, k) => ({ pos: [g[0], g[1], g[2]] as Vec3, r: sizes?.[k] ?? r, name: g[4] || '' }));
  const minPathTo: number[] = [];
  let sum = 0, prev = spawn;
  for (let k = 0; k < gates.length; k++) {
    const p = gates[k].pos;
    const d = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    sum += Math.max(0, d - (k === 0 ? gates[k].r : gates[k].r + gates[k - 1].r));
    minPathTo.push(sum);
    prev = p;
  }
  return { id: c.id, title: c.title, km: c.km, spawn, gates, aiBestSec: c.aiBestSec || 365, minPath: sum, minPathTo };
}

let cached: GameData | null = null;

export function loadGameData(root = ROOT): GameData {
  if (cached && root === ROOT) return cached;
  const circ = fs.readFileSync(path.join(root, 'game-src', '32-circuit.js'), 'utf8');
  const quart = fs.readFileSync(path.join(root, 'game-src', '35-quartier.js'), 'utf8');
  const dists = fs.readFileSync(path.join(root, 'game-src', '20-districts.js'), 'utf8');
  const courses = new Map<string, Course>();
  for (const name of ['GRAND_TOUR', 'CORNICHE_TOUR', 'SPRINT_BONNE_MERE', 'SPRINT_PANIER', 'SPRINT_AUFFES', 'SPRINT_CALANQUES']) {
    const c = buildCourse(literal(circ, name, '{', '}') as RawCourse);
    courses.set(c.id, c);
  }
  const q = literal(quart, 'QUARTIERS', '[', ']') as [string, string][];
  const D = literal(dists, 'DISTRICTS', '{', '}') as Record<string, { box?: number[]; boxes?: number[][] }[]>;
  const rects: [number, number, number, number][] = [];
  for (const d of D.global || []) for (const b of [d.box, ...(d.boxes || [])]) if (b && b.length === 4) rects.push([b[0], b[1], b[2], b[3]]);
  const levels = new Map<string, LevelBounds>([
    ['global', { rects, margin: 20, yMin: -20, yMax: 400, S: 4 }],
    // the two single-pack levels: their pack's own square, with room (« Marseille, rue d'Italie » is 640 m a side, « Marseille BB » 5,8 km²)
    ['marseille', { rects: [[-130, -130, 130, 130]], margin: 0, yMin: -20, yMax: 300, S: 4 }],
    ['bb', { rects: [[-420, -420, 420, 420]], margin: 0, yMin: -20, yMax: 400, S: 4 }],
  ]);
  const data: GameData = { S: 4, courses, quartiers: new Map(q), levels };
  if (root === ROOT) cached = data;
  return data;
}
