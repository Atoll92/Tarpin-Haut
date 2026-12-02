# The radio side of « Pilote Pro » (game-src/46-radio.js, 38-pro.js) with made-up devices: the page of settings and its new cards,
# the calibration of the travels on a radio whose sticks do not reach ±1 and rest off centre, the switches wizard (arm on a button,
# turtle on an axis), the device chosen when several are plugged in (the one that moves), an EdgeTX joystick read AETR by itself,
# a DJI RC-N1 over a fake serial port (DUML packets both ways), the USB diagnostic without WebHID.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html'); await page.wait_for_timeout(2500)
# two devices: a 3D mouse that sits still at index 0, and the radio at index 1 (sticks short of ±1: 0.8 at the ends, roll resting at +0.1)
await page.evaluate("""window.MOUSE3D = { id: 'SpaceMouse (Vendor: 256f Product: c635)', index: 0, connected: true, mapping: '', axes: [0, 0, 0, 0, 0, 0], buttons: [{ pressed: false, value: 0 }] };
  window.FAKE = { id: 'EdgeTX RadioMaster Boxer Joystick (Vendor: 1209 Product: 4f54)', index: 1, connected: true, mapping: '', axes: [0.1, 0, -0.8, 0, -1, 0, 0, 0], buttons: Array.from({ length: 24 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [MOUSE3D, FAKE];""")
await page.evaluate("for (const g of [MOUSE3D, FAKE]) { const e = new Event('gamepadconnected'); e.gamepad = g; window.dispatchEvent(e); }"); await page.wait_for_timeout(3600)
print('plugged', await J("({ radio: __game.pro.cfg.radio, toast: document.getElementById('toast').textContent })"))
await page.evaluate("FAKE.axes[3] = 0.5"); await page.evaluate("__game.readInput(1/60)"); await page.evaluate("FAKE.axes[3] = 0"); await page.evaluate("__game.readInput(1/60)")
print('the one that moved', await J("__game.proPad().id"))
await page.evaluate("document.getElementById('btn-pro').click()"); await page.wait_for_timeout(500)
print('cards', await J("[...document.querySelectorAll('#pro-body .pro-card h3')].map((h) => h.textContent)"))
print('quad card', await J("document.querySelector('#pro-body .pro-card:nth-child(2) .pro-note').textContent"))
# calibration: five seconds round the corners (ends at ±0.8), then let go (roll rests at +0.1, gas at the bottom)
await page.evaluate("[...document.querySelectorAll('#pro-body button')].find((b) => b.textContent.startsWith('Calibrer')).click()")
for k in range(10):
    await page.evaluate("const s = %d; FAKE.axes[0] = [0.8, -0.8][s %% 2]; FAKE.axes[1] = [-0.8, 0.8][(s >> 1) %% 2]; FAKE.axes[2] = [0.8, -0.8][s %% 2]; FAKE.axes[3] = [-0.8, 0.8][(s >> 1) %% 2];" % k); await page.wait_for_timeout(420)
