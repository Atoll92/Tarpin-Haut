# « Pilote Pro » (src/38-pro.js): hidden without ?pro=1; with it, the page of flight settings, the rates (Betaflight's formula and the
# « Actual » one), the throttle curve, a radio read through a preset and through the hand assignment (a made-up joystick stands for the
# radio: once with a gas stick that stays put, once with one that springs back to the middle), the word said when a radio is plugged in,
# and the acro mode flown through its rate loop by hand-stepped physics in the level « marseille ».
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html'); await page.wait_for_timeout(3000)
print('without ?pro=1', await J("({ on: __game.pro.on, button: !document.getElementById('btn-pro').hidden, acroButton: !document.getElementById('mode-acro').hidden, acroRefused: (__game.setMode('acro'), __game.settings.mode), pageStaysShut: (__game.proOpen(), document.getElementById('proset').hidden) })"))
await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(3000)
await page.evaluate("document.getElementById('btn-pro').click()"); await page.wait_for_timeout(400)
print('with ?pro=1', await J("({ on: __game.pro.on, button: !document.getElementById('btn-pro').hidden, acroButton: !document.getElementById('mode-acro').hidden, pageOpen: !document.getElementById('proset').hidden, cards: [...document.querySelectorAll('#pro-body .pro-card h3')].map((h) => h.textContent), topSpeeds: [...document.querySelectorAll('#pro-body .pro-grid.g5 output')].map((o) => o.textContent), pid: [...document.querySelectorAll('#pro-body .pro-grid.g4 input')].slice(0, 9).map((i) => +i.value) })"))
print('rates', await J("({ bfFull: +__game.proBf(1, [1.15, 0.7, 0]).toFixed(1), bfHalf: +__game.proBf(0.5, [1.15, 0.7, 0]).toFixed(1), bfHalfLeft: +__game.proBf(-0.5, [1.15, 0.7, 0]).toFixed(1), bfExpoHalf: +__game.proBf(0.5, [1, 0.7, 0.5]).toFixed(1), actualFull: __game.proActual(1, [70, 670, 0]), actualHalf: __game.proActual(0.5, [70, 670, 0]), usedByTheGame: +__game.proRate(1, 'roll').toFixed(1) })"))
print('gas curve', await J("(() => { const G = __game, C = G.pro.cfg, a = [0, 0.25, 0.5, 0.75, 1].map((t) => +G.proThr(t).toFixed(3)); C.thr = [10, 90, 40, 60]; const b = [0, 0.25, 0.4, 0.75, 1].map((t) => +G.proThr(t).toFixed(3)); C.thr = [0, 100, 50, 0]; return { linear: a, start10end90mid40expo60: b }; })()"))
# typing in the table changes the rate and the top speed shown; a set of rates is kept by name and comes back
print('table', await J("""(() => { const G = __game, q = (s) => document.querySelectorAll(s), i = q('#pro-body .pro-grid.g5 input')[1]; i.value = '0.8'; i.dispatchEvent(new Event('input', { bubbles: true }));
  const out = { rollRate: G.pro.cfg.bf.roll[1], rollTop: q('#pro-body .pro-grid.g5 output')[0].textContent, kept: JSON.parse(localStorage.getItem('drone-bureau-pro-reglages')).bf.roll[1] };
  document.querySelector('.pro-card input[type=text]').value = 'Mes rates'; [...q('.pro-card button')].find((b) => b.textContent.startsWith('Sauvegarder')).click(); out.profile = Object.keys(G.pro.profs);
  const sel = document.getElementById('pro-prof'); sel.value = 'b:defaut'; [...q('.pro-card button')].find((b) => b.textContent.startsWith('Appliquer')).click(); out.backToDefault = G.pro.cfg.bf.roll[1];
  sel.value = 'u:Mes rates'; [...q('.pro-card button')].find((b) => b.textContent.startsWith('Appliquer')).click(); out.mineAgain = G.pro.cfg.bf.roll[1];
  [...q('#pro-foot button')].find((b) => b.textContent.startsWith('Param')).click(); out.afterReset = G.pro.cfg.bf.roll[1]; return out; })()"""))
