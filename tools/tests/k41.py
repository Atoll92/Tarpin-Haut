# What the pilot reads in flight (src/39-ecran.js), in the level « marseille »: the FPV screen of the acro mode (with mode, altitude and
# speed left bottom right), the mini-map over the aerial photo and its switch, the landing camera that comes by itself in a slow
# descent near the ground and goes once landed or away. Physics stepped by hand; MODE=shots waits for real frames and takes pictures.
import json, os
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
shots = os.environ.get('MODE') == 'shots'
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(3000)
print('switches at first', await J("({ mini: [__game.settings.mini, document.getElementById('btn-mini').textContent], landing: [__game.settings.atterr, document.getElementById('btn-atterr').textContent] })"))
await page.evaluate("__game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("(() => { const G = __game; G.setAmbiance('jour'); G.setPlay('libre'); G.setCraft('quad'); G.setMode('acro'); G.startGame(); })()")
if not shots: await page.evaluate("window.RAF = window.requestAnimationFrame; window.requestAnimationFrame = () => 0")
await page.wait_for_timeout(1500)
print('acro screen', await J("""(() => { const G = __game, d = G.drone, o = document.getElementById('osd'), vis = (id) => { const e = document.querySelector(id); return !!e && getComputedStyle(e).display !== 'none'; };
  d.pos.y += 8; d.landed = false; d.grounded = false; d.airT = 1; d.thrust = 9.81; d.vel.set(1, 0, 0); G.fosdFrame(1 / 60); G.miniFrame(1 / 60);
  const cv = document.getElementById('fosd'), px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 40) n++;
  return { on: G.fosd.on, canvasShown: !cv.hidden, drawnPixels: n, timeAndGatesHidden: !vis('#osd-time') && !vis('#osd-gates'), modeAltSpeedKeptBottomRight: vis('#osd-mode') && vis('#osd-alt') && vis('#osd-spd'), oldSticksHidden: !vis('#sticks'), volt: +G.fosd.volt.toFixed(1) }; })()"""))
print('mini-map', await page.evaluate("""(async () => { const G = __game, d = G.drone, cv = document.getElementById('minimap'); for (let i = 0; i < 40 && !(G.mini.img || (G.depart.img)); i++) await new Promise((r) => setTimeout(r, 250));
  G.miniFrame(1 / 60); const g = cv.getContext('2d'), c = Math.floor(cv.width / 2), at = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data), out = { shown: !cv.hidden, photo: !!G.mini.img, size: cv.width, radius_m: Math.round(G.mini.rad), craftAtCentreIsOrange: at(c, c - 3 * (cv.width / cv.clientWidth)), cornerEmpty: at(2, 2)[3] };
  let sum = 0, n = 0; for (let k = 0; k < 40; k++) { const p = at(c + Math.round(Math.cos(k) * c * 0.55), c + Math.round(Math.sin(k) * c * 0.55)); sum += Math.abs(p[0] - 22) + Math.abs(p[1] - 36) + Math.abs(p[2] - 47); n++; } out.photoDiffersFromPlainFill = Math.round(sum / n);
  d.pos.y += 60; for (let i = 0; i < 200; i++) G.miniFrame(1 / 30); out.radiusFromHigher_m = Math.round(G.mini.rad); d.pos.y -= 60;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); G.miniFrame(1 / 60); out.afterKeyI = { on: G.settings.mini, shown: !cv.hidden, kept: localStorage.getItem('drone-bureau-minicarte') }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' })); G.miniFrame(1 / 60); out.again = !cv.hidden; return out; })()"""))
print('landing camera', await J("""(() => { const G = __game, d = G.drone, S = G.city.col.S, el = document.getElementById('atterr'), g0 = d.pos.y - G.ecranAlt(), out = {};
  const put = (alt_m, vy_ms, hs_ms, landed) => { d.state = 'fly'; d.pos.y = g0 + alt_m / S; d.vel.set(hs_ms / S, vy_ms / S, 0); d.landed = !!landed; d.grounded = !!landed; d.airT = landed ? 0 : 2; }, ask = (n = 1) => { let r; for (let i = 0; i < n; i++) r = G.atterrWanted(1 / 30); return r; };
  put(60, -2, 2); out.highUp = ask(); put(12, -2, 2); out.slowDescentAt12m = ask(); out.heightRead_m = +G.atterr.h.toFixed(1);
  put(12, 0.2, 5); out.staysWhileHovering = ask(); put(6, 0, 15); out.goneWhenFlyingFast = ask(); put(3, 0, 15); out.notForASkimAtSpeed = ask();
  put(3, 0, 1); out.lowAndSlow = ask(); put(0, 0, 0, true); out.justLanded = ask(); out.aSecondAndAHalfLater = ask(45);
  put(12, -2, 2); ask(); put(30, 3, 2); out.goneWhenClimbingAway = ask();
  G.setCraft('car'); put(3, 0, 1); out.onTheScooter = ask(); G.setCraft('quad'); G.setMode('acro');
  put(12, -2, 2); ask(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU' })); out.afterKeyU = { on: G.settings.atterr, wanted: ask(), kept: localStorage.getItem('drone-bureau-atterrissage') }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU' }));
  put(10, -2, 1); ask(); G.atterrDraw(1 / 30); const r = el.getBoundingClientRect(); out.frame = { shown: !el.hidden, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width)], height: document.getElementById('atterr-h').textContent, sink: document.getElementById('atterr-v').textContent };
  out.viewportBackToFullScreen = G.renderer.getViewport(new G.THREE.Vector4()).toArray(); out.scissorOff = !G.renderer.getScissorTest();
  return out; })()"""))
if shots:
    # real frames: the drone held in a slow descent over the start, nose along the street, then seen from behind
    await page.evaluate("""(() => { const G = __game, d = G.drone, S = G.city.col.S, g0 = d.pos.y - G.ecranAlt(); window.HOLD = setInterval(() => { d.state = 'fly'; d.pos.y = g0 + 9 / S; d.vel.set(0, -1.5 / S, 0); d.landed = false; d.grounded = false; d.airT = 2; d.quat.setFromEuler(new G.THREE.Euler(0.12, d.yaw, -0.06, 'YXZ')); }, 5); })()""")
    for name in ['a', 'b']:
        await page.wait_for_timeout(14000); await page.screenshot(path='/home/claude/test/k41-%s.png' % name)
        if name == 'a': await page.evaluate("__game.setMode('assist'); __game.toggleCam()")
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
