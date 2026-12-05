/* The API on an empty database: run with `npm run test:server` (node --test, TypeScript run natively by Node 22.18+). */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import { applyRetention, importLegacyJson, migrate, openDb, type DB } from '../db.ts';
import { communityCourse, loadGameData, type Course } from '../gamedata.ts';
import { ipKey, ipPrefix, makeLimits } from '../ratelimit.ts';
import { acceptName, acceptText } from '../names.ts';
import { GHOST, mergeGhosts } from '../fantomes.ts';
import { checkArcade } from '../arcade.ts';
import { dailyChallengeFor as themeOfDay } from '../../src/daily.ts';

const game = loadGameData();
const CORNICHE = game.courses.get('corniche-velodrome-cma')!;
const GT = game.courses.get('grand-tour-marseille')!;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tarpin-test-'));
const ADMIN = 'a'.repeat(32);

interface Srv { url: string; db: DB; clock: { t: number }; close: () => Promise<void> }

async function start(over: Partial<ReturnType<typeof loadConfig>> = {}): Promise<Srv> {
  const db = openDb(':memory:');
  const clock = { t: Date.parse('2026-12-05T10:00:00Z') };      // challenge n° 5, a Saturday: the Corniche (sprints on weekdays, src/daily.ts)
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
    timeSec: f.timeSec, timeLeft: Math.max(0, CORNICHE.aiBestSec - f.timeSec), gatesPassed: CORNICHE.gates.length, won: true, ghost: f.ghost,
    proof: { v: 1, course: CORNICHE.id, mode: 'manual', gates: f.gates, frames: f.frames }, ...over };
}

after(() => fs.rmSync(TMP, { recursive: true, force: true }));

describe('migrations', () => {
  test('migration 3 adds the flight mode to runs, older runs keep NULL', () => {
    const db = openDb(':memory:', 2);
    db.prepare("INSERT INTO runs (pilot_name, board, mode, score, status, created_at) VALUES ('Vieux', 'course:x', 'race', 0, 'ok', '2026-12-01')").run();
    migrate(db, 3);
    assert.equal(db.pragma('user_version', { simple: true }), 3);
    assert.equal((db.prepare('SELECT flight FROM runs').get() as { flight: string | null }).flight, null);
    db.close();
  });
});

describe('game data', () => {
  test('courses and quarters are read from game-src', () => {
    assert.equal(CORNICHE.gates.length, 26);
    assert.equal(GT.gates.length, 24);
    assert.ok(GT.minPath > 2700 && GT.minPath < 2800, String(GT.minPath));
    assert.equal(game.quartiers.size, 22);
    assert.ok(game.levels.get('global')!.rects.length >= 12);
  });
  test('the four sprints are official courses, and the daily challenge runs them on weekdays', () => {
    for (const id of ['sprint-bonne-mere', 'sprint-panier-major', 'sprint-auffes-pharo', 'sprint-goudes-callelongue']) {
      const c = game.courses.get(id);
      assert.ok(c && c.gates.length >= 7, id);
      assert.ok(c!.minPath * 4 > 1000 && c!.minPath * 4 < 2500, `${id}: ${c!.minPath * 4} m`);
    }
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((d) => themeOfDay(d));
    assert.deepEqual(days.map((d) => d.courseId), ['sprint-auffes-pharo', 'sprint-goudes-callelongue', 'sprint-bonne-mere', 'sprint-panier-major', 'sprint-auffes-pharo', 'corniche-velodrome-cma', 'grand-tour-marseille']);
    assert.deepEqual(days.map((d) => d.number), [7, 8, 9, 10, 11, 12, 13]);
    for (const d of days) assert.ok(game.courses.has(d.courseId), d.courseId);
  });
});

