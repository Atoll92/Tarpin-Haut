/* The API of Tarpin Haut and, optionally, the site itself (dist/) and the game's data (levels/, vendor/, data/, landing/).
   Built by createApp() so that the tests can run it on an empty database; server.ts adds Vite in development and listens.
   Rules kept throughout (review of 2 December 2026):
   - a per-pilot rate bucket is taken only once the pilot's device key has been checked (pilot ids are public: a bucket taken before
     would let anyone lock a rival out);
   - a pilot is created only by a request that carries a device key, and no more than NEW_PILOTS_PER_HOUR an hour for the whole server;
   - ids sent by a client are looked up in Maps or with Object.hasOwn, never among an object's inherited properties;
   - addresses are only counted in memory (an IPv6 address for its /64) or, for reports, kept as a salted hash of their prefix. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { Config } from './config.ts';
import { bump, cleanId, cleanKey, dayKey, hashKey, int, type DB } from './db.ts';
import type { Course, GameData } from './gamedata.ts';
import { checkRace, maxKmhCap, PHYS, readSamples, type Proof, type Status } from './anticheat.ts';
import { dailyChallengeFor, dailyRaceScore, parisDayKey } from './daily.ts';
import { acceptName } from './names.ts';
import { ipKey, makeLimits, type Buckets, type Limits } from './ratelimit.ts';
import { makeCircuits } from './circuits.ts';
import { makeArcade } from './arcade.ts';
import { identityStore, mountIdentity } from './identity.ts';
import { makeGhosts, unpackGhost } from './fantomes.ts';
import { hasShareQuery, injectOgHtml, resolveOgMeta } from './og.ts';

export interface AppDeps { cfg: Config; db: DB; game: GameData; limits?: Limits; now?: () => number }

export interface PlayerRow {
  id: string; name: string; quartier: string | null; km: number; eur: number; sard: number; style: number;
  best_combo: number; max_kmh: number; banned: number; last_sync: number; created_at: string; updated_at: string; score: number;
}
export interface RunRow {
  id: number; player_id: string | null; pilot_name: string; board: string; course_id: string | null; mode: string; craft: string; score: number;
  time_sec: number | null; time_left: number | null; gates_passed: number | null; won: number | null; best_combo: number; max_kmh: number;
  status: Status; reasons: string | null; proof: number; created_at: string; flight: string | null;
}

const S_KMH = (S: number) => Math.round(PHYS.V_SOFT * S * 3.6);          // the top speed a tally may claim (288 km/h)
const CONTACT = 'écrivez à l’adresse de contact des mentions légales';

const pos = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };

function playerOut(p: PlayerRow) {
  return { pilotId: p.id, pilotName: p.name, km: +p.km.toFixed(3), eur: +p.eur.toFixed(2), sard: p.sard, style: p.style, bestCombo: p.best_combo, maxKmh: p.max_kmh,
    score: Math.round(p.style + p.km * 120 + p.eur * 15 + p.sard * 40), updatedAt: p.updated_at };
}
function dailyRunOut(r: RunRow) {
  return { pilotId: r.player_id || undefined, pilotName: r.pilot_name, score: r.score, bestCombo: r.best_combo, maxKmh: r.max_kmh,
    timeSec: r.time_sec ?? undefined, timeLeft: r.time_left ?? undefined, gatesPassed: r.gates_passed ?? undefined,
    won: r.won === null ? undefined : !!r.won, flight: r.flight ?? undefined, createdAt: r.created_at };
}
/** the way a run was flown, as the game sends it (chrono.flight); the scooter is always 'trott' */
export const FLIGHTS = ['assist', 'mouse', 'manual', 'acro', 'trott'] as const;
export const cleanFlight = (v: unknown, craft = 'quad'): string | null => (craft === 'car' ? 'trott' : typeof v === 'string' && v !== 'trott' && (FLIGHTS as readonly string[]).includes(v) ? v : null);
/** a board's filter (?flight=acro): one of FLIGHTS, else none */
const flightFilter = (v: unknown) => (typeof v === 'string' && (FLIGHTS as readonly string[]).includes(v) ? v : '');

export interface PilotFor { p: PlayerRow | null; ok: boolean; keyless?: boolean; moved?: boolean }

/** what the routes share */
export interface Ctx {
  db: DB; game: GameData; cfg: Config; limits: Limits; now: () => number; iso: () => string;
  limited: (res: Response, b: Buckets, key: string) => boolean;
  pilotFor: (req: Request, res: Response, o: { create: boolean; bind: boolean }) => PilotFor;
  ipOf: (req: Request) => string;
  dirty: () => void;
  renameTx: (id: string, name: string) => number;
  courseTop: (board: string, n: number, flight?: string) => ReturnType<typeof courseRunOut>[];
}
export const courseRunOut = (r: RunRow) => ({ pilotId: r.player_id, pilotName: r.pilot_name, timeSec: r.time_sec, maxKmh: r.max_kmh, flight: r.flight ?? undefined, createdAt: r.created_at });