# a made-up radio: 8 axes, not the standard layout
await page.evaluate("window.FAKE = { id: 'Radio de test (Vendor: 1209 Product: 4f54)', index: 0, connected: true, mapping: '', axes: [0, 0, -1, 0, 0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [FAKE];")
await page.evaluate("const e = new Event('gamepadconnected'); e.gamepad = FAKE; window.dispatchEvent(e)"); await page.wait_for_timeout(300)
print('plugged in', await page.evaluate("document.getElementById('toast').textContent"), '|', (await page.evaluate("document.querySelector('.pro-live').textContent"))[:150])
print('preset AETR', await J("""(() => { const G = __game; G.pro.cfg.radio = 'aetr'; G.setCraft('quad'); G.setMode('acro'); FAKE.axes = [0.5, 0.8, -1, -0.25, 0, 0, 0, 0]; G.readInput(1 / 60); const a = { roll: G.input.roll, pitch: G.input.pitch, yaw: G.input.yaw, thr: G.pro.thr, radio: G.pro.radio };
  FAKE.axes = [0, 0, 0.2, 0, 0, 0, 0, 0]; G.readInput(1 / 60); a.thr60 = G.pro.thr; return a; })()"""))
# the assignment by hand, on a radio wired otherwise: gas on axis 3 (upside down), yaw on 0 (right = -1), pitch on 4, roll on 1
async def assign(gasMoves, others):
    await page.evaluate("window.requestAnimationFrame = () => 0; __game.pro.cfg.radio = 'pad'; __game.pro.cfg.map = null; __game.proWizard()")
    for v in gasMoves: await page.wait_for_timeout(350); await page.evaluate("FAKE.axes[3] = %s" % v)
    await page.wait_for_timeout(2400)
    for axis, target in others:
        await page.wait_for_timeout(300); await page.evaluate("FAKE.axes[%d] = %s" % (axis, target)); await page.wait_for_timeout(900); await page.evaluate("FAKE.axes[%d] = 0" % axis); await page.wait_for_timeout(1500)
