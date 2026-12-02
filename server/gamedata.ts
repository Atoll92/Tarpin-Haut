/* What the server knows of the game, read from the engine's own sources so that it can never drift from them:
   the official courses (gates, spawn) of game-src/32-circuit.js and the quarters of game-src/35-quartier.js.
   Only the object literals are evaluated, in an empty context. */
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
  courses: Record<string, Course>;
  quartiers: Record<string, string>;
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

export function buildCourse(c: RawCourse, r = 0.5): Course {
  const spawn: Vec3 = [c.spawn[0], c.spawnFallbackY ?? 0, c.spawn[1]];
  const gates = c.gates.map((g) => ({ pos: [g[0], g[1], g[2]] as Vec3, r, name: g[4] || '' }));
  const minPathTo: number[] = [];
  let sum = 0, prev = spawn;
  for (let k = 0; k < gates.length; k++) {
    const p = gates[k].pos;
    const d = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    sum += Math.max(0, d - (k === 0 ? r : 2 * r));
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
  const courses: Record<string, Course> = {};
  for (const name of ['GRAND_TOUR', 'CORNICHE_TOUR']) {
    const c = buildCourse(literal(circ, name, '{', '}') as RawCourse);
    courses[c.id] = c;
  }
  const q = literal(quart, 'QUARTIERS', '[', ']') as [string, string][];
  const data: GameData = { S: 4, courses, quartiers: Object.fromEntries(q) };
  if (root === ROOT) cached = data;
  return data;
}
