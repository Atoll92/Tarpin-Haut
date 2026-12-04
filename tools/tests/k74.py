# The vehicles in the replay (game-src/54-replay-vehicules.js, 4 December 2026). Marseille global, opened at the Vieux-Port: the trams, the
# buses, the boats of the RTM (the Ferry Boat and the shuttles, set going at once), the cars and the sails are left to load; then a flight is
# scripted (the craft carried along a line from the quai des Belges over the Canebière's tram and back, 30 m up, then set down on the roof of
# the nearest boat under way and carried with it), 33 ms frames stepped by the test. Every SAMPLE frames the place of every vehicle drawn
# within 600 m of the craft is read from its instanced mesh (or the boat's group), with the recorder's clock. Then the replay: paused, sought
# to each of those times, a frame drawn, the same vehicles read again. Pass: every vehicle within 0.6 * 600 m of the craft in the flight is
# drawn in the replay within 1 m of where it was (TOL), and the craft on the boat keeps its place on it.
# Also: the recorder's size per hour of flight, the cost of a record and of a frame of playback, and the simulation given back (the state
# of a tram, a bus and a car after the replay is the one before it). FRAMES (default 1800), SAMPLE (default 15), TOL (metres, default 1).
import json, os
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
FRAMES = int(os.environ.get('FRAMES', '1800')); SAMPLE = int(os.environ.get('SAMPLE', '15')); TOL = float(os.environ.get('TOL', '1'))
async def ready():
    for n in range(200):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lieu=vieux-port'); await page.wait_for_timeout(3000); await ready()
await page.evaluate("""(() => { const G = __game, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.QUALITY.medium.samples = 0; G.setQuality('medium', true); G.setAmbiance('jour'); G.settings.cam = 'chase';
  window.T = { t: 1e7, S };
  T.gy = (x, z) => { try { const y = G.citySurf(x, z); return Number.isFinite(y) ? y : 0; } catch { return 0; } };
  T.run = (n) => { for (let i = 0; i < n; i++) { T.t += 33; G.frame(T.t); } };
  T.hold = (x, z, h) => { const d = G.drone; d.pos.set(x, T.gy(x, z) + h / S, z); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; };
  const pos = (m, i, out) => { const a = m.instanceMatrix.array, o = i * 16; if (Math.hypot(a[o], a[o + 1], a[o + 2]) < 1e-6) return null; return [a[o + 12], a[o + 13], a[o + 14]]; };
  T.read = (all) => { const d = G.drone.pos, r = 600 / S, out = { t: G.rec.t, d: [d.x, d.y, d.z], v: {} }, put = (k, p) => { if (!p) return; if (!all && Math.hypot(p[0] - d.x, p[2] - d.z) > r) return; out.v[k] = p; };
    if (G.tram.flat) G.tram.flat.forEach((c, i) => put('tram' + i, pos(G.tram.cab, i * 2)));
    if (G.bus.flat) G.bus.flat.forEach((c) => put('bus' + c.ix, pos(G.bus.mesh, c.ix)));
    G.boats.list.forEach((b, i) => { if (b.g.visible) put('boat' + i, [b.g.position.x, b.g.position.y, b.g.position.z]); });
    const tm = G.trafic.mod, pk = tm && tm[0].count < G.trafic.cars.length;      /* pk: each model's mesh holds its own cars only (car i is instance floor(i / K) of model i % K) */
    G.trafic.cars.forEach((c, i) => put('car' + i, pos(tm ? tm[i % tm.length] : G.trafic.body, pk ? (i / tm.length) | 0 : i)));
    if (G.voiles.hull) G.voiles.boats.forEach((b, i) => put('sail' + i, pos(G.voiles.hull, i)));
    return out; };
})()""")
S = await J("T.S")
for k in range(60):                                                                  # the vehicles' data, the districts round the Vieux-Port
    await page.evaluate("T.hold(-83, 75.8, 30); T.run(10)"); await page.wait_for_timeout(250)
    st = await J("({ tram: !!__game.tram.flat, bus: !!__game.bus.flat, boats: __game.boats.list.length, cars: __game.trafic.cars.filter((c) => c.on).length })")
    if k > 15 and st['tram'] and st['boats'] and st['cars'] > 50: break
print('loaded', st, flush=True)
# the boats under way at once (the Ferry Boat waits 5 min 30 at its quay otherwise)
await page.evaluate("__game.boats.list.forEach((b) => { if (b.wait > 0) b.wait = 0; }); T.run(30)")
# the flight
await page.evaluate("__game.startGame(); T.samples = []; T.k = 0")
plan = """(() => { const G = __game, S = T.S, n = %d, A = [-83, 75.8], B = [6.8, 23.1];
  for (let i = 0; i < %d; i++, T.k++) { const f = T.k / n;
    if (f < 0.75) { const u = 0.5 - 0.5 * Math.cos(f / 0.75 * 2 * Math.PI); T.hold(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, 30); }
    else { if (T.ride === undefined) { let best = -1, bd = 1e9; G.boats.list.forEach((b, k) => { if (!b.g.visible || b.v < 0.3) return; const dd = Math.hypot(b.g.position.x - G.drone.pos.x, b.g.position.z - G.drone.pos.z); if (dd < bd) { bd = dd; best = k; } }); T.ride = best; }
      const b = G.boats.list[T.ride]; if (b) { const d = G.drone; d.pos.set(b.g.position.x, b.g.position.y + (b.g.userData.H + 0.4) / S, b.g.position.z); d.vel.set(0, 0, 0); d.state = 'fly'; } else T.hold(A[0], A[1], 30); }
    T.t += 33; G.frame(T.t); if (T.k %% %d === 0) T.samples.push(T.read(false)); } })()"""