await page.evaluate("FAKE.axes = [0, 0, 0, 1, 0, 0, 0, 0]")
await assign([-1], [(0, -1), (4, 0.9), (1, 1)])
print('assigned, gas stick that stays put', await J("({ radio: __game.pro.cfg.radio, map: __game.pro.cfg.map, dev: __game.pro.cfg.dev, wizardOver: !__game.pro.wiz, kept: !!JSON.parse(localStorage.getItem('drone-bureau-pro-reglages')).map })"))
print('read back', await J("(() => { const G = __game; FAKE.axes = [-0.5, 1, 0, 0, 0.45, 0, 0, 0]; const r = G.proRadio(FAKE); return { thr_mid: +r.thr.toFixed(2), yawRight: +r.yaw.toFixed(2), pitchFwd: +r.pitch.toFixed(2), rollRight: +r.roll.toFixed(2) }; })()"))
await page.evaluate("FAKE.axes = [0, 0, 0, 0, 0, 0, 0, 0]")
await assign([0.6, 1, 0.5, -0.5, -1], [(0, -1), (4, 0.9), (1, 1)])      # sprung gas stick: from the middle down to the bottom, then up to the top (here the top is -1) and held
print('assigned, gas stick that springs back', await J("(() => { const G = __game, m = G.pro.cfg.map; FAKE.axes = [0, 0, 0, -1, 0, 0, 0, 0]; const top = G.proRadio(FAKE).thr; FAKE.axes[3] = 0; const mid = G.proRadio(FAKE).thr; FAKE.axes[3] = 1; return { gas: m && m.thr, top, mid, bottom: G.proRadio(FAKE).thr, wizardOver: !G.pro.wiz }; })()"))
await page.wait_for_timeout(300); print('live line', (await page.evaluate("document.querySelector('.pro-live').textContent"))[:230])
await page.set_viewport_size({'width': 1280, 'height': 1250}); await page.wait_for_timeout(300); await page.screenshot(path='/home/claude/test/k38-page.png'); await page.set_viewport_size({'width': 1280, 'height': 720})
print('escape shuts the page, not the menu', await J("(() => { document.querySelector('#pro-foot button').focus(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); return { page: document.getElementById('proset').hidden, menu: !document.getElementById('menu').hidden, state: __game.game.state }; })()"))
# acro in the open air
await page.evaluate("__game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
print('acro', await J("""(() => { const G = __game, d = G.drone, C = G.pro.cfg; G.setAmbiance('jour'); C.radio = 'aetr'; C.wash = 0; G.setPlay('libre'); G.setCraft('quad'); G.setMode('acro'); G.startGame(); window.requestAnimationFrame = () => 0;
  const step = (sec, axes) => { FAKE.axes = axes; for (let i = 0; i < Math.round(sec * 120); i++) { G.readInput(1 / 120); G.updateDrone(1 / 120); } }, gasFor = (share) => ((share - C.idle) / (1 - C.idle)) * 2 - 1, hover = gasFor(1 / C.twr), up = () => +new d.pos.constructor(0, 1, 0).applyQuaternion(d.quat).y.toFixed(3), dps = (v) => Math.round(v * 180 / Math.PI);
  const y0 = d.pos.y + 40, fresh = () => { d.pos.y = y0; d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.grounded = false; d.airT = 1; d.quat.set(0, 0, 0, 1); d.pr = d.rr = d.yawRate = 0; d.thrust = 9.81; for (const a of ['roll', 'pitch', 'yaw']) G.pro.pid.i[a] = G.pro.pid.m[a] = G.pro.pid.n[a] = G.pro.pid.lp[a] = 0; }; fresh();
  step(1, [0, 0, hover, 0, 0, 0, 0, 0]); const out = { mode: G.settings.mode, hoverVy: +d.vel.y.toFixed(2), upAtHover: up() };
  step(0.05, [1, 0, hover, 0, 0, 0, 0, 0]); out.rollRateAfter50ms = dps(-d.rr); step(0.15, [1, 0, hover, 0, 0, 0, 0, 0]); out.rollRateAfter200ms = dps(-d.rr); step(0.1, [1, 0, hover, 0, 0, 0, 0, 0]); out.upAfter300msOfFullRoll = up();     // 767 deg/s once the motors have caught up: past upside down
  step(1, [0, 0, hover, 0, 0, 0, 0, 0]); out.rateAfterRelease = dps(Math.abs(d.rr)); out.upKeptAfterRelease = up(); out.selfLevelled = up() > 0.99;
  fresh(); step(0.5, [0, 0, hover, 1, 0, 0, 0, 0]); out.yawRateAfterHalfSecond = dps(Math.abs(d.yawRate)); step(0.6, [0, 0, hover, 0, 0, 0, 0, 0]);
  // the loop: a soft P is late, a high P without D rings
  const lag = (g) => { C.pid.roll = g; fresh(); step(0.3, [0, 0, hover, 0, 0, 0, 0, 0]); FAKE.axes = [0.2, 0, hover, 0, 0, 0, 0, 0]; const want = G.proRate(0.2, 'roll') * Math.PI / 180; let t63 = null, peak = 0; for (let i = 0; i < 60; i++) { G.readInput(1 / 120); G.updateDrone(1 / 120); const w = -d.rr; if (t63 === null && w >= 0.63 * want) t63 = Math.round((i + 1) * 1000 / 120); peak = Math.max(peak, w); } return { ms63: t63, overshootPct: Math.round((peak / want - 1) * 100) }; };
  out.loopDefault = lag([58, 50, 22]); out.loopSoft = lag([20, 50, 22]); out.loopRinging = lag([150, 50, 0]); C.pid.roll = [58, 50, 22];
  // the wash of her own propellers in a fast descent shakes her; none with the setting at zero
  const shake = (wash) => { C.wash = wash; fresh(); d.vel.set(0, -3, 0); let m = 0; FAKE.axes = [0, 0, hover, 0, 0, 0, 0, 0]; for (let i = 0; i < 120; i++) { G.readInput(1 / 120); d.vel.y = -3; d.pos.y = y0; G.updateDrone(1 / 120); m = Math.max(m, Math.abs(d.rr), Math.abs(d.pr)); } return +(m * 180 / Math.PI).toFixed(1); };
  out.washShake_dps = shake(1); out.noWashShake_dps = shake(0);
  fresh(); step(0.5, [0, 0, 1, 0, 0, 0, 0, 0]); out.fullGasClimb = +d.vel.y.toFixed(1); step(0.5, [0, 0, -1, 0, 0, 0, 0, 0]); out.thrustAtZeroGasInTheAir_shareOfFull = +(d.thrust / (9.81 * C.twr)).toFixed(3);
  out.tiltDeg = +(2 * Math.acos(G.pro.tiltQ.w) * 180 / Math.PI).toFixed(1);
  G.setMode('manual'); fresh(); d.pitch = d.roll = 0; C.radio = 'pad'; FAKE.mapping = 'standard'; FAKE.axes = [0, 0, 1, 0, 0, 0, 0, 0]; for (let i = 0; i < 120; i++) { G.readInput(1 / 120); G.updateDrone(1 / 120); } out.manualLeanAtFullStick_deg = +(Math.abs(d.roll) * 180 / Math.PI).toFixed(1); return out; })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