describe('names', () => {
  const OK = ['Minot du Panier', 'Député Marseillais', 'Constant', 'Nazim', 'Hôtel Negresco', 'Isis', 'Torpedo', 'Zoé_13',
    // refused before the review of 2 December 2026
    'Jean-Claude', 'Claude', 'Claudette', 'Modou', 'Modou Diop', 'Badminton13', 'Supporter OM', 'Staffan', 'Massilia Sound System', 'Systeme D',
    'Drone 55', 'Team 55', 'Moby Dick', 'Raton laveur', 'En retard', 'Robert DC', 'Marisa Lopez', 'Clément Amère', 'Albert D. Costa',
    'OM 1899', 'Jul 13', 'Nguyễn Văn', 'José García', 'Núñez', 'Mamadou', 'Yassine', 'Sofiane 13', 'Gaëlle', 'Œdipe', 'Pilote-ABCD'];
  for (const ok of OK) test(`accepts « ${ok} »`, () => assert.equal(acceptName(ok, 'p-x').rejected, false, acceptName(ok, 'p-x').reason));
  const BAD = ['connard', 'C0NNARD', 's.a.l.o.p.e', 'Grosse pute', 'fils de pute', 'admin', 'Modérateur', 'Heil Hitler', 'ntm', 'sale arabe',
    // digit suffixes, run-together words, lookalike letters, tripled letters, spelled-out words
    'Negre13', 'Pute13', 'Pd13', 'Nazi88', 'SS88', 'SaleNegre', 'salenegre', 'PuteDeMarseille', 'Connard13', 'Admin13',
    'n\u0456gger', 'h\u0456tler', 'f\u0443ck', '\u{1d427}\u{1d422}\u{1d420}\u{1d420}\u{1d41e}\u{1d42b}', 'Niggger', 'Connnard', 'N.E.G.R.E', 'P.D', 'B I C O T',
    'Mort aux arabes', 'Kill all jews', 'nique ta mere', 'TarpinHaut', 'Support', 'a' + '\u0489'.repeat(22)];
  for (const bad of BAD) {
    test(`refuses « ${bad} »`, () => { const r = acceptName(bad, 'p-abcd'); assert.equal(r.rejected, true); assert.equal(r.name, 'Pilote-ABCD'); });
  }
  test('strips control and direction characters, caps the length', () => {
    assert.equal(acceptName('Ab‮cd\u0007', 'p').name, 'Abcd');
    assert.equal(acceptName('x'.repeat(40), 'p').name.length, 24);
  });
  test('circuit names: 40 characters, the same filter, refused rather than replaced', () => {
    assert.equal(acceptText('Tour du Vieux-Port par les toits', 40).text, 'Tour du Vieux-Port par les toits');
    assert.equal(acceptText('Circuit Connard13', 40).reason, 'mot interdit');
  });
  test('addresses: IPv6 by its /64, reports by /24 and /64', () => {
    assert.equal(ipKey('2a01:4f8:1:2:aaaa:bbbb:cccc:dddd'), ipKey('2a01:4f8:1:2::9'));
    assert.equal(ipKey('::ffff:1.2.3.4'), '1.2.3.4');
    assert.equal(ipPrefix('1.2.3.4'), ipPrefix('1.2.3.200'));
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
    assert.equal(r.json.challenge.date, '2026-12-05');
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

  test('the daily board shows each run’s mode and filters by it', async () => {
    const f = fly(CORNICHE, 9.2);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-manuel', f, { flight: 'manual' }));
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const all = await call(s, 'GET', '/api/daily');
    assert.equal(all.json.leaderboard.find((x: { pilotId: string }) => x.pilotId === 'p-manuel').flight, 'manual');
    const only = await call(s, 'GET', '/api/daily?flight=manual');
    assert.deepEqual(only.json.leaderboard.map((x: { pilotId: string }) => x.pilotId), ['p-manuel']);
    const none = await call(s, 'GET', '/api/daily?flight=acro');
    assert.equal(none.json.leaderboard.length, 0);
    assert.ok(none.json.ghost, 'the ghost stays the day’s #1 whatever the filter');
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
    assert.ok(Object.values(st.json.days as Record<string, Record<string, number>>).some((d) => d['run-rejected'] >= 3));      // the stats count by the machine's UTC day, not the test clock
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

  test('a run carries the way it was flown: badge on the board, filter by mode, unknown modes dropped', async () => {
    const f = fly(GT, 8.5);
    const r = await call(s, 'POST', '/api/runs', { pilotId: 'p-acro', deviceKey: 'key-acro-0123456789', courseId: GT.id, craft: 'quad', flight: 'acro', timeSec: f.timeSec, maxKmh: 150,
      proof: { v: 1, course: GT.id, gates: f.gates, frames: f.frames } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const g = fly(GT, 8);
    const r2 = await call(s, 'POST', '/api/runs', { pilotId: 'p-odd', deviceKey: 'key-odd-0123456789', courseId: GT.id, craft: 'quad', flight: 'turbo-cheat', timeSec: g.timeSec, maxKmh: 150,
      proof: { v: 1, course: GT.id, gates: g.gates, frames: g.frames } });
    assert.equal(r2.status, 200, JSON.stringify(r2.json));
    const all = await call(s, 'GET', '/api/runs?course=' + GT.id);
    const acro = all.json.runs.find((x: { pilotId: string }) => x.pilotId === 'p-acro'), odd = all.json.runs.find((x: { pilotId: string }) => x.pilotId === 'p-odd');
    assert.equal(acro.flight, 'acro');
    assert.equal(odd.flight, undefined);
    const only = await call(s, 'GET', '/api/runs?course=' + GT.id + '&flight=acro');
    assert.deepEqual(only.json.runs.map((x: { pilotId: string }) => x.pilotId), ['p-acro']);
    assert.equal(only.json.flight, 'acro');
    const bad = await call(s, 'GET', '/api/runs?course=' + GT.id + '&flight=nimporte');
    assert.equal(bad.json.runs.length, all.json.runs.length);
    const row = s.db.prepare("SELECT flight FROM runs WHERE player_id = 'p-odd'").get() as { flight: string | null };
    assert.equal(row.flight, null);
  });

  test('a sample of another course is refused', async () => {
    const f = fly(CORNICHE, 9);
    const r = await call(s, 'POST', '/api/runs', { pilotId: 'p-gt2', deviceKey: 'key-gt2-0123456789', courseId: GT.id, timeSec: f.timeSec, proof: { v: 1, course: CORNICHE.id, gates: f.gates, frames: f.frames } });
    assert.equal(r.status, 422);
  });
});

/** a run of « Livraison Tarpin Chaud » as the game would send it: orders the game could give (the nearest restaurant in range, then the
   nearest landmark in range), each leg flown at
   `speed` units a second (plus the zone's hold), `crashAt`: delivery numbers (1-based) with a crash before them; `n` deliveries */
function arcadeRun(n: number, speed: number, o: { trott?: boolean; crashAt?: number[]; hold?: number } = {}) {
  const A = game.arcade, P = A.places, R = A.rules, d = (i: number, j: number) => Math.hypot(P[i][2] - P[j][2], P[i][3] - P[j][3]);
  const inR = (a: number, j: number, r: [number, number], k: string) => j !== a && P[j][5] === k && d(a, j) >= r[0] + 0.5 && d(a, j) <= r[1] - 0.5;
  const near = (a: number, r: [number, number], k: string, av: number[]) => { let best = -1; for (let j = 0; j < P.length; j++) if (inR(a, j, r, k) && !av.includes(j) && (best < 0 || d(a, j) < d(a, best))) best = j; return best; };
  const rows: number[][] = []; let anchor = R.START, t = 0; const recent: number[] = [];
  for (let k = 0; k < n; k++) {
    let from = near(anchor, R.PICK, 'r', recent); if (from < 0) from = near(anchor, R.PICK, 'r', []);
    let to = near(from, R.DROP, 'l', [anchor, ...recent]); if (to < 0) to = near(from, R.DROP, 'l', []);
    const tp = +(t + Math.max(0.5, (d(anchor, from) - R.R) / speed) + (o.hold ?? 0.4)).toFixed(2), td = +(tp + Math.max(0.5, (d(from, to) - 2 * R.R) / speed) + (o.hold ?? 0.4)).toFixed(2);
    rows.push([from, to, tp, td, o.crashAt?.includes(k + 1) ? 1 : 0]); recent.push(from, to); if (recent.length > 8) recent.splice(0, 2); anchor = to; t = td;
  }
  const calc = A.calc(P, R, !!o.trott, rows);
  return { deliveries: rows, elapsed: +(t + 0.1).toFixed(2), scoreCents: calc.score, bestChain: calc.best, calc };
}

describe('« Livraison Tarpin Chaud »: the arcade boards', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());
  const who = (id: string) => ({ pilotId: id, deviceKey: 'key-' + id + '-0123456789' });
  const body = (r: ReturnType<typeof arcadeRun>) => ({ deliveries: r.deliveries, elapsed: r.elapsed, scoreCents: r.scoreCents, bestChain: r.bestChain });

  test('the places, rules and scoring function are read from the engine; every place leads somewhere', () => {
    const A = game.arcade, P = A.places, R = A.rules;
    assert.ok(P.filter((p) => p[5] === 'l').length >= 20 && P.filter((p) => p[5] === 'r').length >= 100 && typeof A.calc === 'function');
    assert.equal(R.T0, 180); assert.equal(P[R.START][5], 'l');
    const d = (i: number, j: number) => Math.hypot(P[i][2] - P[j][2], P[i][3] - P[j][3]);
    for (let i = 0; i < P.length; i++) {
      // after a drop (a landmark) a restaurant to pick up from; after a pick-up (a restaurant) a landmark to deliver to
      if (P[i][5] === 'l') assert.ok(P.some((_, j) => P[j][5] === 'r' && d(i, j) > R.PICK[0] + 0.5 && d(i, j) < R.PICK[1] - 0.5), 'a pick-up near ' + P[i][0]);
      else assert.ok(P.filter((_, j) => P[j][5] === 'l' && d(i, j) > R.DROP[0] + 0.5 && d(i, j) < R.DROP[1] - 0.5).length >= 2, 'drops from ' + P[i][0]);
    }
  });

  test('the multiplier grows along a chain, falls back to ×1 on a crash, and the time bonus shrinks along the run', () => {
    const r = arcadeRun(8, 6, { crashAt: [5] }), L = r.calc.legs;
    assert.deepEqual(L.map((x) => x[3]), [1, 1.25, 1.5, 1.75, 1, 1.25, 1.5, 1.75]);
    assert.equal(r.calc.best, 4);
    assert.ok(r.calc.tips > 0 && r.calc.score === L.reduce((a, x) => a + x[4], 0));
    assert.ok(L[7][5] / (4 + L[7][0] / 8) < L[0][5] / (4 + L[0][0] / 8), 'later bonuses are smaller');
    const v = checkArcade(game.arcade, 'drone', body(r));
    assert.equal(v.status, 'ok', v.reasons.join());
  });

  test('a drone run is computed again, ranked with its way of flying, and kept apart from the scooter board', async () => {
    const r = arcadeRun(10, 6);
    const a = await call(s, 'POST', '/api/arcade', { ...who('p-arc1'), craft: 'drone', flight: 'manual', ...body(r) });
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.equal(a.json.rank, 1);
    assert.equal(a.json.score, r.scoreCents / 100);
    const t = arcadeRun(4, 6, { trott: true });
    const b = await call(s, 'POST', '/api/arcade', { ...who('p-arc2'), craft: 'trott', flight: 'manual', ...body(t) });
    assert.equal(b.status, 200, JSON.stringify(b.json));
    const gd = await call(s, 'GET', '/api/arcade?craft=drone'), gt = await call(s, 'GET', '/api/arcade?craft=trott');
    assert.deepEqual(gd.json.runs.map((x: { pilotId: string }) => x.pilotId), ['p-arc1']);
    assert.equal(gd.json.runs[0].flight, 'manual');
    assert.equal(gd.json.runs[0].deliveries, 10);
    assert.deepEqual(gt.json.runs.map((x: { pilotId: string; flight: string }) => [x.pilotId, x.flight]), [['p-arc2', 'trott']]);
    const acro = await call(s, 'GET', '/api/arcade?craft=drone&flight=acro');
    assert.equal(acro.json.runs.length, 0);
    // only a pilot's best run is on the board
    const c = await call(s, 'POST', '/api/arcade', { ...who('p-arc1'), craft: 'drone', flight: 'assist', ...body(arcadeRun(3, 6)) });
    assert.equal(c.status, 200);
    assert.equal(c.json.isBest, false);
    const again = await call(s, 'GET', '/api/arcade?craft=drone');
    assert.equal(again.json.runs.length, 1);
    assert.equal(again.json.runs[0].score, r.scoreCents / 100);
  });

  test('impossible runs are refused: a score or chain not the computed one, a teleport, the clock run out, an order the game never gives', async () => {
    const r = arcadeRun(5, 6);
    const lie = await call(s, 'POST', '/api/arcade', { ...who('p-arc3'), craft: 'drone', ...body(r), scoreCents: r.scoreCents * 3 });
    assert.equal(lie.status, 422); assert.ok(lie.json.reasons.some((x: string) => x.startsWith('score-mismatch')));
    const chain = await call(s, 'POST', '/api/arcade', { ...who('p-arc3'), craft: 'drone', ...body(r), bestChain: 12 });
    assert.equal(chain.status, 422);
    const tp = await call(s, 'POST', '/api/arcade', { ...who('p-arc3'), craft: 'drone', ...body(arcadeRun(5, 80)) });
    assert.equal(tp.status, 422); assert.ok(tp.json.reasons.some((x: string) => x.startsWith('leg-speed')), JSON.stringify(tp.json.reasons));
    const late = await call(s, 'POST', '/api/arcade', { ...who('p-arc3'), craft: 'drone', ...body(arcadeRun(3, 0.6)) });      // 2.4 m/s: a drop after the clock is out
    assert.equal(late.status, 422); assert.ok(late.json.reasons.some((x: string) => x.startsWith('clock-out')), JSON.stringify(late.json.reasons));
    const far = arcadeRun(2, 6), P = game.arcade.places, a = far.deliveries[0][1];
    far.deliveries[1][0] = P.findIndex((_, j) => P[j][5] === 'r' && Math.hypot(P[j][2] - P[a][2], P[j][3] - P[a][3]) > 300);
    const fc = game.arcade.calc(P, game.arcade.rules, false, far.deliveries);
    const order = await call(s, 'POST', '/api/arcade', { ...who('p-arc3'), craft: 'drone', ...body(far), scoreCents: fc.score, bestChain: fc.best });
    assert.equal(order.status, 422); assert.ok(order.json.reasons.some((x: string) => x.startsWith('pick-range')), JSON.stringify(order.json.reasons));
    const bad = await call(s, 'POST', '/api/arcade', { ...who('p-arc3'), craft: 'drone', ...body(r), deliveries: [[0, 0, 1, 2, 0]] });
    assert.equal(bad.status, 422);
    const swap = r.deliveries.map((e) => e.slice()); [swap[0][0], swap[0][1]] = [swap[0][1], swap[0][0]];      // picked up at a landmark
    assert.deepEqual(checkArcade(game.arcade, 'drone', { ...body(r), deliveries: swap }).reasons, ['delivery-kind']);
    const board = await call(s, 'GET', '/api/arcade?craft=drone');
    assert.ok(!board.json.runs.some((x: { pilotId: string }) => x.pilotId === 'p-arc3'));
  });

  test('speeds by craft: a run flown faster than the game\'s own settings is « suspect », and the drone\'s pace is too fast for the scooter', async () => {
    const q = await call(s, 'POST', '/api/arcade', { ...who('p-arc4'), craft: 'drone', flight: 'acro', ...body(arcadeRun(4, 24)) });      // 96 m/s: only Pilote Pro at its extremes
    assert.equal(q.status, 202, JSON.stringify(q.json)); assert.equal(q.json.status, 'suspect');
    const t = arcadeRun(4, 18, { trott: true });
    const tr = await call(s, 'POST', '/api/arcade', { ...who('p-arc4'), craft: 'trott', ...body(t) });
    assert.equal(tr.status, 422, JSON.stringify(tr.json));
    const none = await call(s, 'POST', '/api/arcade', { ...who('p-arc4'), craft: 'avion', ...body(t) });
    assert.equal(none.status, 400);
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
    const p = db.prepare('SELECT * FROM players WHERE id = ?').get('p-old1') as { name: string; km: number };
    assert.equal(p.name, 'Ancien');
    assert.equal(p.km, 3.2);
    assert.equal((db.prepare('SELECT count(*) AS n FROM pilot_identities').get() as { n: number }).n, 0);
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

/* ------------------------------------------------------------------ the review of 2 December 2026 */
const key = (id: string) => 'key-' + id.replace(/[^a-z0-9]/gi, '') + '-0123456789';
const as = (ip: string) => ({ 'X-Forwarded-For': ip });

describe('review fixes', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());

  test('a rival cannot lock a pilot out of its syncs by spending its bucket', async () => {
    assert.equal((await call(s, 'POST', '/api/players/sync', { pilotId: 'p-vic', deviceKey: key('vic'), km: 0.1 })).status, 200);
    for (let i = 0; i < 12; i++) assert.equal((await call(s, 'POST', '/api/players/sync', { pilotId: 'p-vic', deviceKey: 'not-the-key-0123456789', km: 0.1 })).status, 403);
    assert.equal((await call(s, 'POST', '/api/players/sync', { pilotId: 'p-vic', deviceKey: key('vic'), km: 0.1 })).status, 200);
  });

  test('no pilot is made without a device key, nor by a sync that brings nothing', async () => {
    assert.equal((await call(s, 'POST', '/api/players/sync', { pilotId: 'p-nokey', km: 1 })).status, 400);
    const r = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-empty', deviceKey: key('empty') });
    assert.equal(r.status, 200);
    assert.equal(r.json.rank, 0);
    assert.equal(s.db.prepare('SELECT 1 FROM players WHERE id = ?').get('p-empty'), undefined);
  });

  test('a pilot without a key cannot be claimed through export or deletion', async () => {
    s.db.prepare("INSERT INTO players (id, name, created_at, updated_at) VALUES ('p-legacy', 'Ancien', '2026-01-01', '2026-01-01')").run();
    const e = await call(s, 'POST', '/api/me/export', { pilotId: 'p-legacy', deviceKey: key('thief') });
    assert.equal(e.status, 403);
    assert.equal((await call(s, 'POST', '/api/me/delete', { pilotId: 'p-legacy', deviceKey: key('thief') })).status, 403);
    assert.equal((s.db.prepare("SELECT count(*) AS n FROM pilot_identities WHERE pilot_id = 'p-legacy'").get() as { n: number }).n, 0);
  });

  test('ids sent by a client are never looked up among inherited properties', async () => {
    assert.equal((await call(s, 'GET', '/api/runs?course=constructor')).status, 404);
    assert.equal((await call(s, 'POST', '/api/runs', { pilotId: 'p-proto', deviceKey: key('proto'), courseId: '__proto__', timeSec: 100 })).status, 404);
    await call(s, 'POST', '/api/players/sync', { pilotId: 'p-q', deviceKey: key('q'), km: 0.1, quartier: 'toString' });
    assert.equal((s.db.prepare("SELECT quartier FROM players WHERE id = 'p-q'").get() as { quartier: string | null }).quartier, null);
  });

  test('a race on another course is not taken for the daily challenge (409, nothing kept)', async () => {
    const f = fly(GT, 9);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-gtday', f, { proof: { v: 1, course: GT.id, gates: f.gates, frames: f.frames } }));
    assert.equal(r.status, 409);
    assert.equal(r.json.code, 'pas-le-defi');
    assert.equal(s.db.prepare("SELECT 1 FROM runs WHERE player_id = 'p-gtday'").get(), undefined);
  });

  test('a rename shows on the boards and on the ghost', async () => {
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-ren', fly(CORNICHE, 8), { pilotName: 'Ancien Nom' }));
    assert.equal(r.status, 200, JSON.stringify(r.json));
    await call(s, 'POST', '/api/admin/players/p-ren/rename', { pilotName: 'Nouveau Nom' }, { Authorization: 'Bearer ' + ADMIN });
    const d = await call(s, 'GET', '/api/daily');
    assert.equal(d.json.leaderboard.find((x: { pilotId: string }) => x.pilotId === 'p-ren').pilotName, 'Nouveau Nom');
    assert.equal(d.json.ghostPilot, 'Nouveau Nom');
  });

  test('the export holds everything kept about the pilot, the key excepted', async () => {
    const e = await call(s, 'POST', '/api/me/export', { pilotId: 'p-ren', deviceKey: dailyBody('p-ren', fly(CORNICHE, 8)).deviceKey });
    assert.equal(e.status, 200, JSON.stringify(e.json));
    assert.ok(e.json.runs[0].pilot_name && e.json.runs[0].craft && 'reasons' in e.json.runs[0]);
    assert.equal(e.json.ghosts.length, 1);
    assert.equal(e.json.identites.length, 1);
    assert.ok(!JSON.stringify(e.json).includes('subject_hash'));
  });

  test('an erased pilot does not come back with the next sync of a game left open', async () => {
    await call(s, 'POST', '/api/players/sync', { pilotId: 'p-gone', deviceKey: key('gone'), km: 0.1 });
    assert.equal((await call(s, 'POST', '/api/me/delete', { pilotId: 'p-gone', deviceKey: key('gone') })).json.deleted, true);
    const r = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-gone', deviceKey: key('gone'), km: 0.1 });
    assert.equal(r.status, 403);
    assert.equal(r.json.code, 'efface');
  });

  test('« R » with a strong quad: a sample well away from the gate it was put back at is not a teleport', async () => {
    const { checkFrames } = await import('../anticheat.ts');
    const c = communityCourse(1, 't', [[0, 10, 0, 0], [0, 10, -60, 0], [0, 10, -120, 0]], [0, 5], 0.5);
    const gates = [[6, 0, 10, -60], [13.6, 0, 10, -120]];
    const frames: number[][] = [];
    for (let t = 0.5; t <= 6; t += 0.5) frames.push([t, 0, 10, 5 - 65 * (t / 6)]);
    frames.push([6.5, 8, 10, -64], [7, 16, 10, -68]);           // flies off the wrong way after gate 1
    frames.push([7.5, 0, 10, -69]);                              // « R »: put back at gate 1, already 9 u away half a second later
    for (let t = 8; t <= 13.5; t += 0.5) frames.push([t, 0, 10, -69 - (51 * (t - 7.5)) / 6]);
    const f = checkFrames(c, frames, gates, 13.6);
    assert.deepEqual(f.hard, []);
  });
});

describe('identities and « Jouer sur un autre appareil »', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());

  test('migration: the device keys of schema 1 become identities', () => {
    const db = openDb(':memory:', 1);
    db.prepare("INSERT INTO players (id, name, key_hash, created_at, updated_at) VALUES ('p-a', 'A', 'h1', '2026-01-01', '2026-01-01'), ('p-b', 'B', 'h1', '2026-01-02', '2026-01-02'), ('p-c', 'C', NULL, '2026-01-01', '2026-01-01')").run();
    migrate(db);
    const rows = db.prepare('SELECT pilot_id, kind, subject_hash FROM pilot_identities').all();
    assert.deepEqual(rows, [{ pilot_id: 'p-a', kind: 'device', subject_hash: 'h1' }]);    // one key, one pilot: the first that had it
    assert.ok(!(db.prepare('PRAGMA table_info(players)').all() as { name: string }[]).some((c) => c.name === 'key_hash'));
    db.close();
  });

  let code = '';
  test('a code, its pilot’s name, and the link', async () => {
    await call(s, 'POST', '/api/players/sync', { pilotId: 'p-ta', deviceKey: key('ta'), pilotName: 'Pilote Mac', km: 1 });
    s.clock.t += 30_000;
    await call(s, 'POST', '/api/players/sync', { pilotId: 'p-tb', deviceKey: key('tb'), pilotName: 'Pilote Phone', km: 0.5, eur: 20 });
    await call(s, 'POST', '/api/daily/submit', dailyBody('p-tb', fly(CORNICHE, 8), { deviceKey: key('tb') }));
    const r = await call(s, 'POST', '/api/me/transfert', { pilotId: 'p-ta', deviceKey: key('ta') });
    assert.equal(r.status, 200);
    assert.match(r.json.code, /^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{2}$/);
    assert.equal(r.json.path, 'play.html?transfert=' + r.json.code.replace(/-/g, ''));
    code = r.json.code;
    assert.equal((await call(s, 'POST', '/api/me/transfert', { pilotId: 'p-ta', deviceKey: key('tb') })).status, 403);
    const v = await call(s, 'POST', '/api/me/transfert/voir', { code: code.toLowerCase() });
    assert.equal(v.json.pilotName, 'Pilote Mac');
  });

  test('linking merges the other device’s pilot, once', async () => {
    const r = await call(s, 'POST', '/api/me/lier', { code, pilotId: 'p-tb', deviceKey: key('tb') });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.pilotId, 'p-ta');
    assert.equal(r.json.merged.runs, 1);
    assert.ok(Math.abs(r.json.merged.km - 0.5) < 1e-9);
    assert.equal(s.db.prepare("SELECT 1 FROM players WHERE id = 'p-tb'").get(), undefined);
    const me = s.db.prepare("SELECT km, eur FROM players WHERE id = 'p-ta'").get() as { km: number; eur: number };
    assert.ok(Math.abs(me.km - 1.5) < 1e-9 && me.eur === 20);
    assert.equal((await call(s, 'GET', '/api/daily')).json.leaderboard[0].pilotId, 'p-ta');
    // the second device, still sending its old id, now speaks for the pilot it was linked to
    s.clock.t += 30_000;
    const sy = await call(s, 'POST', '/api/players/sync', { pilotId: 'p-tb', deviceKey: key('tb'), km: 0.1 });
    assert.equal(sy.json.pilotId, 'p-ta');
    assert.equal((await call(s, 'POST', '/api/me/lier', { code, deviceKey: key('tc') })).status, 404);     // used
  });

  test('a code lasts 15 minutes', async () => {
    const r = await call(s, 'POST', '/api/me/transfert', { pilotId: 'p-ta', deviceKey: key('ta') });
    s.clock.t += 16 * 60_000;
    assert.equal((await call(s, 'POST', '/api/me/lier', { code: r.json.code, deviceKey: key('td') }, as('10.0.0.9'))).status, 404);
  });

  test('wrong codes: five, then the address waits, right code or not', async () => {
    const good = (await call(s, 'POST', '/api/me/transfert', { pilotId: 'p-ta', deviceKey: key('ta') })).json.code;
    for (let i = 0; i < 5; i++) assert.equal((await call(s, 'POST', '/api/me/lier', { code: 'ZZZ-ZZZ-Z' + (i + 2), deviceKey: key('te') }, as('10.0.0.66'))).status, 404);
    const r = await call(s, 'POST', '/api/me/lier', { code: good, deviceKey: key('te') }, as('10.0.0.66'));
    assert.equal(r.status, 429);
    assert.equal((await call(s, 'POST', '/api/me/lier', { code: good, deviceKey: key('te') }, as('10.0.1.1'))).status, 200);
  });

  test('a device can be removed, but not the last one', async () => {
    const l = await call(s, 'POST', '/api/me/identites', { pilotId: 'p-ta', deviceKey: key('ta') });
    assert.equal(l.json.identites.length, 3);
    const tb = l.json.identites.find((x: { current: boolean }, i: number) => !x.current && i === 1);
    assert.equal((await call(s, 'DELETE', '/api/me/identites/' + tb.id, { pilotId: 'p-ta', deviceKey: key('ta') })).json.removed, true);
    s.clock.t += 30_000;
    assert.equal((await call(s, 'POST', '/api/players/sync', { pilotId: 'p-ta', deviceKey: key('tb'), km: 0.1 })).status, 403);
    const l2 = await call(s, 'POST', '/api/me/identites', { pilotId: 'p-ta', deviceKey: key('ta') });
    const other = l2.json.identites.find((x: { current: boolean }) => !x.current);
    await call(s, 'DELETE', '/api/me/identites/' + other.id, { pilotId: 'p-ta', deviceKey: key('ta') });
    const mine = l2.json.identites.find((x: { current: boolean }) => x.current);
    const last = await call(s, 'DELETE', '/api/me/identites/' + mine.id, { pilotId: 'p-ta', deviceKey: key('ta') });
    assert.equal(last.status, 409);
  });
});

describe('community circuits', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());
  const GATES = [[-50, 10, 0, 0, 'Départ'], [-50, 12, -40, 0], [0, 15, -60, 1.57], [40, 12, -20, 3.14, 'Arrivée']];
  const pub = (pilot: string, over: Record<string, unknown> = {}, h: Record<string, string> = {}) =>
    call(s, 'POST', '/api/circuits', { pilotId: pilot, deviceKey: key(pilot), niveau: 'global', nom: 'Tour du Vieux-Port', gates: GATES, ...over }, h);
  let id = 0, slug = '';

  test('what may not be published', async () => {
    assert.equal((await pub('p-auth', { niveau: 'lune' })).json.field, 'niveau');
    assert.equal((await pub('p-auth', { gates: [GATES[0]] })).json.field, 'gates');
    assert.equal((await pub('p-auth', { gates: [GATES[0], [5000, 10, 0, 0]] })).json.error, 'Porte 2 hors du niveau');
    assert.match((await pub('p-auth', { gates: [GATES[0], [-50, 10, 1, 0]] })).json.error, /trop proches/);
    assert.equal((await pub('p-auth', { nom: 'Circuit Connard13' })).json.field, 'nom');
    assert.match((await pub('p-auth', { gates: [GATES[0], [-50, 12, -40, 0, 'Sale arabe']] })).json.error, /porte 2/);
    assert.equal((await pub('p-auth', { gates: [GATES[0], [-50, 12, -40, 90]] })).status, 422);       // degrees, not radians
    const far = Array.from({ length: 64 }, (_, i) => [i % 2 ? -290 : 290, 10, i % 2 ? -400 : 400, 0]);
    assert.match((await pub('p-auth', { gates: far })).json.error, /40 km/);
  });

  test('published, playable at once, out of the lists until approved', async () => {
    const r = await pub('p-auth', { bestSec: 42.5 });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.statut, 'en-attente');
    ({ id, slug } = r.json);
    assert.ok(r.json.km > 0.5 && r.json.km < 0.7, String(r.json.km));
    const g = await call(s, 'GET', '/api/circuits/' + slug);
    assert.equal(g.json.id, id);
    assert.equal(g.json.gates[0][4], 'Départ');
    assert.equal(g.json.auteur, 'Pilote-AUTH');
    assert.equal((await call(s, 'GET', '/api/circuits?niveau=global&tri=recent')).json.circuits.length, 0);
  });

  test('a run on it is checked against its own gates, and is its record', async () => {
    const c = communityCourse(id, 'x', GATES as number[][], null, 0.5);
    const f = fly(c, 8);
    const r = await call(s, 'POST', '/api/runs', { pilotId: 'p-run', deviceKey: key('p-run'), courseId: 'c:' + id, timeSec: f.timeSec, maxKmh: 100,
      proof: { v: 1, course: 'c:' + id, gates: f.gates, frames: f.frames } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.rank, 1);
    const off = fly(c, 8, { offset: 6 });
    const bad = await call(s, 'POST', '/api/runs', { pilotId: 'p-run2', deviceKey: key('p-run2'), courseId: 'c:' + id, timeSec: off.timeSec,
      proof: { v: 1, course: 'c:' + id, gates: off.gates, frames: off.frames } });
    assert.equal(bad.status, 422);
    const g = await call(s, 'GET', '/api/circuits/' + id);
    assert.equal(g.json.bestSec, f.timeSec);
    assert.equal(g.json.bestPilot, 'Pilote--RUN');
    assert.equal(g.json.plays, 1);
    assert.equal(g.json.runs.length, 1);
  });

  test('a like only from a pilot who finished it, once', async () => {
    assert.equal((await call(s, 'POST', `/api/circuits/${id}/like`, { pilotId: 'p-auth', deviceKey: key('p-auth') })).status, 403);
    await call(s, 'POST', '/api/players/sync', { pilotId: 'p-fan', deviceKey: key('p-fan'), km: 0.1 });
    assert.equal((await call(s, 'POST', `/api/circuits/${id}/like`, { pilotId: 'p-fan', deviceKey: key('p-fan') })).json.code, 'pas-vole');
    assert.equal((await call(s, 'POST', `/api/circuits/${id}/like`, { pilotId: 'p-run', deviceKey: key('p-run') })).json.likes, 1);
    assert.equal((await call(s, 'POST', `/api/circuits/${id}/like`, { pilotId: 'p-run', deviceKey: key('p-run') })).json.likes, 1);
  });

  test('the admin approves and picks it', async () => {
    const A = { Authorization: 'Bearer ' + ADMIN };
    assert.equal((await call(s, 'GET', '/api/admin/circuits?statut=en-attente', undefined, A)).json.circuits[0].id, id);
    await call(s, 'POST', '/api/admin/circuits/' + id, { action: 'approuver' }, A);
    await call(s, 'POST', '/api/admin/circuits/' + id, { action: 'selection' }, A);
    const l = await call(s, 'GET', '/api/circuits?niveau=global');
    assert.equal(l.json.tri, 'selection');
    assert.equal(l.json.circuits[0].selection, 'Circuit de la semaine');
    assert.equal((await call(s, 'GET', '/api/circuits?niveau=global&tri=records')).json.circuits[0].bestPilot, 'Pilote--RUN');
    assert.equal((await call(s, 'GET', '/api/circuits?niveau=global&tri=populaires')).json.circuits[0].likes, 1);
  });

  test('reports: new pilots and one address do not hide it; three pilots who flew, from three networks, do', async () => {
    for (const p of ['p-r1', 'p-r2', 'p-r3', 'p-r4']) await call(s, 'POST', '/api/players/sync', { pilotId: p, deviceKey: key(p), km: 0.2 });
    for (const p of ['p-r1', 'p-r2', 'p-r3']) await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: p, deviceKey: key(p), raison: 'injurieux' }, as('10.1.' + p.slice(-1) + '.1'));
    assert.equal((await call(s, 'GET', '/api/circuits/' + id)).status, 200);                    // pilots of the day: their reports are kept, not counted
    s.db.prepare("UPDATE players SET created_at = '2026-11-01T00:00:00.000Z' WHERE id IN ('p-r4', 'p-r5', 'p-r6', 'p-r7')").run();
    for (const p of ['p-r5', 'p-r6', 'p-r7']) await call(s, 'POST', '/api/players/sync', { pilotId: p, deviceKey: key(p), km: 0.2 });
    s.db.prepare("UPDATE players SET created_at = '2026-11-01T00:00:00.000Z' WHERE id IN ('p-r5', 'p-r6', 'p-r7')").run();
    assert.equal((await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: 'p-r4', deviceKey: key('p-r4'), raison: 'nimporte' })).status, 400);
    await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: 'p-r4', deviceKey: key('p-r4'), raison: 'vie-privee' }, as('10.2.0.1'));
    await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: 'p-r5', deviceKey: key('p-r5'), raison: 'vie-privee' }, as('10.2.0.2'));   // same /24
    assert.equal((await call(s, 'GET', '/api/circuits/' + id)).status, 200);
    await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: 'p-r6', deviceKey: key('p-r6'), raison: 'lieu-sensible' }, as('10.3.0.1'));
    assert.equal((await call(s, 'GET', '/api/circuits/' + id)).status, 200);
    await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: 'p-r7', deviceKey: key('p-r7'), raison: 'autre', detail: 'chez moi' }, as('2a01:4f8:9:9::1'));
    const g = await call(s, 'GET', '/api/circuits/' + id);
    assert.equal(g.status, 410);
    assert.equal(g.json.statut, 'masque');
    assert.equal((await call(s, 'GET', '/api/circuits?niveau=global')).json.circuits.length, 0);
    const ip = (s.db.prepare("SELECT ip_hash FROM circuit_reports WHERE player_id = 'p-r7'").get() as { ip_hash: string }).ip_hash;
    assert.ok(/^[0-9a-f]{32}$/.test(ip) && !ip.includes('2a01'));
  });

  test('hidden by the admin with a reason its author reads', async () => {
    const A = { Authorization: 'Bearer ' + ADMIN };
    assert.equal((await call(s, 'GET', '/api/admin/circuits?statut=signale', undefined, A)).json.circuits[0].signalements.length, 7);
    assert.equal((await call(s, 'POST', '/api/admin/circuits/' + id, { action: 'retirer' }, A)).status, 400);
    await call(s, 'POST', '/api/admin/circuits/' + id, { action: 'retirer', motif: 'Une porte devant une fenêtre de particulier' }, A);
    const mine = await call(s, 'POST', '/api/circuits/mes', { pilotId: 'p-auth', deviceKey: key('p-auth') });
    assert.equal(mine.json.circuits[0].statut, 'retire');
    assert.equal(mine.json.circuits[0].motif, 'Une porte devant une fenêtre de particulier');
    const f = fly(communityCourse(id, 'x', GATES as number[][], null, 0.5), 8);
    assert.equal((await call(s, 'POST', '/api/runs', { pilotId: 'p-run', deviceKey: key('p-run'), courseId: 'c:' + id, timeSec: f.timeSec })).status, 410);
  });

  test('five a day; removed by its author only', async () => {
    for (let i = 0; i < 4; i++) assert.equal((await pub('p-auth', { nom: 'Circuit ' + (i + 2) })).status, 201);
    assert.equal((await pub('p-auth', { nom: 'Circuit 6' })).json.code, 'quota-jour');
    const other = (await call(s, 'POST', '/api/circuits/mes', { pilotId: 'p-auth', deviceKey: key('p-auth') })).json.circuits[0].id;
    assert.equal((await call(s, 'DELETE', '/api/circuits/' + other, { pilotId: 'p-run', deviceKey: key('p-run') })).status, 403);
    assert.equal((await call(s, 'DELETE', '/api/circuits/' + other, { pilotId: 'p-auth', deviceKey: key('p-auth') })).json.deleted, true);
  });

  test("the editor's fields: sizes, iaSec, remixDe, remplace; voir tells its author the moderation", async () => {
    const bad = await pub('p-ed', { sizes: [0.5, 2, 0.5, 0.5] });
    assert.equal(bad.json.field, 'sizes');
    assert.equal((await pub('p-ed', { sizes: [0.5, 0.5] })).json.field, 'sizes');
    assert.equal((await pub('p-ed', { remixDe: 99999 })).json.field, 'remixDe');
    const SIZES = [1.2, 1.2, 1.2, 1.2];
    const r = await pub('p-ed', { nom: 'Grands cerceaux', sizes: SIZES, iaSec: 31.4, remixDe: id });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.lien, `play.html?niveau=global&parcours=${r.json.slug}`);
    const cid = r.json.id;
    const g = await call(s, 'GET', '/api/circuits/' + cid);
    assert.deepEqual(g.json.sizes, SIZES);
    assert.equal(g.json.iaSec, 31.4);
    assert.equal(g.json.remixDe, id);
    // the big hoops are the anti-cheat's reference: a pass 1.5 u off the centre is inside a hoop of 1.2
    const c = communityCourse(cid, 'x', GATES as number[][], null, 0.5, SIZES);
    const f = fly(c, 8, { offset: 1.5 + 1.2 });
    const run = await call(s, 'POST', '/api/runs', { pilotId: 'p-big', deviceKey: key('p-big'), courseId: 'c:' + cid, timeSec: f.timeSec,
      proof: { v: 1, course: 'c:' + cid, gates: f.gates, frames: f.frames } });
    assert.equal(run.status, 200, JSON.stringify(run.json));
    // voir: the author is told the moderation, someone else is not
    const mine = await call(s, 'POST', `/api/circuits/${cid}/voir`, { pilotId: 'p-ed', deviceKey: key('p-ed') });
    assert.deepEqual(mine.json.moderation, { statut: 'en-attente', motif: null });
    const other = await call(s, 'POST', `/api/circuits/${cid}/voir`, { pilotId: 'p-big', deviceKey: key('p-big') });
    assert.equal(other.json.moderation, undefined);
    assert.equal(other.json.runs.length, 1);
    // replaced by its author: same id and slug, new gates, board started again; nobody else may
    const G2 = [[-50, 10, 0, 0], [-50, 12, -40, 0], [0, 15, -60, 1.57]];
    assert.equal((await pub('p-big', { remplace: cid, gates: G2 })).status, 403);
    const rep = await pub('p-ed', { remplace: cid, nom: 'Grands cerceaux v2', gates: G2 });
    assert.equal(rep.status, 200, JSON.stringify(rep.json));
    assert.equal(rep.json.id, cid);
    assert.equal(rep.json.slug, r.json.slug);
    assert.equal(rep.json.statut, 'en-attente');
    const g2 = await call(s, 'GET', '/api/circuits/' + cid);
    assert.equal(g2.json.gates.length, 3);
    assert.equal(g2.json.sizes, null);
    assert.equal(g2.json.runs.length, 0);
    assert.equal(g2.json.bestSec, null);
    // a circuit removed by the admin: still 410 for others, its reason for its author
    await call(s, 'POST', '/api/admin/circuits/' + cid, { action: 'retirer', motif: 'Doublon' }, { Authorization: 'Bearer ' + ADMIN });
    assert.equal((await call(s, 'POST', `/api/circuits/${cid}/voir`, { pilotId: 'p-big', deviceKey: key('p-big') })).status, 410);
    const told = await call(s, 'POST', `/api/circuits/${cid}/voir`, { pilotId: 'p-ed', deviceKey: key('p-ed') });
    assert.deepEqual(told.json.moderation, { statut: 'retire', motif: 'Doublon' });
    assert.equal((await pub('p-ed', { remplace: cid })).json.code, 'modere');
    // a report may say motif instead of raison
    assert.equal((await call(s, 'POST', `/api/circuits/${id}/signaler`, { pilotId: 'p-big', deviceKey: key('p-big'), motif: 'autre' })).status, 200);
  });

  test('without pre-moderation a circuit is listed at once', async () => {
    const s2 = await start({ circuitsPremoderation: false });
    const r = await call(s2, 'POST', '/api/circuits', { pilotId: 'p-x', deviceKey: key('p-x'), niveau: 'bb', nom: 'BB express', gates: [[0, 10, 0, 0], [0, 10, 50, 0]] });
    assert.equal(r.json.statut, 'visible');
    assert.equal((await call(s2, 'GET', '/api/circuits?niveau=bb&tri=recent')).json.circuits[0].nom, 'BB express');
    await s2.close();
  });
});

