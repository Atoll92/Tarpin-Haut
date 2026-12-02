# What the acro pilot sees (game-src/45-acro.js, 39-ecran.js): the same FPV view over « marseille » through the three lenses, the analogue
# (DVR) picture, the FPV screen with the pack's voltage, current and mAh, and « DÉSARMÉ » when the arm switch is off.
# Pictures in /home/claude/test/k54-<name>.png. GL=gpu for the real post-processing (the software renderer has no lens pass).
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(2500)
await page.evaluate("window.FAKE = { id: 'Radio de test (Vendor: 1209 Product: 4f54)', index: 0, connected: true, mapping: '', axes: [0, 0, -1, 0, 0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [FAKE];")
await page.evaluate("__game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("""(() => { const G = __game; G.setAmbiance('jour'); G.pro.cfg.radio = 'aetr'; G.setPlay('libre'); G.setCraft('quad'); G.setMode('acro'); G.startGame(); if (G.settings.cam !== 'fpv') G.toggleCam(); })()""")
await page.wait_for_timeout(3000)
await page.evaluate("""(() => { const G = __game, d = G.drone; window.requestAnimationFrame = () => 0; window.T = performance.now(); window.HY = d.pos.y + 9; window.SX = d.pos.x; window.SZ = d.pos.z; window.SYAW = d.yaw;
  window.POSE = (pitchDeg, rollDeg) => { d.state = 'fly'; d.landed = false; d.grounded = false; d.airT = 1; d.pos.set(SX, HY, SZ); d.vel.set(0, 0, 0); d.pr = d.rr = d.yawRate = 0; d.quat.setFromEuler(new G.THREE.Euler(pitchDeg * Math.PI / 180, SYAW, rollDeg * Math.PI / 180, 'YXZ')); G.proPidReset(); };
  window.DRAW = (n) => { FAKE.axes = [0, 0, G.acroHover() * 2 - 1, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { T += 16.7; G.frame(T); } }; })()""")
shots = [('fpv', "{ lens: 'fpv', look: 'hd' }", 0, 0), ('rect', "{ lens: 'rect', look: 'hd' }", 0, 0), ('fish', "{ lens: 'fish', look: 'hd' }", 0, 0), ('dvr', "{ lens: 'fpv', look: 'dvr' }", 0, 0), ('banked', "{ lens: 'fpv', look: 'hd' }", -12, -35)]
for name, cfg, p, r in shots:
    await page.evaluate("Object.assign(__game.pro.cfg, %s); POSE(%d, %d); DRAW(8)" % (cfg, p, r))
    await page.screenshot(path='/home/claude/test/k54-%s.png' % name)
    print(name, await J("({ fov: +__game.camera.fov.toFixed(1), uK: +__game.fx?.lens?.uniforms?.uK?.value?.toFixed?.(2), dvr: !!document.getElementById('acro-dvr') && !document.getElementById('acro-dvr').hidden, osd: getComputedStyle(document.getElementById('fosd')).display })"))
# a pack half used, the current of a punch, and the arm switch off: « DÉSARMÉ »
await page.evaluate("Object.assign(__game.pro.cfg, { lens: 'fpv', look: 'hd' }); __game.acro.mah = 640; __game.acro.soc = 1 - 640 / 1300; POSE(0, 0); FAKE.axes = [0, 0, 1, 0, 0, 0, 0, 0]; for (let i = 0; i < 20; i++) { T += 16.7; __game.frame(T); }")
await page.screenshot(path='/home/claude/test/k54-punch.png'); print('punch', await J("({ volts: +__game.acro.volt.toFixed(1), amps: Math.round(__game.acro.amp), mah: Math.round(__game.acro.mah) })"))
await page.evaluate("__game.pro.cfg.sw.arm = { t: 'b', i: 4, on: 1, off: 0 }; POSE(0, 0); for (let i = 0; i < 6; i++) { T += 16.7; __game.frame(T); }")
await page.screenshot(path='/home/claude/test/k54-desarme.png'); print('disarmed', await J("({ armed: __game.acro.armed })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
