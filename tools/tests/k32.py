# The roof of the Ferry Boat (src/28-bateaux.js) in « Marseille global »: a drone set down on it stays there and crosses the port with the boat.
# Boats and physics are stepped by hand, nothing is drawn (the level is heavy for the software renderer).
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear(); __game.setLevel('global')")
for k in range(100):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global') && !__game.depart.busy"): break
await page.evaluate("__game.setDelivery(false); __game.setPlay('libre'); __game.setCraft('quad'); __game.startGame()"); await page.wait_for_timeout(800)
await page.evaluate("window.requestAnimationFrame = () => 0")
for k in range(60):                                                             # the routes of the boats are fetched on the first update
    await page.evaluate("__game.updateBateaux(0.05)"); await page.wait_for_timeout(500)
    if await page.evaluate("__game.boats.list.length > 0"): break
print('boats', await J("__game.boats.list.map((b) => b.F.kind)"))
print('crossing', await J("""(() => { const G = __game, d = G.drone, b = G.boats.list.find((q) => q.F.kind === 'ferry'), S = G.city.col.S; G.setAmbiance('jour'); b.wait = 0; G.camera.position.copy(b.g.position); d.pos.copy(b.g.position); d.pos.y += 20 / S; d.state = 'fly'; d.landed = false;
  for (let i = 0; i < 40; i++) G.updateBateaux(0.05);                                   // under way, and her collider in place under the drone
  const c = b.box; if (!c) return { error: 'no collider under the drone' };
  Object.assign(G.input, { throttle: 0, yaw: 0, pitch: 0, roll: 0 }); d.vel.set(0, 0, 0); d.quat.set(0, 0, 0, 1); d.thrust = 0; d.pos.set(b.g.position.x, c.max[1] + 0.3, b.g.position.z);
  const x0 = b.g.position.x, z0 = b.g.position.z; let landedAt = -1;
  for (let i = 0; i < 120 * 25; i++) { G.input.throttle = d.landed ? 0 : -1; G.updateBateaux(1 / 120); G.updateDrone(1 / 120); if (landedAt < 0 && d.landed) landedAt = i / 120; if (d.state !== 'fly') break; }
  const moved = Math.hypot(b.g.position.x - x0, b.g.position.z - z0) * S, off = Math.hypot(d.pos.x - b.g.position.x, d.pos.z - b.g.position.z) * S;
  return { boatMoved_m: +moved.toFixed(1), droneFromBoatCentre_m: +off.toFixed(2), aboveRoof_m: +((d.pos.y - c.max[1]) * S).toFixed(2), landedAfter_s: landedAt, landed: d.landed, ridden: !!b.ridden, state: d.state, toast: document.getElementById('toast').textContent, style: document.getElementById('style-what').textContent }; })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