/** the game's record ghost of a flight at a steady speed: every quarter second and a last row at the finish, { v: 2, d } (50-chrono.js) */
function pbOf(course: Course, speed: number, over: { dx?: number; skipGate?: number } = {}) {
  const f = fly(course, speed);
  const pts = [course.spawn, ...course.gates.map((g) => g.pos)].filter((_, i) => i !== over.skipGate);
  const d: number[] = [];
  const row = (t: number, p: number[]) => d.push(Math.round(t * 100), Math.round((p[0] + (over.dx || 0)) * 100), Math.round(p[1] * 100), Math.round(p[2] * 100), 0, 0, 0, 1000);
  let t = 0, nx = 0.25;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dur = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / speed;
    while (nx <= t + dur) { const u = (nx - t) / dur; row(nx, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]); nx += 0.25; }
    t += dur;
  }
  row(f.timeSec, pts[pts.length - 1]);
  return { f, pb: { v: 2, d } };
}

describe('migrations: the rivals’ ghosts', () => {
  test('migration 4 adds run_ghosts, gone with the pilot', () => {
    const db = openDb(':memory:', 3);
    assert.equal(db.pragma('user_version', { simple: true }), 3);
    migrate(db);
    assert.equal(db.pragma('user_version', { simple: true }), 4);
    db.prepare("INSERT INTO players (id, name, created_at, updated_at) VALUES ('p-m', 'M', 'x', 'x')").run();
    const r = db.prepare("INSERT INTO runs (player_id, pilot_name, board, mode, score, status, created_at) VALUES ('p-m', 'M', 'course:x', 'race', 0, 'ok', 'x')").run();
    db.prepare("INSERT INTO run_ghosts (board, player_id, run_id, time_sec, rows, data, created_at) VALUES ('course:x', 'p-m', ?, 10, 8, x'00', 'x')").run(r.lastInsertRowid);
    db.prepare("DELETE FROM players WHERE id = 'p-m'").run();
    assert.equal((db.prepare('SELECT count(*) AS n FROM run_ghosts').get() as { n: number }).n, 0);
    db.close();
  });
});

