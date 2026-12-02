# A long throw seen again (src/18-livraison.js, livAgain) in the level « marseille »: a 60 m throw is staged by hand into the column of the
# customer, the offer appears, V starts the replay a few seconds before the throw with the bag back on its path and the camera by the door,
# and leaving it comes back to the paused service.
import base64, json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("__game.setPlay('libre'); __game.setCraft('quad'); __game.setDelivery(true); __game.setAmbiance && 0; __game.startGame()")
for n in range(30):
    await page.wait_for_timeout(1000)
    if await page.evaluate("!!(__game.liv.ready && __game.liv.order)"): break
await page.evaluate("window.requestAnimationFrame = () => 0")
print('thrown', await J("""(() => { const G = __game, L = G.liv, d = G.drone, S = G.city.col.S, o = L.order, z = o.to.zone, V = d.pos.constructor;
  // the drone hovers 60 m from the customer, 45 m up (over the roofs), for four seconds of recording; then the bag is on board and leaves
  let from = null; for (let ang = 0; ang < 6.2 && !from; ang += 0.4) { const f = new V(z.x + Math.cos(ang) * 60 / S, z.y + 45 / S, z.z + Math.sin(ang) * 60 / S); let clear = true; for (let k = 0; k <= 20 && clear; k++) { const q = f.clone().lerp(new V(z.x, z.y + 36 / S, z.z), k / 20); q.y += 2 / S; if (G.pointBlocked(q.x, q.y - 4 / S, q.z)) clear = false; } if (clear) from = f; }      // a side from which nothing stands in the way
  if (!from) return { error: 'no clear side round this customer' }; d.state = 'fly'; d.landed = false; d.pos.copy(from); d.vel.set(0, 0, 0);
  for (let i = 0; i < 240; i++) G.recTick(1 / 60);
  L.state = 'drop'; L.t = 3; L.dmg = 0; L.pkg.visible = true; G.livThrow(); if (!L.shot) return { error: 'no throw' };
  const T = 2.2, s = L.shot; s.p.copy(from); s.from.copy(from); s.v.set((z.x - from.x) / T, (z.y + 38 / S - from.y) / T + 0.5 * 5.2 * T, (z.z - from.z) / T); L.track = [];
  let steps = 0; while (L.shot && steps < 400) { G.recTick(1 / 60); G.livFlight(1 / 60); steps++; }
  for (let i = 0; i < 90; i++) G.recTick(1 / 60);                                                // a second and a half more of flight after the bag is in
  const b = document.getElementById('banner'), sm = b.querySelector('small');
  return { flight_s: +(steps / 60).toFixed(2), delivered: L.n, banner: [b.firstChild.textContent, sm ? sm.textContent : ''], offer: !!L.again, points: L.again ? L.again.pts.length / 4 : 0, canReplay: G.hasReplay() }; })()"""))
if not await page.evaluate('!!__game.liv.again'): raise SystemExit('the staged throw did not reach the column: run again (the customer is drawn at random)')
print('replay', await J("""(() => { const G = __game, L = G.liv, A = L.again, P = A.pts; G.livAgain(); const st = G.game.state, t0 = +G.rp.t.toFixed(2), n = P.length / 4, mid = (P[0] + P[(n - 1) * 4]) / 2;
  G.rp.t = mid; const cam = G.livReplayCam(), bag = L.fly.position.clone(), c = G.camera.position.clone(), S = G.city.col.S, z = A.to;
  const r = { state: st, startsAt: t0, throwAt: +P[0].toFixed(2), camHasShot: cam, bagShown: L.fly.visible, bagAbove_m: +((bag.y - z.y) * S).toFixed(1), bagToDoor_m: +(Math.hypot(bag.x - z.x, bag.z - z.z) * S).toFixed(1), camToDoor_m: +(Math.hypot(c.x - z.x, c.z - z.z) * S).toFixed(1), camClear: !G.pointBlocked(c.x, c.y, c.z) };
  G.rp.t = P[0] - 2; r.beforeThrow = [G.livReplayCam(), L.fly.visible]; G.rp.t = mid; return r; })()"""))
d = await page.evaluate("(() => { const G = __game; window.T = window.T || { t: 1e7 }; G.rp.paused = true; if (G.fx) G.fx.fade = 1; for (let i = 0; i < 3; i++) { T.t += 33; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); })()")
open('/home/claude/test/k36-replay.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
print('back', await J("""(() => { const G = __game, L = G.liv; G.stopReplay(); const a = { state: G.game.state, menu: G.game.menuKind, bagHidden: !L.fly.visible, order: !!L.order, n: L.n }; G.resumeGame(); a.resumed = G.game.state; a.liv = L.state; return a; })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
