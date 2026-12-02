# The drone's freestyle (src/33-freestyle.js) in the level « marseille »: each figure is staged by hand on the real street of the start
# (position and speed set, updateFreestyle stepped), since the city draws too slowly here to fly it.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("__game.setDelivery(false); __game.setPlay('libre'); __game.setCraft('quad'); __game.startGame()"); await page.wait_for_timeout(500)
await page.evaluate("""(() => { const G = __game, d = G.drone, s = G.world.spawn, S = G.city.col.S; window.requestAnimationFrame = () => 0;      // the figures are stepped by hand from here
  window.F = { S, f: [-Math.sin(s.yaw), -Math.cos(s.yaw)], o: s.pos.clone(), what: () => document.getElementById('style-what').textContent, pts: () => G.trott.style,
    step: (n, each) => { for (let i = 0; i < n; i++) { if (each) each(i); G.updateFreestyle(0.1); } },
    put: (along, up, side, vf, vy) => { const f = F.f; d.state = 'fly'; d.landed = false; d.quat.set(0, 0, 0, 1); d.pos.set(F.o.x + f[0] * along - f[1] * side, G.world.groundAt(F.o.x + f[0] * along, F.o.z + f[1] * along) + up, F.o.z + f[1] * along + f[0] * side); d.vel.set(f[0] * vf, vy || 0, f[1] * vf); },
    reset: () => { G.trott.style = 0; G.trott.combo = 0; G.trott.comboT = 0; document.getElementById('style-what').textContent = ''; Object.assign(G.free, { skim: 0, wall: 0, gap: 0, wallOut: 9, gapOut: 9, dive: false, inv: false, under: 0, t: 0 }); } }; })()""")
print('scale', await page.evaluate("F.S"))
print('slow and low: nothing', await J("(() => { F.reset(); F.put(0, 0.3, 0, 1); F.step(15); return [F.pts(), F.what()]; })()"))
print('skim', await J("(() => { F.reset(); F.put(0, 0.3, 0, 3); F.step(12); return [F.pts(), F.what()]; })()"))
print('high and fast: nothing', await J("(() => { F.reset(); F.put(0, 30, 0, 4); F.step(15); return [F.pts(), F.what()]; })()"))
# a wall: slide sideways from the middle of the street until something is in the way, then fly 1 m from it, 2.5 units up
print('wall', await J("""(() => { const G = __game, d = G.drone; F.reset(); let side = 0; F.put(0, 2.5, 0, 3); while (side < 12 && !G.pointBlocked(d.pos.x, d.pos.y, d.pos.z)) { side += 0.05; F.put(0, 2.5, side, 3); }
  F.put(0, 2.5, side - 1 / F.S, 3); F.step(3); const first = [F.pts(), F.what()]; F.step(11); return { wallAt_m: +(side * F.S).toFixed(1), first, after1s: [F.pts(), F.what()] }; })()"""))
print('dive', await J("(() => { F.reset(); F.put(0, 20, 0, 0.5, -3); F.step(6, (i) => { __game.drone.pos.y -= 2; }); const mid = F.pts(); __game.drone.vel.y = 0; F.step(2); return [mid, F.pts(), F.what()]; })()"))
print('short dive: nothing', await J("(() => { F.reset(); F.put(0, 20, 0, 0.5, -3); F.step(2, (i) => { __game.drone.pos.y -= 2; }); __game.drone.vel.y = 0; F.step(2); return [F.pts(), F.what()]; })()"))
print('flip', await J("(() => { const d = __game.drone; F.reset(); F.put(0, 20, 0, 0.5); d.quat.set(1, 0, 0, 0); F.step(1); const upside = F.pts(); d.quat.set(0, 0, 0, 1); F.step(1); return [upside, F.pts(), F.what()]; })()"))
print('chain then crash', await J("(() => { const G = __game, d = G.drone; F.reset(); F.put(0, 0.3, 0, 3); F.step(32); const c = G.trott.combo, p = F.pts(); d.state = 'crash'; F.step(1); const after = G.trott.combo; d.state = 'fly'; return { combo: c, pts: p, comboAfterCrash: after, hud: document.getElementById('style-pts').textContent + ' ' + document.getElementById('style-combo').textContent }; })()"))
print('scooter: no drone freestyle', await J("(() => { const G = __game; G.settings.craft = 'car'; F.reset(); F.put(0, 0.3, 0, 3); F.step(15); G.settings.craft = 'quad'; return [F.pts(), F.what()]; })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