describe('the rival’s ghost', () => {
  let s: Srv;
  before(async () => { s = await start(); });
  after(() => s.close());
  const key = (id: string) => 'key-' + id + '-0123456789';
  const runBody = (id: string, f: ReturnType<typeof fly>, over: Record<string, unknown> = {}) => ({ pilotId: id, deviceKey: key(id), pilotName: 'Pilote ' + id.slice(2).toUpperCase(),
    courseId: GT.id, craft: 'quad', timeSec: f.timeSec, maxKmh: 150, proof: { v: 1, course: GT.id, gates: f.gates, frames: f.frames }, ...over });
  let ipN = 0;
  const ip = () => ({ 'X-Forwarded-For': '10.9.0.' + (++ipN) });
  const send = async (id: string, speed: number, over: Record<string, unknown> = {}, withGhost = true) => {
    const { f, pb } = pbOf(GT, speed);
    const r = await call(s, 'POST', '/api/runs', runBody(id, f, withGhost ? { pbGhost: pb, ...over } : over), ip());
    s.clock.t += 61_000;
    return r;
  };
  const next = (q: string) => call(s, 'GET', '/api/ghost/next?course=' + GT.id + '&' + q, undefined, ip());

  test('a best run keeps its ghost, compressed, once it passed the anti-cheat', async () => {
    for (const [id, v, fl] of [['p-ga', 9, 'acro'], ['p-gb', 8, 'manual'], ['p-gc', 7.5, 'assist']] as const) {
      const r = await send(id, v, { flight: fl });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.fantome, 'garde');
    }
    const row = s.db.prepare("SELECT rows, length(data) AS n FROM run_ghosts WHERE player_id = 'p-ga'").get() as { rows: number; n: number };
    assert.ok(row.rows > 100 && row.n < GHOST.MAX_BYTES && row.n < row.rows * 32 / 3, JSON.stringify(row));
  });

  test('the ghost is that of the pilot just ahead; the leader has none; a first run gets the slowest', async () => {
    let r = await next('pilotId=p-gc');
    assert.equal(r.status, 200);
    assert.equal(r.json.pilotId, 'p-gb'); assert.equal(r.json.kind, 'rang'); assert.equal(r.json.rank, 2); assert.equal(r.json.pilotName, 'Pilote GB');
    assert.equal(r.json.flight, 'manual');
    assert.deepEqual(r.json.ghost, { v: 2, d: pbOf(GT, 8).pb.d.map((v) => v + 0) });     // given back exactly as sent
    assert.equal(r.json.myBest.rank, 3);
    r = await next('pilotId=p-gb'); assert.equal(r.json.pilotId, 'p-ga');
    r = await next('pilotId=p-ga'); assert.equal(r.json.ghost, null); assert.equal(r.json.reason, 'premier');
    r = await next(''); assert.equal(r.json.pilotId, 'p-gc'); assert.equal(r.json.kind, 'debut');
    r = await next('time=' + pbOf(GT, 8.2).f.timeSec); assert.equal(r.json.pilotId, 'p-ga');        // a given time, between GA's and GB's
    r = await next('pilotId=p-gc&flight=acro'); assert.equal(r.json.pilotId, 'p-ga');              // only ghosts flown in acro
    r = await next('pilotId=p-gc&flight=assist'); assert.equal(r.json.reason, 'premier');          // GC is the only assisted run
    assert.equal((await call(s, 'GET', '/api/ghost/next?course=nulle-part', undefined, ip())).status, 404);
  });

  test('a slower run does not replace the ghost; the pilot just ahead without a ghost gives way to the nearest one within reach', async () => {
    const r = await send('p-gb', 7.8);
    assert.equal(r.json.fantome, 'pas-meilleur');
    const e = await send('p-ge', 8.6, {}, false);                    // ranked between GA and GB, no ghost sent (an older game)
    assert.equal(e.status, 200);
    assert.equal(e.json.fantome, undefined);
    const n = await next('pilotId=p-gb');
    assert.equal(n.json.pilotId, 'p-ga'); assert.equal(n.json.kind, 'proche');
  });

  test('a ghost that is not the run’s flight is refused, the run stands', async () => {
    const cases: [string, Record<string, unknown>, RegExp][] = [
      ['p-gx1', { pbGhost: { v: 2, d: [1, 2, 3] } }, /^ghost-malformed$/],
      ['p-gx2', { pbGhost: pbOf(GT, 7).pb }, /^ghost-(end|proof)/],              // another flight's ghost
      ['p-gx3', { pbGhost: pbOf(GT, 7.2, { skipGate: 3 }).pb }, /^ghost-/],
      ['p-gx4', { pbGhost: pbOf(GT, 7.2, { dx: 4 }).pb }, /^ghost-(gate|proof)/],
      ['p-gx5', { pbGhost: { v: 2, d: pbOf(GT, 7.2).pb.d.map((v, i) => (i % 8 === 7 ? 3000 : v)) } }, /^ghost-quat/],
    ];
    for (const [id, over, re] of cases) {
      const { f } = pbOf(GT, 7.2);
      const r = await call(s, 'POST', '/api/runs', runBody(id, f, over), ip());
      s.clock.t += 61_000;
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.match(r.json.fantome, re, id + ': ' + r.json.fantome);
      assert.equal(s.db.prepare('SELECT 1 FROM run_ghosts WHERE player_id = ?').get(id), undefined);
    }
  });

  test('a run held for review keeps no ghost', async () => {
    const { f, pb } = pbOf(GT, 7.1);
    const r = await call(s, 'POST', '/api/runs', { ...runBody('p-gs', f, { pbGhost: pb }), proof: undefined }, ip());
    assert.equal(r.status, 202);
    assert.equal(r.json.fantome, 'ghost-run-not-ok');
  });

  test('export holds one’s ghosts; a merge keeps the faster; deletion takes them', async () => {
    const ex = await call(s, 'POST', '/api/me/export', { pilotId: 'p-gc', deviceKey: key('p-gc') }, ip());
    assert.equal(ex.status, 200, JSON.stringify(ex.json));
    assert.equal(ex.json.fantomes.length, 1);
    assert.equal(ex.json.fantomes[0].board, 'course:' + GT.id);
    assert.equal(ex.json.fantomes[0].ghost.v, 2);
    mergeGhosts(s.db, 'p-gc', 'p-gb');
    const left = s.db.prepare("SELECT player_id, time_sec FROM run_ghosts WHERE player_id IN ('p-gb', 'p-gc')").all() as { player_id: string; time_sec: number }[];
    assert.deepEqual(left.map((x) => x.player_id), ['p-gb']);
    assert.equal(left[0].time_sec, pbOf(GT, 8).f.timeSec);
    const del = await call(s, 'POST', '/api/me/delete', { pilotId: 'p-ga', deviceKey: key('p-ga') }, ip());
    assert.equal(del.json.deleted, true);
    assert.equal(s.db.prepare("SELECT 1 FROM run_ghosts WHERE player_id = 'p-ga'").get(), undefined);
  });

  test('the daily challenge: a won run keeps its ghost, served as course=daily', async () => {
    const { f, pb } = pbOf(CORNICHE, 9);
    const r = await call(s, 'POST', '/api/daily/submit', dailyBody('p-gd', f, { pbGhost: pb }), ip());
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.fantome, 'garde');
    const n = await call(s, 'GET', '/api/ghost/next?course=daily', undefined, ip());
    assert.equal(n.json.pilotId, 'p-gd'); assert.equal(n.json.kind, 'debut');
    const me = await call(s, 'GET', '/api/ghost/next?course=daily&pilotId=p-gd', undefined, ip());
    assert.equal(me.json.reason, 'premier');
  });

  test('asking too often is limited per address', async () => {
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await call(s, 'GET', '/api/ghost/next?course=' + GT.id, undefined, { 'X-Forwarded-For': '10.5.0.1' })).status;
    assert.equal(last, 429);
  });
});

