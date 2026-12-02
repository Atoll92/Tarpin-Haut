/* The API on an empty database: run with `npm run test:server` (node --test, TypeScript run natively by Node 22.18+). */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import { applyRetention, importLegacyJson, openDb, type DB } from '../db.ts';
import { loadGameData, type Course } from '../gamedata.ts';
import { makeLimits } from '../ratelimit.ts';
import { acceptName } from '../names.ts';

const game = loadGameData();
const CORNICHE = game.courses['corniche-velodrome-cma'];
const GT = game.courses['grand-tour-marseille'];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tarpin-test-'));
const ADMIN = 'a'.repeat(32);

interface Srv { url: string; db: DB; clock: { t: number }; close: () => Promise<void> }

async function start(over: Partial<ReturnType<typeof loadConfig>> = {}): Promise<Srv> {
  const db = openDb(':memory:');
  const clock = { t: Date.parse('2026-12-02T10:00:00Z') };
  const cfg = loadConfig({ isProd: true, serveApp: false, serveAssets: false, adminToken: ADMIN, corsOrigins: ['https://atoll92.github.io'], ...over });
  const app = createApp({ cfg, db, game, limits: makeLimits(() => clock.t), now: () => clock.t });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, db, clock, close: () => new Promise((r) => server.close(() => { db.close(); r(); })) };
}

async function call(s: Srv, method: string, p: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(s.url + p, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, headers: res.headers };
}

/** a flight along a course at a steady speed (u/s): the gates' passes and the half-second samples, as the game records them */
function fly(course: Course, speed: number, opts: { jumpAt?: number; offset?: number } = {}) {
  const pts = [course.spawn, ...course.gates.map((g) => g.pos)];
  const gates: number[][] = [], frames: number[][] = [], ghost: number[][] = [];
  let t = 0, nextSample = 0.5;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), dur = d / speed;
    while (nextSample <= t + dur) {
      const u = (nextSample - t) / dur, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
      frames.push([+nextSample.toFixed(3), ...p]); ghost.push([+nextSample.toFixed(3), ...p, 0, 0, 0, 1]);
      nextSample += 0.5;
    }
    t += dur;
    gates.push([+t.toFixed(3), b[0] + (opts.offset || 0), b[1], b[2]]);
    if (opts.jumpAt === i) {                         // after gate i the craft flies 1.5 s the wrong way, crashes, and a second later is put back at that gate
      for (; nextSample <= t + 1.5; nextSample += 0.5) {
        const p = [b[0] + 2 * speed * (nextSample - t), b[1], b[2]];
        frames.push([+nextSample.toFixed(3), ...p]); ghost.push([+nextSample.toFixed(3), ...p, 0, 0, 0, 1]);
      }
      t += 2; nextSample = Math.max(nextSample, t);
    }
  }
  return { timeSec: +t.toFixed(2), gates, frames, ghost };
}

function dailyBody(pilotId: string, f: ReturnType<typeof fly>, over: Record<string, unknown> = {}) {
  return { pilotId, deviceKey: 'k'.repeat(20) + pilotId.replace(/[^a-z0-9]/gi, ''), pilotName: 'Minot du Panier', score: 999999, bestCombo: 3, maxKmh: 120,
    timeSec: f.timeSec, timeLeft: Math.max(0, 370 - f.timeSec), gatesPassed: 24, won: true, ghost: f.ghost,
    proof: { v: 1, course: CORNICHE.id, mode: 'manual', gates: f.gates, frames: f.frames }, ...over };
}

after(() => fs.rmSync(TMP, { recursive: true, force: true }));

describe('game data', () => {
  test('courses and quarters are read from game-src', () => {
    assert.equal(CORNICHE.gates.length, 24);
    assert.equal(GT.gates.length, 24);
    assert.ok(GT.minPath > 2700 && GT.minPath < 2800, String(GT.minPath));
    assert.equal(Object.keys(game.quartiers).length, 22);
  });
});

describe('names', () => {
  for (const ok of ['Minot du Panier', 'Député Marseillais', 'Constant', 'Nazim', 'Hôtel Negresco', 'Isis', 'Torpedo', 'Zoé_13']) {
    test(`accepts « ${ok} »`, () => assert.equal(acceptName(ok, 'p-x').rejected, false));
  }
  for (const bad of ['connard', 'C0NNARD', 's.a.l.o.p.e', 'Grosse pute', 'fils de pute', 'admin', 'Modérateur', 'Heil Hitler', 'ntm', 'sale arabe']) {
    test(`refuses « ${bad} »`, () => { const r = acceptName(bad, 'p-abcd'); assert.equal(r.rejected, true); assert.equal(r.name, 'Pilote-ABCD'); });
  }
  test('strips control and direction characters, caps the length', () => {
    assert.equal(acceptName('Ab‮cd\u0007', 'p').name, 'Abcd');
    assert.equal(acceptName('x'.repeat(40), 'p').name.length, 24);
  });
});