export function createApp({ cfg, db, game, limits = makeLimits(undefined, cfg), now = Date.now }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', cfg.trustProxy);
  const sweep = setInterval(() => { for (const b of Object.values(limits)) (b as Buckets).sweep(); }, 60_000);
  sweep.unref();
  const iso = () => new Date(now()).toISOString();
  const ipOf = (req: Request) => ipKey(req.ip);

  /* ---------------------------------------------------------------- CORS: the GitHub Pages site and the domains named in CORS_ORIGINS */
  const origins = new Set(cfg.corsOrigins.map((o) => o.replace(/\/+$/, '')));
  const devOrigin = (o: string) => !cfg.isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  app.use((req, res, next) => {
    const o = req.headers.origin;
    if (o && (origins.has(o) || devOrigin(o))) {
      res.setHeader('Access-Control-Allow-Origin', o);
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Max-Age', '86400');
        return void res.status(204).end();
      }
    }
    next();
  });

  /* ---------------------------------------------------------------- the API */
  const api = express.Router();
  api.use(express.json({ limit: '512kb' }));
  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (limited(res, limits.ip, 'ip:' + ipOf(req))) return;
    next();
  });

  function limited(res: Response, b: Buckets, key: string): boolean {
    const wait = b.take(key);
    if (!wait) return false;
    res.setHeader('Retry-After', String(Math.ceil(wait / 1000)));
    res.status(429).json({ error: 'Trop de requêtes, réessayez dans un instant' });
    try { bump(db, 'rate-limited'); } catch { /* counting is best effort */ }
    return true;
  }

  const getPlayer = db.prepare('SELECT * FROM players WHERE id = ?');
  const topPlayersQ = db.prepare('SELECT * FROM players WHERE banned = 0 ORDER BY score DESC, max_kmh DESC, name ASC LIMIT 50');
  const isTomb = db.prepare('SELECT 1 FROM tombstones WHERE id_hash = ?');
  const ids = identityStore(db);
  /* the top 50, kept a few seconds; any write to a pilot drops it */
  let topCache: { at: number; list: ReturnType<typeof playerOut>[] } | null = null;
  const dirty = () => { topCache = null; };
  function topPlayers() {
    const t = now();
    if (!topCache || t - topCache.at > 5000 || t < topCache.at) topCache = { at: t, list: (topPlayersQ.all() as PlayerRow[]).map(playerOut) };
    return topCache.list;
  }

  /** the pilot a request speaks for, recognised by one of its identities (server/identity.ts: the hash of the device key).
      - a known pilot with identities: the key must be one of them, otherwise a 403;
      - a known pilot without any (a pilot of the first server, of an old engine): `bind` gives it the key sent, if that key is no one
        else's; without `bind` (export, deletion) it comes back with `keyless`;
      - an unknown id whose key belongs to a pilot (its device was linked to another pilot, the pilot was merged): that pilot, `moved`;
      - otherwise, with `create` and a key, a new pilot. */
  function pilotFor(req: Request, res: Response, o: { create: boolean; bind: boolean }): PilotFor {
    const body = req.body as Record<string, unknown>;
    const id = cleanId(body.pilotId), key = cleanKey(body.deviceKey);
    if (!id) return { p: null, ok: true };
    const kh = key ? hashKey(key) : '';
    const owner = kh ? ids.ownerOf('device', kh) : null;
    const t = iso();
    const p = getPlayer.get(id) as PlayerRow | undefined;
    if (p) {
      if (owner === p.id) { ids.touch('device', kh, t); return { p, ok: true }; }
      if (ids.has(p.id) || owner) {
        res.status(403).json({ error: 'Ce pilote appartient à un autre appareil', code: 'autre-appareil' });
        return { p: null, ok: false };
      }
      if (kh && o.bind) { ids.add(p.id, 'device', kh, t); return { p, ok: true }; }
      return { p, ok: true, keyless: true };
    }
    if (owner) {
      const q = getPlayer.get(owner) as PlayerRow | undefined;
      if (q) { ids.touch('device', kh, t); return { p: q, ok: true, moved: true }; }
    }
    if (!o.create) return { p: null, ok: true };
    if (!key) { res.status(400).json({ error: 'Clé d’appareil requise', code: 'cle' }); return { p: null, ok: false }; }
    if (isTomb.get(hashKey('id:' + id))) { res.status(403).json({ error: 'Ce pilote a été effacé', code: 'efface' }); return { p: null, ok: false }; }
    if (limited(res, limits.newPilot, 'all')) return { p: null, ok: false };
    const { name } = acceptName(body.pilotName, id);
    db.transaction(() => {
      db.prepare('INSERT INTO players (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').run(id, name, t, t);
      ids.add(id, 'device', kh, t);
    })();
    bump(db, 'pilot-new');
    dirty();
    return { p: getPlayer.get(id) as PlayerRow, ok: true };
  }

  /** a new name for a pilot, everywhere it is shown: its runs on the boards and the ghost of the day */
  const renameTx = db.transaction((id: string, name: string) => {
    const n = db.prepare('UPDATE players SET name = ? WHERE id = ?').run(name, id).changes;
    db.prepare('UPDATE runs SET pilot_name = ? WHERE player_id = ?').run(name, id);
    db.prepare('UPDATE ghosts SET pilot_name = ? WHERE run_id IN (SELECT id FROM runs WHERE player_id = ?)').run(name, id);
    dirty();
    return n;
  });

  function rankOf(p: PlayerRow): number {
    if (p.banned) return 0;
    return (db.prepare('SELECT COUNT(*) AS n FROM players WHERE banned = 0 AND score > ?').get(p.score) as { n: number }).n + 1;
  }

  /* ---------------------------------------------------------------- course records (official courses and community circuits) */
  const courseTopQ = db.prepare(`SELECT * FROM (
      SELECT r.*, ROW_NUMBER() OVER (PARTITION BY r.player_id ORDER BY r.time_sec ASC) AS rn
      FROM runs r JOIN players p ON p.id = r.player_id WHERE r.board = ? AND r.status = 'ok' AND p.banned = 0 AND (? = '' OR r.flight = ?))
    WHERE rn = 1 ORDER BY time_sec ASC LIMIT ?`);
  const courseTop = (board: string, n: number, flight = '') => (courseTopQ.all(board, flight, flight, n) as RunRow[]).map(courseRunOut);

  const ctx: Ctx = { db, game, cfg, limits, now, iso, limited, pilotFor, courseTop, ipOf, dirty, renameTx };
  const circuits = makeCircuits(ctx);
  const ghosts = makeGhosts(ctx);
  const arcade = makeArcade(ctx);                                       // « Livraison Tarpin Chaud » (server/arcade.ts)                                       // « le fantôme du rival » (server/fantomes.ts)

  api.get('/health', (_req, res) => {
    const v = db.pragma('user_version', { simple: true });
    db.prepare('SELECT 1').get();
    res.json({ ok: true, schema: v, time: iso() });
  });

  // street index for the street search (the same file the game reads; cached)
  let rues: unknown = null;
  api.get('/rues', (_req, res) => {
    try {
      if (!rues) rues = JSON.parse(fs.readFileSync(path.join(cfg.assetsDir, 'levels', 'maps', 'global-rues.json'), 'utf8'));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(rues);
    } catch {
      res.status(404).json({ error: 'Rues non disponibles' });
    }
  });

  api.get('/players', (_req, res) => {
    res.json({ players: topPlayers() });
  });

  /* the game's tallies, sent every ten seconds of flight: what one sync may add is bounded by the time since the last one */
  api.post('/players/sync', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = cleanId(body.pilotId);
    if (!id) return void res.status(400).json({ error: 'pilotId requis' });
    const km0 = pos(body.km, 50), eur0 = pos(body.eur, 2000), sard0 = pos(body.sard, 200), style0 = pos(body.style, 50000);
    const asksName = typeof body.pilotName === 'string' && body.pilotName.trim() !== '';
    const adds = km0 > 0 || eur0 > 0 || sard0 > 0 || style0 > 0;
    // a sync that brings nothing creates no pilot
    const { p, ok } = pilotFor(req, res, { create: adds || asksName, bind: true });
    if (!ok) return;
    if (!p) return void res.json({ players: topPlayers(), rank: 0, score: 0 });
    const pid = p.id;                                                // the key's own pilot when the id was merged into another
    if (limited(res, limits.syncPilot, 'sync:' + pid)) return;
    const t = now();
    const dt = p.last_sync ? Math.max(1, Math.min(60, (t - p.last_sync) / 1000)) : 30;
    const km = Math.min(km0, (PHYS.V_SOFT * game.S / 1000) * dt);
    const eur = Math.min(eur0, 3 * dt + 60);
    const sard = Math.round(Math.min(sard0, 2 * dt + 20));
    const style = Math.round(Math.min(style0, 800 * dt + 3000));
    const maxKmh = Math.min(S_KMH(game.S), Math.round(pos(body.maxKmh, 400)));
    const bestCombo = int(body.bestCombo, 1, 9, 1);                 // the game's chain stops at ×9
    const named = asksName ? acceptName(body.pilotName, pid) : null;
    const q = typeof body.quartier === 'string' && game.quartiers.has(body.quartier) ? body.quartier : null;
    db.transaction(() => {
      if (named && !named.rejected && named.name !== p.name) renameTx(pid, named.name);   // a refused name leaves the pilot's own
      db.prepare(`UPDATE players SET km = km + ?, eur = eur + ?, sard = sard + ?, style = style + ?, best_combo = max(best_combo, ?),
        max_kmh = max(max_kmh, ?), quartier = coalesce(?, quartier), last_sync = ?, updated_at = ? WHERE id = ?`)
        .run(km, eur, sard, style, bestCombo, maxKmh, q, t, iso(), pid);
      if (q && (km > 0 || eur > 0 || sard > 0)) {
        db.prepare(`INSERT INTO quartier_tallies (quartier, player_id, km, eur, sard) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(quartier, player_id) DO UPDATE SET km = km + excluded.km, eur = eur + excluded.eur, sard = sard + excluded.sard`).run(q, pid, km, eur, sard);
      }
      bump(db, 'sync');
      if (km > 0) bump(db, 'km', km);
    })();
    dirty();
    const me = getPlayer.get(pid) as PlayerRow;
    res.json({ players: topPlayers(), rank: rankOf(me), score: playerOut(me).score, pilotId: pid, pilotName: me.name,
      ...(named?.rejected ? { nameRejected: true } : {}) });
  });

  /* « la guerre des quartiers » */
  api.get('/quartiers', (_req, res) => {
    const rows = db.prepare(`SELECT t.quartier AS id, sum(t.km) AS km, sum(t.eur) AS eur, sum(t.sard) AS sard, count(*) AS pilots
      FROM quartier_tallies t JOIN players p ON p.id = t.player_id WHERE p.banned = 0 GROUP BY t.quartier`).all() as { id: string; km: number; eur: number; sard: number; pilots: number }[];
    const by = new Map(rows.map((r) => [r.id, r]));
    const list = [...game.quartiers].map(([id, name]) => {
      const r = by.get(id) || { km: 0, eur: 0, sard: 0, pilots: 0 };
      return { id, name, km: +r.km.toFixed(2), eur: +r.eur.toFixed(2), sard: r.sard, pilots: r.pilots, score: Math.round(r.km * 120 + r.eur * 15 + r.sard * 40) };
    }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'fr'));
    res.json({ quartiers: list });
  });

  /* ---------------------------------------------------------------- the daily challenge */
  const boardTop = db.prepare(`SELECT * FROM (
      SELECT r.*, ROW_NUMBER() OVER (PARTITION BY coalesce(r.player_id, 'anon-' || r.id) ORDER BY r.score DESC, coalesce(r.time_sec, 1e9) ASC) AS rn
      FROM runs r LEFT JOIN players p ON p.id = r.player_id WHERE r.board = ? AND r.status = 'ok' AND coalesce(p.banned, 0) = 0 AND (? = '' OR r.flight = ?))
    WHERE rn = 1 ORDER BY score DESC, coalesce(time_sec, 1e9) ASC, best_combo DESC LIMIT ?`);
  const ghostOf = db.prepare('SELECT pilot_name, frames FROM ghosts WHERE board = ?');

  function dailyState(day: string, flight = '') {
    const board = 'daily:' + day;
    const g = ghostOf.get(board) as { pilot_name: string; frames: string } | undefined;
    return { board, flight: flight || undefined, leaderboard: (boardTop.all(board, flight, flight, 10) as RunRow[]).map(dailyRunOut), ghost: g ? (JSON.parse(g.frames) as number[][]) : null, ghostPilot: g ? g.pilot_name : '' };
  }

  api.get('/daily', (req, res) => {
    const day = parisDayKey(new Date(now()));
    const challenge = dailyChallengeFor(db, day);
    const st = dailyState(day, flightFilter(req.query.flight));          // ?flight=acro: that way of flying only (the ghost stays the day's #1)
    bump(db, 'home');
    res.json({ challenge, leaderboard: st.leaderboard, ghost: st.ghost, ghostPilot: st.ghostPilot, ...(st.flight ? { flight: st.flight } : {}) });
  });

  const insRun = db.prepare(`INSERT INTO runs (player_id, pilot_name, board, course_id, mode, craft, flight, score, time_sec, time_left, gates_passed, won, best_combo, max_kmh, status, reasons, proof, created_at)
    VALUES (@player_id, @pilot_name, @board, @course_id, @mode, @craft, @flight, @score, @time_sec, @time_left, @gates_passed, @won, @best_combo, @max_kmh, @status, @reasons, @proof, @created_at)`);

  api.post('/daily/submit', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (limited(res, limits.submitIp, 'sub:' + ipOf(req))) return;
    const { p, ok } = pilotFor(req, res, { create: true, bind: true });
    if (!ok) return;
    if (p && limited(res, limits.submitPilot, 'sub:' + p.id)) return;
    const day = parisDayKey(new Date(now()));
    const ch = dailyChallengeFor(db, day);
    const course = ch.mode === 'race' ? game.courses.get(ch.courseId) : undefined;
    const proof = (body.proof && typeof body.proof === 'object' && !Array.isArray(body.proof) ? body.proof : null) as Proof | null;
    // a race on another course (« Défi Chrono IA » of the Grand Tour…) is not today's challenge: nothing is kept
    if (course && proof && proof.course !== undefined && proof.course !== course.id) {
      return void res.status(409).json({ error: 'Ce vol n’est pas celui du défi du jour', code: 'pas-le-defi', courseId: course.id });
    }
    const named = acceptName(body.pilotName, p ? p.id : '');
    const asked = typeof body.pilotName === 'string' && body.pilotName.trim() !== '';
    const runName = p && (named.rejected || !asked) ? p.name : named.name;       // a refused or empty name leaves the pilot's own
    const bestCombo = int(body.bestCombo, 1, 9, 1);
    const claimedKmh = int(body.maxKmh, 0, 400, 0);
    let status: Status = 'ok', reasons: string[] = [], proofOk = false, score: number, maxKmh: number;
    let timeSec: number | null = null, timeLeft: number | null = null, gatesPassed: number | null = null, won: boolean | null = null;
    const ghost = readSamples(body.ghost, 900) && Array.isArray(body.ghost) && (body.ghost as unknown[]).every((f) => Array.isArray(f) && f.length === 8) ? (body.ghost as number[][]) : null;

    if (course) {
      timeSec = Number(body.timeSec);
      gatesPassed = Number(body.gatesPassed);
      won = body.won === true;
      if (proof && proof.frames === undefined && ghost) proof.frames = ghost;     // the ghost is the flight sampled every half second
      const v = checkRace(course, game.courses, { timeSec, gatesPassed, won }, proof, { proofMissing: cfg.proofMissing });
      ({ status, reasons, proofOk } = v);
      const serverTarget = Math.min(course.aiBestSec, ch.durationSec > 60 ? ch.durationSec : course.aiBestSec);
      const clientTarget = Number(body.timeSec) + Number(body.timeLeft);
      const target = Number.isFinite(clientTarget) && clientTarget >= 60 ? Math.min(serverTarget, clientTarget) : serverTarget;
      if (won && timeSec > target + 0.5) { status = 'rejected'; reasons.push(`won-after-target:${target}`); }
      timeLeft = Math.max(0, +(target - timeSec).toFixed(2));
      maxKmh = Math.min(claimedKmh, v.maxSpeed > 0 ? maxKmhCap(v.maxSpeed, game.S) : S_KMH(game.S));
      score = status === 'rejected' ? 0 : dailyRaceScore(!!won, timeLeft, gatesPassed, maxKmh);
    } else {
      // a freestyle day: the points cannot be replayed here, only bounded by the time given
      maxKmh = Math.min(claimedKmh, S_KMH(game.S));
      const cap = (ch.durationSec || 60) * 800 + 5000;
      score = int(body.score, 0, 500000, 0);
      if (score > cap) { status = 'suspect'; reasons = [`style-cap:${cap}`]; }
    }
    if (status !== 'rejected' && !(score > 0)) return void res.status(400).json({ error: 'Score invalide' });

    const prevTop = (boardTop.all('daily:' + day, '', '', 1) as RunRow[])[0]?.score ?? 0;
    let isNewRecord = false;
    const info = db.transaction(() => {
      if (p && status === 'ok' && runName !== p.name) renameTx(p.id, runName);
      const r = insRun.run({ player_id: p ? p.id : null, pilot_name: runName, board: 'daily:' + day, course_id: course ? course.id : null,
        mode: course ? 'race' : 'style', craft: 'quad', flight: cleanFlight(body.flight), score, time_sec: timeSec, time_left: timeLeft, gates_passed: gatesPassed, won: won === null ? null : won ? 1 : 0,
        best_combo: bestCombo, max_kmh: maxKmh, status, reasons: reasons.length ? JSON.stringify(reasons) : null, proof: proofOk ? 1 : 0, created_at: iso() });
      if (status === 'ok' && score > prevTop && ghost && ghost.length >= 10) {
        db.prepare('INSERT OR REPLACE INTO ghosts (board, run_id, pilot_name, frames, created_at) VALUES (?, ?, ?, ?, ?)')
          .run('daily:' + day, r.lastInsertRowid, runName, JSON.stringify(ghost.map((f) => f.map((n) => Math.round(n * 1000) / 1000))), iso());
        isNewRecord = true;
      }
      if (p && status === 'ok') {
        db.prepare('UPDATE players SET style = style + ?, best_combo = max(best_combo, ?), max_kmh = max(max_kmh, ?), updated_at = ? WHERE id = ?')
          .run(Math.min(score, 50000), bestCombo, maxKmh, iso(), p.id);
      }
      bump(db, 'run-' + status);
      return r;
    })();
    dirty();
    const fantome = course && body.pbGhost !== undefined ? ghosts.offer({ board: 'daily:' + day, course, playerId: p ? p.id : null, runId: Number(info.lastInsertRowid), timeSec, score,
      flight: cleanFlight(body.flight), status, proofOk, raw: body.pbGhost, proofGates: proof?.gates, proofFrames: proof?.frames }) : null;
    const st = dailyState(day);
    const out = { isNewRecord, leaderboard: st.leaderboard, ghostPilot: st.ghostPilot, status, score, runId: Number(info.lastInsertRowid), pilotId: p ? p.id : undefined,
      ...(named.rejected ? { nameRejected: true } : {}), ...(fantome !== null ? { fantome: fantome || 'garde' } : {}) };
    if (status === 'rejected') return void res.status(422).json({ ...out, error: 'Temps refusé par le contrôle', reasons });
    res.status(status === 'suspect' ? 202 : 200).json(status === 'suspect' ? { ...out, reasons } : out);
  });

  /* ---------------------------------------------------------------- records: the official courses (Grand Tour, Corniche) and community circuits ('c:<id>') */
  function courseFor(id: string): { c: Course; circuitId: number | null; sol: boolean; gone?: string } | null {
    const off = game.courses.get(id);
    if (off) return { c: off, circuitId: null, sol: false };
    return circuits.courseFor(id);
  }

  api.get('/runs', (req, res) => {
    const f = courseFor(String(req.query.course || ''));
    if (!f || f.gone) return void res.status(404).json({ error: 'Parcours inconnu', courses: [...game.courses.keys()] });
    const c = f.c;
    const flight = flightFilter(req.query.flight);                       // ?flight=acro: that way of flying only
    res.json({ course: { id: c.id, title: c.title, gates: c.gates.length, km: c.km }, runs: courseTop('course:' + c.id, 20, flight), ...(flight ? { flight } : {}) });
  });

  api.post('/runs', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (limited(res, limits.submitIp, 'sub:' + ipOf(req))) return;
    if (!cleanId(body.pilotId)) return void res.status(400).json({ error: 'pilotId requis' });
    const f = courseFor(String(body.courseId || ''));
    if (!f) return void res.status(404).json({ error: 'Parcours inconnu' });
    if (f.gone) return void res.status(410).json({ error: 'Ce parcours n’est plus en ligne', statut: f.gone });
    const craft = String(body.craft || 'quad');
    if (craft !== 'quad' && !(f.sol && craft === 'car')) return void res.status(400).json({ error: 'Seul le drone a un classement sur ce parcours' });
    const { p, ok } = pilotFor(req, res, { create: true, bind: true });
    if (!ok || !p) return;
    if (limited(res, limits.submitPilot, 'sub:' + p.id)) return;
    const c = f.c;
    const timeSec = Number(body.timeSec);
    const proof = (body.proof && typeof body.proof === 'object' && !Array.isArray(body.proof) ? body.proof : null) as Proof | null;
    const v = checkRace(c, game.courses, { timeSec, gatesPassed: c.gates.length, won: true }, proof, { proofMissing: cfg.proofMissing });
    const maxKmh = Math.min(int(body.maxKmh, 0, 400, 0), v.maxSpeed > 0 ? maxKmhCap(v.maxSpeed, game.S) : S_KMH(game.S));
    const r = insRun.run({ player_id: p.id, pilot_name: p.name, board: 'course:' + c.id, course_id: c.id, mode: 'race', craft, flight: cleanFlight(body.flight, craft), score: 0,
      time_sec: Number.isFinite(timeSec) ? +timeSec.toFixed(2) : null, time_left: null, gates_passed: c.gates.length, won: 1, best_combo: 1, max_kmh: maxKmh,
      status: v.status, reasons: v.reasons.length ? JSON.stringify(v.reasons) : null, proof: v.proofOk ? 1 : 0, created_at: iso() });
    bump(db, 'run-' + v.status);
    if (f.circuitId !== null) circuits.afterRun(f.circuitId, v.status);
    const fantome = body.pbGhost !== undefined ? ghosts.offer({ board: 'course:' + c.id, course: c, playerId: p.id, runId: Number(r.lastInsertRowid), timeSec: Number.isFinite(timeSec) ? +timeSec.toFixed(2) : null,
      score: 0, flight: cleanFlight(body.flight, craft), status: v.status, proofOk: v.proofOk, raw: body.pbGhost, proofGates: proof?.gates, proofFrames: proof?.frames }) : null;
    const runs = courseTop('course:' + c.id, 20);
    const rank = v.status === 'ok' ? runs.findIndex((x) => x.pilotId === p.id) + 1 : 0;
    const out = { status: v.status, runId: Number(r.lastInsertRowid), rank, runs, pilotId: p.id, ...(fantome !== null ? { fantome: fantome || 'garde' } : {}) };
    if (v.status === 'rejected') return void res.status(422).json({ ...out, error: 'Temps refusé par le contrôle', reasons: v.reasons });
    res.status(v.status === 'suspect' ? 202 : 200).json(v.status === 'suspect' ? { ...out, reasons: v.reasons } : out);
  });

  /* ---------------------------------------------------------------- community circuits (server/circuits.ts) */
  circuits.mount(api);

  /* ---------------------------------------------------------------- « Livraison Tarpin Chaud »: the arcade boards (server/arcade.ts) */
  arcade.mount(api);

  /* ---------------------------------------------------------------- the rival's ghost (server/fantomes.ts): course id, 'c:<id>' or 'daily' (today's race) */
  ghosts.mount(api, (id) => {
    if (id === 'daily') { const ch = dailyChallengeFor(db, parisDayKey(new Date(now()))); return ch.mode === 'race' ? 'daily:' + parisDayKey(new Date(now())) : null; }
    const f = courseFor(id);
    return f && !f.gone ? 'course:' + f.c.id : null;
  }, flightFilter);

  /* ---------------------------------------------------------------- one pilot on several devices (server/identity.ts) */
  mountIdentity(api, ctx, ids, circuits);

  /* ---------------------------------------------------------------- one's own data (RGPD: access and erasure, by the device that made it) */
  api.post('/me/export', (req, res) => {
    if (limited(res, limits.privacy, 'priv:' + ipOf(req))) return;
    const r = pilotFor(req, res, { create: false, bind: false }), { p, ok } = r;
    if (!ok) return;
    if (!p) return void res.status(404).json({ error: 'Aucune donnée pour ce pilote' });
    if (r.keyless) return void res.status(403).json({ error: 'Pilote sans clé d’appareil : ' + CONTACT, code: 'sans-cle' });
    const { score: _s, ...player } = p;
    res.json({
      player,
      identites: db.prepare('SELECT id, kind, created_at, last_seen FROM pilot_identities WHERE pilot_id = ? ORDER BY id').all(p.id),
      runs: db.prepare(`SELECT pilot_name, board, course_id, mode, craft, flight, score, time_sec, time_left, gates_passed, won, best_combo, max_kmh, status, reasons, proof, created_at
        FROM runs WHERE player_id = ? ORDER BY id`).all(p.id),
      ghosts: db.prepare('SELECT g.board, g.pilot_name, g.frames, g.created_at FROM ghosts g JOIN runs r ON r.id = g.run_id WHERE r.player_id = ?').all(p.id),
      fantomes: (db.prepare('SELECT board, time_sec, score, flight, rows, data, created_at FROM run_ghosts WHERE player_id = ? ORDER BY board').all(p.id) as { data: Buffer }[])
        .map(({ data, ...g }) => ({ ...g, ghost: { v: 2, d: unpackGhost(data) } })),
      quartiers: db.prepare('SELECT quartier, km, eur, sard FROM quartier_tallies WHERE player_id = ?').all(p.id),
      ...circuits.exportFor(p.id),
      kept: `Ces données sont effacées après ${cfg.retentionDays} jours sans vol ; les sauvegardes du serveur les gardent jusqu’à ${cfg.backupKeep} jours de plus.`,
    });
  });

  api.post('/me/delete', (req, res) => {
    if (limited(res, limits.privacy, 'priv:' + ipOf(req))) return;
    const pf = pilotFor(req, res, { create: false, bind: false }), { p, ok } = pf;
    if (!ok) return;
    if (!p) return void res.json({ deleted: false });
    if (pf.keyless) return void res.status(403).json({ error: 'Pilote sans clé d’appareil : ' + CONTACT, code: 'sans-cle' });
    deletePilot(p.id, true);
    bump(db, 'pilot-deleted');
    res.json({ deleted: true });
  });

  function deletePilot(id: string, tomb: boolean) {
    const n = db.transaction(() => {
      const before = circuits.beforePilotGone(id);
      const changes = db.prepare('DELETE FROM players WHERE id = ?').run(id).changes;
      if (tomb) db.prepare('INSERT OR REPLACE INTO tombstones (id_hash, created_at) VALUES (?, ?)').run(hashKey('id:' + id), iso());
      circuits.afterPilotGone(before);
      return changes;
    })();
    dirty();
    return n;
  }

  /* ---------------------------------------------------------------- the owner's desk: Authorization: Bearer <ADMIN_TOKEN> (nginx keeps /api/admin/ to the box itself) */
  const admin = express.Router();
  admin.use((req, res, next) => {
    const got = Buffer.from(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    const want = Buffer.from(cfg.adminToken);
    if (!cfg.adminToken || cfg.adminToken.length < 24 || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return void res.status(401).json({ error: 'non autorisé' });
    next();
  });
  admin.get('/runs', (req, res) => {
    const status = ['ok', 'suspect', 'rejected'].includes(String(req.query.status)) ? String(req.query.status) : 'suspect';
    const rows = db.prepare('SELECT * FROM runs WHERE status = ? ORDER BY id DESC LIMIT ?').all(status, int(req.query.limit, 1, 500, 100)) as RunRow[];
    res.json({ runs: rows.map((r) => ({ ...r, reasons: r.reasons ? JSON.parse(r.reasons) : [] })) });
  });
  admin.post('/runs/:id', (req, res) => {
    const s = String((req.body as Record<string, unknown>).status);
    if (!['ok', 'suspect', 'rejected'].includes(s)) return void res.status(400).json({ error: 'status: ok | suspect | rejected' });
    const id = Number(req.params.id);
    const ch = db.prepare('UPDATE runs SET status = ? WHERE id = ?').run(s, id).changes;
    const row = db.prepare('SELECT board FROM runs WHERE id = ?').get(id) as { board: string } | undefined;
    if (row) circuits.refreshBoard(row.board);
    res.json({ changed: ch });
  });
  admin.post('/players/:id/ban', (req, res) => {
    const ban = (req.body as Record<string, unknown>).banned !== false;
    const id = cleanId(req.params.id);
    const n = db.prepare('UPDATE players SET banned = ? WHERE id = ?').run(ban ? 1 : 0, id).changes;
    circuits.refreshHeldBy(id);
    dirty();
    res.json({ changed: n });
  });
  admin.post('/players/:id/rename', (req, res) => {
    const id = cleanId(req.params.id);
    const n = acceptName((req.body as Record<string, unknown>).pilotName, id);
    res.json({ changed: renameTx(id, n.name), name: n.name });
  });
  admin.post('/players/:id/delete', (req, res) => {
    res.json({ changed: deletePilot(cleanId(req.params.id), false) });
  });
  admin.get('/stats', (req, res) => {
    const days = int(req.query.days, 1, 1100, 30);
    const since = dayKey(new Date(now() - days * 86400_000));
    const rows = db.prepare('SELECT day, key, n FROM counters WHERE day >= ? ORDER BY day, key').all(since) as { day: string; key: string; n: number }[];
    const byDay: Record<string, Record<string, number>> = {};
    for (const r of rows) (byDay[r.day] ||= {})[r.key] = Math.round(r.n * 100) / 100;
    const tot = db.prepare(`SELECT (SELECT count(*) FROM players) AS pilots, (SELECT count(*) FROM runs WHERE status = 'ok') AS runs, (SELECT count(*) FROM runs WHERE status = 'suspect') AS suspect,
      (SELECT count(*) FROM circuits WHERE statut = 'en-attente') AS circuitsPending, (SELECT count(*) FROM circuits WHERE statut = 'masque') AS circuitsReported`).get();
    res.json({ totals: tot, days: byDay });
  });
  circuits.mountAdmin(admin);
  api.use('/admin', admin);

  api.use((_req, res) => void res.status(404).json({ error: 'introuvable' }));
  api.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return void res.status(err.status || 400).json({ error: 'Requête illisible' });
    console.error('[api]', err);
    res.status(500).json({ error: 'Erreur du serveur' });
  });
  app.use('/api', api);

  /* ---------------------------------------------------------------- the game's data and the site */
  if (cfg.serveAssets) {
    const hidden = /(^|\/)(\.|viral-store\.json|.*\.sqlite)/;
    const assetHeaders = (res: Response, file: string) => {
      const name = path.basename(file);
      if (name.endsWith('.mjs')) res.setHeader('Content-Type', 'text/javascript; charset=utf-8');               // a module: browsers refuse it as octet-stream
      if (name.endsWith('.parts.json')) res.setHeader('Cache-Control', 'no-cache');                         // names the version of the parts: always asked again
      else if (/\.pack\.\d\d$/.test(name)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); // asked as …?v=<version>: a new map is a new address
      else if (file.includes(`${path.sep}vendor${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=604800');  // a month: their addresses carry no version
      else res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');               // asked by a plain address: kept an hour, then checked (ETag)
    };
    for (const dir of ['levels', 'vendor', 'data', 'landing']) {
      app.use('/' + dir, (req, res, next) => (hidden.test(req.path) ? void res.status(404).end() : next()),
        express.static(path.join(cfg.assetsDir, dir), { dotfiles: 'deny', fallthrough: false, setHeaders: assetHeaders }));
    }
  }
  if (cfg.serveApp && fs.existsSync(path.join(cfg.distDir, 'play.html'))) {
    // Cache raw HTML templates by mtime so shared-link OG injection stays sub-millisecond without reading disk on every hit.
    const tplCache = new Map<string, { mtime: number; html: string }>();
    const readTpl = (file: string): string | null => {
      try {
        const st = fs.statSync(file);
        const cur = tplCache.get(file);
        if (cur && cur.mtime === st.mtimeMs) return cur.html;
        const html = fs.readFileSync(file, 'utf8');
        tplCache.set(file, { mtime: st.mtimeMs, html });
        return html;
      } catch { return null; }
    };
    const serveWithOg = (file: string) => (req: Request, res: Response, next: NextFunction) => {
      const raw = readTpl(file);
      if (!raw) return void next();
      const proto = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
      const host = req.get('host') || 'localhost';
      const meta = resolveOgMeta(req.query as Record<string, unknown>, db, `${proto}://${host}`, req.originalUrl);
      res.setHeader('Cache-Control', 'no-cache');
      res.type('text/html; charset=utf-8').send(injectOgHtml(raw, meta));
    };
    app.get('/play.html', (req, res, next) => {
      if (!hasShareQuery(req.query as Record<string, unknown>)) return void next();
      return serveWithOg(path.join(cfg.distDir, 'play.html'))(req, res, next);
    });
    app.get('/', (req, res, next) => {
      if (!hasShareQuery(req.query as Record<string, unknown>)) return void next();
      return serveWithOg(path.join(cfg.distDir, 'index.html'))(req, res, next);
    });
    app.use(express.static(cfg.distDir, {
      index: 'index.html',
      setHeaders: (res, file) => {
        if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');   // Vite names them by content
        else res.setHeader('Cache-Control', 'no-cache');                                                                              // pages and tarpin-engine.*: checked each visit
      },
    }));
  }
  return app;
}