for chunk in range(0, FRAMES, 150):
    await page.evaluate(plan % (FRAMES, min(150, FRAMES - chunk), SAMPLE))
    await page.wait_for_timeout(50)
info = await J("({ samples: T.samples.length, recT: +__game.rec.t.toFixed(2), recN: __game.rec.n, vrecN: __game.vrec.n, bytes: __game.vrecBytes(), ride: T.ride, rideKind: T.ride >= 0 && __game.boats.list[T.ride] ? __game.boats.list[T.ride].F.kind : null })")
print('flight', info, flush=True)
mbh = info['bytes'] / max(1e-6, info['recT']) * 3600 / 1e6
# the state of the simulations, read in the same task as the replay's start (and later its end): no frame of the game between
await page.evaluate("""T.snap = () => { const G = __game, c = G.tram.flat && G.tram.flat[0], b = G.bus.flat && G.bus.flat.find((q) => T.busIx === undefined ? !q.away : q.ix === T.busIx), car = T.carI === undefined ? G.trafic.cars.find((q) => q.on) : G.trafic.cars[T.carI];
  if (b) T.busIx = b.ix; if (car) T.carI = car.i;
  return { tram: c ? [c.s, c.v, c.wait] : null, bus: b ? [b.ix, b.s, b.v] : null, car: car ? [car.i, car.d, car.s, car.x, car.z] : null, boat: G.boats.list.map((q) => [q.s, q.yaw]) }; }""")
# the replay, paused and sought to each sample
before = await J("(() => { const s = T.snap(); __game.openMenu('pause'); __game.startReplay(); __game.rp.paused = true; return s; })()")
res = await J("""(() => { const G = __game, S = T.S, per = {}, worst = [], miss = []; let n = 0, ride = [];
  for (const smp of T.samples) { G.seekReplay(smp.t); T.t += 33; G.frame(T.t); const r = T.read(true), d = smp.d;
    for (const [k, p] of Object.entries(smp.v)) { if (Math.hypot(p[0] - d[0], p[2] - d[2]) * S > 0.6 * 600) continue; const kind = k.replace(/\\d+$/, ''), q = r.v[k]; per[kind] = per[kind] || { n: 0, max: 0, sum: 0, missing: 0 };
      if (!q) { per[kind].missing++; if (miss.length < 6) miss.push([k, +smp.t.toFixed(2)]); continue; }
      const e = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * S; per[kind].n++; per[kind].sum += e; if (e > per[kind].max) per[kind].max = e; n++; if (e > 0.6) worst.push([k, +smp.t.toFixed(2), +e.toFixed(2), +((q[1] - p[1]) * S).toFixed(2)]); }
    if (T.ride >= 0 && smp.v['boat' + T.ride] && r.v['boat' + T.ride]) { const bf = smp.v['boat' + T.ride], br = r.v['boat' + T.ride], dr = G.drone.pos; const e = Math.hypot((dr.x - br[0]) - (d[0] - bf[0]), (dr.z - br[2]) - (d[2] - bf[2])) * S; ride.push(e); } }
  for (const v of Object.values(per)) { v.mean = +(v.sum / Math.max(1, v.n)).toFixed(3); v.max = +v.max.toFixed(3); delete v.sum; }
  return { n, per, worst: worst.slice(0, 10), miss, rideMax: ride.length ? +Math.max(...ride).toFixed(3) : null, rideN: ride.length }; })()""")
print('compare', json.dumps(res), flush=True)
# a still of the replay where the craft rides the boat
await page.evaluate("__game.rpSetCam('chase'); __game.seekReplay(__game.rp.dur - 2); T.run(3)")
import base64
png = await page.evaluate("__game.canvas.toDataURL('image/jpeg', 0.85)")
open('/home/claude/test/k74-replay-bateau.jpg', 'wb').write(base64.b64decode(png.split(',')[1]))
# cost: a frame of playback, then a record (written into the recorder: the last thing done)
cost = await J("""(() => { const G = __game, t = []; G.rp.paused = false; for (let i = 0; i < 300; i++) { const a = performance.now(); G.vrecFrame(1 / 60); t.push(performance.now() - a); } t.sort((a, b) => a - b);
  return { playMean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(4), playP90: +t[270].toFixed(4) }; })()""")
after = await J("(() => { __game.rp.paused = true; __game.stopReplay(); return T.snap(); })()")
same = after['tram'] == before['tram'] and after['bus'] == before['bus'] and after['car'] == before['car'] and after['boat'] == before['boat']
w = await J("""(() => { const G = __game; G.openMenu('pause'); G.resumeGame && G.resumeGame(); G.game.state = 'play'; const t = []; for (let i = 0; i < 200; i++) { const a = performance.now(); G.vrecWrite(); t.push(performance.now() - a); G.rec.t += 0.2; } t.sort((a, b) => a - b); return { writeMean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(4), writeP90: +t[180].toFixed(4) }; })()""")
cost.update(w)
print('memory', {'MB_per_hour': round(mbh, 2), 'bytes': info['bytes'], 'sec': info['recT']}, 'cost_ms', cost, 'sim_given_back', same, flush=True)
if not same: print('  before', before, '\n  after', after)
ok = res['n'] > 50 and all(v['max'] <= TOL and v['missing'] == 0 for v in res['per'].values()) and 'tram' in res['per'] and 'boat' in res['per'] and (res['rideMax'] is None or res['rideMax'] <= TOL) and same and mbh < 50
print('PASS' if ok else 'FAIL')