describe('players and quarters', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());

  test('health', async () => {
    const r = await call(s, 'GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
  });

  test('a sync creates the pilot, binds its key and counts for its quarter', async () => {
    const r = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-one', deviceKey: 'key-one-0123456789', pilotName: 'Zoé', km: 0.2, eur: 12, sard: 2, style: 400, bestCombo: 3, maxKmh: 95, quartier: 'la-plaine' });
    assert.equal(r.status, 200);
    assert.equal(r.json.rank, 1);
    assert.equal(r.json.players[0].pilotName, 'Zoé');
    const q = await call(s, 'GET', '/api/quartiers');
    const plaine = q.json.quartiers.find((x: { id: string }) => x.id === 'la-plaine');
    assert.equal(plaine.pilots, 1);
    assert.equal(plaine.eur, 12);
    assert.equal(q.json.quartiers[0].id, 'la-plaine');
  });

  test('another device cannot speak for a pilot', async () => {
    const r = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-one', deviceKey: 'someone-else-012345', pilotName: 'Volé', km: 1 });
    assert.equal(r.status, 403);
    const r2 = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-one', pilotName: 'Volé', km: 1 });
    assert.equal(r2.status, 403);
  });

  test('what one sync adds is bounded by the time since the last one', async () => {
    s.clock.t += 10_000;
    const r = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-one', deviceKey: 'key-one-0123456789', km: 50, eur: 2000, sard: 200, style: 50000, bestCombo: 99, maxKmh: 400 });
    const me = r.json.players.find((p: { pilotId: string }) => p.pilotId === 'p-one');
    assert.ok(me.km <= 0.2 + 0.8 + 1e-6, `km ${me.km}`);          // 10 s at 80 m/s
    assert.ok(me.eur <= 12 + 90 + 1e-6, `eur ${me.eur}`);
    assert.equal(me.bestCombo, 9);
    assert.equal(me.maxKmh, 288);
  });

  test('a refused name is replaced, not an error', async () => {
    const r = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-rude', deviceKey: 'key-rude-0123456789', pilotName: 'Connard13', km: 0.1 });
    assert.equal(r.status, 200);
    const me = r.json.players.find((p: { pilotId: string }) => p.pilotId === 'p-rude');
    assert.equal(me.pilotName, 'Pilote-RUDE');
  });

  test('syncs too close together are refused (429)', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 9; i++) codes.push((await call(s, 'POST', '/api/players/sync', { pilotId: 'p-spam', deviceKey: 'key-spam-0123456789', km: 0.01 })).status);
    assert.deepEqual(codes.slice(0, 6), [200, 200, 200, 200, 200, 200]);
    assert.equal(codes[8], 429);
  });

  test('export and delete one’s own data', async () => {
    const e = await call(s, 'POST', '/api/me/export', { pilotId: 'p-one', deviceKey: 'key-one-0123456789' });
    assert.equal(e.status, 200);
    assert.equal(e.json.player.id, 'p-one');
    assert.equal(e.json.player.key_hash, undefined);
    assert.equal((await call(s, 'POST', '/api/me/delete', { pilotId: 'p-one', deviceKey: 'wrong-key-0123456789' })).status, 403);
    const d = await call(s, 'POST', '/api/me/delete', { pilotId: 'p-one', deviceKey: 'key-one-0123456789' });
    assert.equal(d.json.deleted, true);
    const q = await call(s, 'GET', '/api/quartiers');
    assert.equal(q.json.quartiers.find((x: { id: string }) => x.id === 'la-plaine').pilots, 0);
  });
});