step = await J("document.querySelector('.pro-step').textContent")
await page.evaluate("FAKE.axes[0] = 0.1; FAKE.axes[1] = 0; FAKE.axes[2] = -0.8; FAKE.axes[3] = 0"); await page.wait_for_timeout(2600)
print('calibrated', step, '|', await J("(() => { const G = __game; const m = G.pro.cfg.map, r0 = G.proRadio(FAKE); FAKE.axes[0] = 0.8; FAKE.axes[2] = 0.8; const r1 = G.proRadio(FAKE); FAKE.axes[0] = 0.1; FAKE.axes[2] = -0.8; return { radio: G.pro.cfg.radio, roll: m.roll, rollAtRest: r0.roll, rollAtEnd: r1.roll, thrBottom: r0.thr, thrTop: r1.thr }; })()"))
# switches: button 7 for arming, then axis 5 jumps for turtle
await page.evaluate("[...document.querySelectorAll('#pro-body button')].find((b) => b.textContent.startsWith('Interrupteurs')).click()"); await page.wait_for_timeout(300)
s1 = await J("document.querySelector('.pro-step').textContent")
await page.evaluate("FAKE.buttons[7] = { pressed: true, value: 1 }"); await page.wait_for_timeout(400)
await page.evaluate("FAKE.axes[5] = 1"); await page.wait_for_timeout(400)
print('switches', s1, '|', await J("({ sw: __game.pro.cfg.sw, armOn: __game.radioSw('arm'), turtleOn: __game.radioSw('turtle') })"))
await page.evaluate("FAKE.buttons[7] = { pressed: false, value: 0 }; FAKE.axes[5] = 0"); print('switches back', await J("({ arm: __game.radioSw('arm'), turtle: __game.radioSw('turtle'), line: __game.radioSwLine() })"))
await page.wait_for_timeout(300); await page.set_viewport_size({'width': 1280, 'height': 1500}); await page.wait_for_timeout(300); await page.screenshot(path='/home/claude/test/k53-page.png'); await page.set_viewport_size({'width': 1280, 'height': 720})
print('dead band, invert', await J("(() => { const G = __game, C = G.pro.cfg; C.dead = 0.1; FAKE.axes[3] = 0.05; const a = G.proRadio(FAKE).yaw; FAKE.axes[3] = 0.8; const b = G.proRadio(FAKE).yaw; C.inv.yaw = 1; const c = G.proRadio(FAKE).yaw; C.inv.yaw = 0; C.dead = 0.02; FAKE.axes[3] = 0; return { yawInsideBand: a, yawFull: +b.toFixed(2), yawInverted: +c.toFixed(2) }; })()"))
# no WebHID in this browser? (headless Chromium has it: then say it was not asked, as a refusal of the chooser)
await page.evaluate("Object.defineProperty(navigator, 'hid', { value: undefined, configurable: true })")
await page.evaluate("[...document.querySelectorAll('#pro-body button')].find((b) => b.textContent.startsWith('Diagnostic')).click()"); await page.wait_for_timeout(300)
print('diagnostic', (await J("document.querySelector('#pro-body .pro-live:not([hidden]):last-of-type') && [...document.querySelectorAll('#pro-body .pro-live')].map((p) => p.textContent).filter((t) => t.startsWith('Diagnostic'))[0]"))[:160])
# a DJI RC-N1 over a fake serial port: it answers each « channel values » request with a 38-byte packet
await page.evaluate("""(() => { const sent = window.SENT = [], q = []; let wake = null; const stick = window.DJI = { rh: 1024, rv: 1024, lv: 1024, lh: 1024 };
  const answer = () => { const p = new Uint8Array(38); p[0] = 0x55; p[1] = 38; p[2] = 0x04; const put = (o, v) => { p[o] = v & 0xff; p[o + 1] = v >> 8; }; put(13, stick.rh); put(16, stick.rv); put(19, stick.lv); put(22, stick.lh); put(25, 1024); return p; };
  const port = { open: async () => {}, close: async () => {}, writable: { getWriter: () => ({ write: async (b) => { sent.push(Array.from(b)); if (b[10] === 0x01) { q.push(answer()); if (wake) { const w = wake; wake = null; w(); } } }, releaseLock() {} }) },
    readable: { getReader: () => ({ read: async () => { while (!q.length) await new Promise((r) => { wake = r; }); const a = q.shift(), b = q.length ? q.shift() : new Uint8Array(0); const m = new Uint8Array(a.length + b.length); m.set(a); m.set(b, a.length); return { value: m.subarray(0, 7).length ? m : m, done: false }; }, cancel() {}, releaseLock() {} }) } };
  Object.defineProperty(navigator, 'serial', { value: { requestPort: async (o) => { window.FILTER = o; return port; } }, configurable: true }); })()""")
await page.evaluate("[...document.querySelectorAll('#pro-body button')].find((b) => b.textContent.startsWith('DJI')).click()"); await page.wait_for_timeout(600)
await page.evaluate("Object.assign(DJI, { rh: 1684, rv: 364, lv: 1684, lh: 1024 })"); await page.wait_for_timeout(400)
print('DJI serial', await J("""(() => { const G = __game, P = G.radioExtra()[0]; return { filter: FILTER, first: SENT[0].map((b) => b.toString(16).padStart(2, '0')).join(' '), request: SENT[1].map((b) => b.toString(16).padStart(2, '0')).join(' '), sentPerSecondish: SENT.length, pad: P && P.id, axes: P && P.axes.slice(0, 4).map((v) => +v.toFixed(2)), radio: G.pro.cfg.radio, spring: G.pro.cfg.spring, dev: G.pro.cfg.dev, chosen: G.proPad().id, read: G.proRadio(G.proPad()) }; })()"""))
await page.evaluate("[...document.querySelectorAll('#pro-body button')].find((b) => b.textContent.startsWith('DJI')).click()"); await page.wait_for_timeout(300)
print('DJI off', await J("({ extra: __game.radioExtra().length, toast: document.getElementById('toast').textContent })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