describe('dynamic Open Graph metadata for shared links', () => {
  let s: Awaited<ReturnType<typeof start>>;
  let distDir: string;
  before(async () => {
    distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tarpin-og-'));
    const stub = (title: string) => `<!doctype html><html><head><title>${title}</title><meta name="description" content="d" /><meta property="og:title" content="${title}" /><meta property="og:description" content="d" /><meta property="og:image" content="./landing/partage.jpg" /><meta name="twitter:card" content="summary_large_image" /></head><body></body></html>`;
    fs.writeFileSync(path.join(distDir, 'play.html'), stub('Tarpin Haut'));
    fs.writeFileSync(path.join(distDir, 'index.html'), stub('Landing'));
    s = await start({ serveApp: true, distDir });
  });
  after(async () => { await s.close(); fs.rmSync(distDir, { recursive: true, force: true }); });

  async function html(url: string) {
    const res = await fetch(s.url + url);
    return { status: res.status, text: await res.text() };
  }

  test('?lieu=velodrome&ciel=nuit injects tailored title, description and absolute velodrome.webp image', async () => {
    const r = await html('/play.html?lieu=velodrome&ciel=nuit');
    assert.equal(r.status, 200);
    assert.match(r.text, /<title>Vole au-dessus de Stade Vélodrome de nuit · Tarpin Haut<\/title>/);
    assert.match(r.text, /property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/landing\/velodrome\.webp"/);
    assert.match(r.text, /name="twitter:image" content="http:\/\/127\.0\.0\.1:\d+\/landing\/velodrome\.webp"/);
  });

  test('?mission=secours and ?mission=feu inject mission metadata on /play.html and /', async () => {
    const r1 = await html('/play.html?mission=secours');
    assert.match(r1.text, /Mission Secours en calanques · Tarpin Haut/);
    const r2 = await html('/?mission=feu');
    assert.match(r2.text, /Mission Feu de garrigue · Tarpin Haut/);
  });

  test('?circuit= escapes HTML/XSS payloads and formats target time', async () => {
    const r = await html('/play.html?circuit=a-1.2.3.0_4.5.6.0&t=62.5&nom=%3Cscript%3Ex%3C/script%3E&par=Minot%22%3E');
    assert.equal(r.status, 200);
    assert.match(r.text, /Bats les 1:02\.50/);
    assert.doesNotMatch(r.text, /<script>x<\/script>/);
    assert.match(r.text, /&lt;script&gt;x&lt;\/script&gt;/);
  });

  test('?parcours=<slug> uses live DB circuit info and hides moderated/removed circuits', async () => {
    const pub = await call(s, 'POST', '/api/circuits', {
      pilotId: 'p-og', deviceKey: key('p-og'), pilotName: 'Minot',
      niveau: 'global', nom: 'Slalom Vieux-Port', bestSec: 48.25,
      gates: [[-80, 10, 70, 0], [-90, 12, 50, 0], [-100, 14, 30, 0]],
    });
    assert.equal(pub.status, 201, JSON.stringify(pub.json));
    const slug = pub.json.slug;
    const r1 = await html(`/play.html?parcours=${slug}`);
    assert.match(r1.text, /Slalom Vieux-Port/);
    assert.match(r1.text, /48\.25 s/);
    assert.match(r1.text, /par Minot/);
    // once removed by admin, OG must fall back to generic without leaking the removed circuit's name
    await call(s, 'POST', '/api/admin/circuits/' + pub.json.id, { action: 'retirer', motif: 'Test' }, { Authorization: 'Bearer ' + ADMIN });
    const r2 = await html(`/play.html?parcours=${slug}`);
    assert.doesNotMatch(r2.text, /Slalom Vieux-Port/);
    assert.match(r2.text, /Tarpin Haut — Simulateur FPV/);
  });
});