describe('daily challenge: submissions and cheating', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());

  test('the day is the Corniche', async () => {
    const r = await call(s, 'GET', '/api/daily');
    assert.equal(r.json.challenge.courseId, CORNICHE.id);
    assert.equal(r.json.challenge.date, '2026-12-02');
  });

  test('an honest race is taken, scored by the server, and its ghost kept', async () => {
    const f = fly(CORNICHE, 8);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-honest', f));
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.status, 'ok');
    assert.equal(r.json.isNewRecord, true);
    assert.ok(r.json.score < 999999 && r.json.score > 5000, String(r.json.score));
    const d = await call(s, 'GET', '/api/daily');
    assert.equal(d.json.leaderboard[0].pilotName, 'Minot du Panier');
    assert.equal(d.json.ghost.length, f.ghost.length);
    assert.equal(d.json.ghostPilot, 'Minot du Panier');
  });

  test('a crash put back at the last gate is not taken for a teleport', async () => {
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-crash', fly(CORNICHE, 7, { jumpAt: 9 })));
    assert.equal(r.json.status, 'ok', JSON.stringify(r.json.reasons));
  });

  test('a jump anywhere but back to a gate is refused', async () => {
    const f = fly(CORNICHE, 8);
    f.frames[200] = [f.frames[200][0], f.frames[200][1] + 60, f.frames[200][2], f.frames[200][3]];
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-jumper', f));
    assert.equal(r.status, 422);
    assert.ok(r.json.reasons.some((x: string) => x.startsWith('frame-speed')), JSON.stringify(r.json.reasons));
  });

  test('a time shorter than its own sample is refused', async () => {
    const f = fly(CORNICHE, 8);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-liar', f, { timeSec: 120, timeLeft: 250 }));
    assert.equal(r.status, 422);
    assert.ok(r.json.reasons.some((x: string) => x.startsWith('finish-time') || x.startsWith('gate-time') || x.startsWith('frames-after')), JSON.stringify(r.json.reasons));
  });

  test('a time under the physical floor is refused even with a forged sample', async () => {
    const f = fly(CORNICHE, 60);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-forger', f));
    assert.equal(r.status, 422);
    assert.ok(r.json.reasons.some((x: string) => x.startsWith('floor-hard')), JSON.stringify(r.json.reasons));
  });

  test('gates not where the course has them are refused', async () => {
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-elsewhere', fly(CORNICHE, 8, { offset: 6 })));
    assert.equal(r.status, 422);
    assert.ok(r.json.reasons.some((x: string) => x.startsWith('gate-far')));
  });

  test('a win with too few gates is refused', async () => {
    const f = fly(CORNICHE, 8);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-short', f, { gatesPassed: 12 }));
    assert.equal(r.status, 422);
  });

  test('Pilote Pro speed is held for review, not shown', async () => {
    const f = fly(CORNICHE, 26);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-pro', f));
    assert.equal(r.status, 202, JSON.stringify(r.json));
    assert.equal(r.json.status, 'suspect');
    const d = await call(s, 'GET', '/api/daily');
    assert.ok(!d.json.leaderboard.some((x: { pilotId: string }) => x.pilotId === 'p-pro'));
  });

  test('a win without a sample is held for review', async () => {
    const f = fly(CORNICHE, 8);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-old', f, { proof: undefined }));
    assert.equal(r.status, 202);
    assert.deepEqual(r.json.reasons, ['proof-missing']);
  });

  test('a lost race needs no sample, and its score is the server’s', async () => {
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-lost', fly(CORNICHE, 5), { won: false, gatesPassed: 10, timeSec: 370, timeLeft: 0, proof: undefined, ghost: [] }));
    assert.equal(r.json.status, 'ok');
    assert.equal(r.json.score, 10 * 120 + 120 * 2);
  });

  test('the admin approves a held run, which then shows', async () => {
    assert.equal((await call(s, 'GET', '/api/admin/runs')).status, 401);
    const list = await call(s, 'GET', '/api/admin/runs?status=suspect', undefined, { Authorization: 'Bearer ' + ADMIN });
    const pro = list.json.runs.find((x: { player_id: string }) => x.player_id === 'p-pro');
    assert.ok(pro.reasons.length > 0);
    await call(s, 'POST', '/api/admin/runs/' + pro.id, { status: 'ok' }, { Authorization: 'Bearer ' + ADMIN });
    const d = await call(s, 'GET', '/api/daily');
    assert.equal(d.json.leaderboard[0].pilotId, 'p-pro');
    const st = await call(s, 'GET', '/api/admin/stats', undefined, { Authorization: 'Bearer ' + ADMIN });
    assert.ok(st.json.days['2026-12-02']['run-rejected'] >= 3);
  });

  test('a garbled body is a 400, not a crash', async () => {
    const res = await fetch(s.url + '/api/daily/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' });
    assert.equal(res.status, 400);
  });
});

describe('official course records', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());

  test('a Grand Tour record with its sample is ranked', async () => {
    const f = fly(GT, 9);
    const r = await call(s, 'POST', '/api/runs', { pilotId: 'p-gt', deviceKey: 'key-gt-0123456789', courseId: GT.id, craft: 'quad', timeSec: f.timeSec, maxKmh: 150,
      proof: { v: 1, course: GT.id, gates: f.gates, frames: f.frames } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.rank, 1);
    const l = await call(s, 'GET', '/api/runs?course=' + GT.id);
    assert.equal(l.json.runs[0].timeSec, f.timeSec);
  });

  test('a sample of another course is refused', async () => {
    const f = fly(CORNICHE, 9);
    const r = await call(s, 'POST', '/api/runs', { pilotId: 'p-gt2', deviceKey: 'key-gt2-0123456789', courseId: GT.id, timeSec: f.timeSec, proof: { v: 1, course: CORNICHE.id, gates: f.gates, frames: f.frames } });
    assert.equal(r.status, 422);
  });
});

