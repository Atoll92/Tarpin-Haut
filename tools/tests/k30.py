# The wind that pushes (src/34-vent.js) in the level « marseille »: by mistral a hovering drone drifts downwind, less behind a building,
# not at all under a calm sky, and the scooter is spared. Physics is stepped by hand (the city draws too slowly here).
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("__game.settings.weather = true; __game.setDelivery(false); __game.setPlay('libre'); __game.setCraft('quad'); __game.startGame()"); await page.wait_for_timeout(500)
await page.evaluate("""(() => { const G = __game, d = G.drone, s = G.world.spawn; window.requestAnimationFrame = () => 0;
  window.W = { o: s.pos.clone(), dir: () => { const w = G.amb.uni.uWindDir.value; return [w.x, w.y]; },
    // hover for `sec` seconds at (x, z) and `up` units above the ground there, sticks at rest (assisted mode): how far downwind, and across
    hover: (x, z, up, sec) => { const w = W.dir(), y = G.world.groundAt(x, z) + up; d.state = 'fly'; d.landed = false; d.grounded = false; d.quat.set(0, 0, 0, 1); d.vel.set(0, 0, 0); d.pos.set(x, y, z); d.thrust = 9.81; Object.assign(G.input, { throttle: 0, yaw: 0, pitch: 0, roll: 0 });
      Object.assign(G.vent, { lee: 1, leeT: 1, probe: 0 }); let kmax = 0; for (let i = 0; i < sec * 120; i++) { G.ventFrame(1 / 120); G.updateDrone(1 / 120); kmax = Math.max(kmax, G.vent.k); if (d.state !== 'fly') break; }
      const dx = d.pos.x - x, dz = d.pos.z - z; return { down_m: +((dx * w[0] + dz * w[1]) * 4).toFixed(1), across_m: +((dx * -w[1] + dz * w[0]) * 4).toFixed(1), dy_m: +((d.pos.y - y) * 4).toFixed(1), k: +kmax.toFixed(2), lee: +G.vent.lee.toFixed(2), state: d.state }; } }; })()""")
print('wind on?', await J("(() => { const G = __game; G.setAmbiance('jour'); const a = G.ventOn(); G.setAmbiance('mistral'); return { jour: a, mistral: G.ventOn(), dir: W.dir() }; })()"))
print('mistral, high above the roofs (40 units up), 6 s', await J("W.hover(W.o.x, W.o.z, 40, 6)"))
# a lee: the spot just downwind of the tallest thing found near the start, 1.5 units above the ground
print('mistral, in the lee of a building, 6 s', await J("""(() => { const G = __game, w = W.dir(); let best = null; for (let a = -40; a <= 40; a += 2) for (let b = -40; b <= 40; b += 2) { const x = W.o.x + a, z = W.o.z + b, h = G.world.surfAt(x, z) - G.world.groundAt(x, z); if (h < 3) continue;
    const lx = x + w[0] * 1.6, lz = z + w[1] * 1.6; if (G.world.surfAt(lx, lz) - G.world.groundAt(lx, lz) > 0.3) continue; if (!best || h > best.h) best = { h, lx, lz }; }
  return best ? Object.assign(W.hover(best.lx, best.lz, 1.5, 6), { wall_m: +(best.h * 4).toFixed(0) }) : null; })()"""))
print('plein jour, same height, 6 s', await J("(() => { __game.setAmbiance('jour'); return W.hover(W.o.x, W.o.z, 40, 6); })()"))
print('display', await J("(() => { const G = __game; G.setAmbiance('mistral'); G.drone.landed = false; G.vent.hud = 0; G.ventFrame(0.3); const el = document.getElementById('osd-wind'); return { shown: !el.hidden, txt: el.textContent, arrow: el.firstChild.style.transform }; })()"))
print('scooter by mistral', await J("(() => { const G = __game, d = G.drone; G.settings.craft = 'car'; d.vel.set(0, 0, 0); const v0 = d.vel.clone(); G.ventPush(0.5); const r = { pushed: d.vel.distanceTo(v0), k: G.vent.k }; G.settings.craft = 'quad'; return r; })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
