# AI rivals (src/41-ia.js) in the level « marseille »: a circuit of seven gates dropped in the streets with a building between each and the last,
# its route planned, a lap at each level, self-play training, a picture of the race from above a rival (tools/tests/run.py writes it beside the
# harness as ia-race.png), and the ranking after the pilot's finish. About 4 minutes.
import json, base64
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def city():
    for n in range(60):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): return
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')"); await city()
await page.evaluate("__game.setDelivery(false); __game.setPlay('libre'); __game.setCraft('quad'); __game.startGame()"); await page.wait_for_timeout(500)
# gates in the streets round corners: each next one at street level 14-26 units on, with a building between it and the last
print('dropped', await J("""(() => { const G = __game, d = G.drone, s = G.world.spawn; let px = s.pos.x, pz = s.pos.z, n = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const street = (x, z) => G.citySurf(x, z) - G.world.groundAt(x, z) < 0.05 && G.citySurf(x + 0.6, z) - G.world.groundAt(x, z) < 0.05 && G.citySurf(x - 0.6, z) - G.world.groundAt(x, z) < 0.05 && G.citySurf(x, z + 0.6) - G.world.groundAt(x, z) < 0.05 && G.citySurf(x, z - 0.6) - G.world.groundAt(x, z) < 0.05;
  for (let k = 0; k < 4000 && n < 7; k++) { const a = rnd() * 6.283, r = 14 + rnd() * 12, x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r; if (!street(x, z)) continue;
    const y = G.world.groundAt(x, z) + 1.6; let blocked = false; for (let t = 0.1; t < 0.9; t += 0.05) if (G.citySurf(px + (x - px) * t, pz + (z - pz) * t) > y) blocked = true; if (!blocked && n > 0) continue;
    d.pos.set(x, y, z); d.yaw = Math.atan2(-(x - px), -(z - pz)); d.landed = false; G.circDrop(); px = x; pz = z; n++; }
  return n; })()"""))
await page.evaluate("__game.openMenu('pause'); __game.iaSetN(3)"); await page.wait_for_timeout(200)
t0 = await page.evaluate("performance.now()")
await page.evaluate("document.getElementById('circ-run').click()")
for n in range(40):
    await page.wait_for_timeout(500)
    if not await page.evaluate("__game.depart.busy"): break
print('route', await J("(() => { const R = __game.ia.route; return R && { n: R.n, total: +R.total.toFixed(1), gates: R.gates.length, maxY: +Math.max(...R.pts.map((p) => p.y - __game.world.groundAt(p.x, p.z))).toFixed(1) }; })()"))
print('route ms', await J("(() => { const t = performance.now(); __game.iaBuildRoute(); return Math.round(performance.now() - t); })()"))
# one lap per level with the base settings, physics stepped by hand (the harness draws a frame every few seconds)
print('laps default', await J("""(() => { const G = __game, R = G.ia.route, out = [];
  for (const lv of ['facile','moyen','fort']) { const { b, limit } = G.iaLap(R, G.IA.DEF, G.IA.LVL[lv]); while (b.state !== 'done' && b.t < limit) G.iaStep(b, R, G.STEP); out.push({ lv, done: b.state === 'done', t: +b.t.toFixed(2), gates: b.next, crashes: b.crashes }); } return out; })()"""))
# self-play, each level seeded by what the others learnt: expect facile slower than moyen slower than fort, no crash
print('train', await J("""(() => { const G = __game, out = []; for (const lv of ['facile', 'moyen', 'fort', 'fort', 'facile']) { G.ia.lvl = lv; const gen = G.iaTrainGen(G.ia.route, lv), t0 = performance.now(); let r; while (!(r = gen.next()).done);
  out.push({ lv, ms: Math.round(performance.now() - t0), t: r.value && +r.value.t.toFixed(2), crashes: r.value && r.value.crashes, kept: G.iaParams() && G.iaParams().t }); } G.ia.lvl = 'moyen'; return out; })()"""))
await page.evaluate("__game.iaPrepare(); __game.settings.cam = 'chase'; __game.startGame()"); await page.wait_for_timeout(300)
print('race', await J("""(() => { const G = __game, d = G.drone, now = (G.ia.clock || 0), N = 120 * 12; G.game.running = true;
  for (let i = 0; i < N; i++) { G.iaTick(G.STEP); if (i % 4 === 0) for (const b of G.ia.bots) if (b.state !== 'crash') G.iaTrailPush(b.trail, b.pos, now - (N - i) * G.STEP); }
  G.game.running = false; G.ia.started = false; const b = G.ia.bots[1], c = G.cine; c.on = true; c.fov = 58; const back = b.vel.clone().normalize();
  c.pos.copy(b.pos).addScaledVector(back, -3); c.pos.y += 3.2; c.look.copy(b.pos).addScaledVector(back, 1.2);
  return G.ia.bots.map((b) => ({ next: b.next, state: b.state, crashes: b.crashes, pts: b.trail.pts.length })); })()"""))
await page.wait_for_timeout(9000)
await page.screenshot(path='ia-race.png')

# the ranking after the pilot's finish (the pilot's time made up)
print('result', await J("""(() => { const G = __game; G.game.running = true; G.ia.started = true; for (let i = 0; i < 120 * 90; i++) G.iaTick(G.STEP);
  G.game.time = 44; G.finishRun(); return { bots: G.ia.bots.map((b) => [b.state, +b.time.toFixed(2), b.crashes]), res: document.getElementById('res-detail').textContent, medal: document.getElementById('res-medal').textContent }; })()"""))