describe('CORS', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());
  test('the GitHub Pages site may call, others may not', async () => {
    const ok = await fetch(s.url + '/api/daily/submit', { method: 'OPTIONS', headers: { Origin: 'https://atoll92.github.io', 'Access-Control-Request-Method': 'POST' } });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get('access-control-allow-origin'), 'https://atoll92.github.io');
    const no = await fetch(s.url + '/api/players', { headers: { Origin: 'https://evil.example' } });
    assert.equal(no.headers.get('access-control-allow-origin'), null);
  });
});

describe('the first server’s JSON store', () => {
  test('is imported once', () => {
    const file = path.join(TMP, 'viral-store.json');
    fs.writeFileSync(file, JSON.stringify({
      players: { 'p-old1': { pilotName: 'Ancien', km: 3.2, eur: 40, sard: 5, style: 1200, bestCombo: 4, maxKmh: 140, updatedAt: '2026-12-01T10:00:00.000Z' }, '': { pilotName: 'x' } },
      daily: { '2026-12-01': { runs: [{ pilotId: 'p-old1', pilotName: 'Ancien', score: 7000, bestCombo: 4, maxKmh: 140, timeSec: 300, timeLeft: 70, gatesPassed: 24, won: true, createdAt: '2026-12-01T11:00:00.000Z' }],
        ghost: Array.from({ length: 12 }, (_, i) => [i * 0.5, 1, 2, 3, 0, 0, 0, 1]), ghostPilot: 'Ancien' } },
    }));
    const db = openDb(':memory:');
    assert.deepEqual(importLegacyJson(db, file), { players: 1, runs: 1, ghosts: 1 });
    assert.equal(importLegacyJson(db, file), null);
    const p = db.prepare('SELECT * FROM players WHERE id = ?').get('p-old1') as { name: string; km: number; key_hash: string | null };
    assert.equal(p.name, 'Ancien');
    assert.equal(p.km, 3.2);
    assert.equal(p.key_hash, null);
    assert.equal((db.prepare("SELECT count(*) AS n FROM ghosts WHERE board = 'daily:2026-12-01'").get() as { n: number }).n, 1);
    db.close();
  });

  test('retention removes pilots not seen for the set time, with their runs', () => {
    const db = openDb(':memory:');
    db.prepare("INSERT INTO players (id, name, created_at, updated_at) VALUES ('p-gone', 'Parti', '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z')").run();
    db.prepare("INSERT INTO runs (player_id, pilot_name, board, mode, score, status, created_at) VALUES ('p-gone', 'Parti', 'course:x', 'race', 0, 'ok', '2020-01-01T00:00:00Z')").run();
    const r = applyRetention(db, { retentionDays: 730, dailyKeepDays: 400, rejectedKeepDays: 30 }, Date.parse('2026-12-02T00:00:00Z'));
    assert.equal(r.players, 1);
    assert.equal((db.prepare('SELECT count(*) AS n FROM runs').get() as { n: number }).n, 0);
    db.close();
  });
});

describe('the game’s data served with cache headers', () => {
  let s: Srv;
  before(async () => {
    const lv = path.join(TMP, 'assets', 'levels', 'global');
    fs.mkdirSync(lv, { recursive: true });
    fs.mkdirSync(path.join(TMP, 'assets', 'data'), { recursive: true });
    fs.writeFileSync(path.join(lv, 'city.pack.00'), 'part');
    fs.writeFileSync(path.join(lv, 'city.pack.parts.json'), '{}');
    fs.writeFileSync(path.join(lv, 'tram.json'), '{}');
    fs.writeFileSync(path.join(TMP, 'assets', 'data', 'viral-store.json'), '{"secret":1}');
    s = await start({ serveAssets: true, assetsDir: path.join(TMP, 'assets') });
  });
  after(() => s.close());
  test('parts are immutable, their manifest always checked, the rest an hour', async () => {
    assert.match((await fetch(s.url + '/levels/global/city.pack.00?v=abc')).headers.get('cache-control')!, /immutable/);
    assert.equal((await fetch(s.url + '/levels/global/city.pack.parts.json')).headers.get('cache-control'), 'no-cache');
    assert.match((await fetch(s.url + '/levels/global/tram.json')).headers.get('cache-control')!, /max-age=3600/);
  });
  test('the old score store is never served', async () => {
    assert.equal((await fetch(s.url + '/data/viral-store.json')).status, 404);
  });
});
