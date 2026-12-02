# The acro model of « Pilote Pro » (game-src/45-acro.js) measured like a real quad on a bench and in the air, for its three presets:
# hover throttle and how still she hangs there, the roll step to 767 deg/s (time to 63 % and 90 %, overshoot), a full flip, the yaw step,
# the punch-out (climb speed after 1, 2, 3 s), top speed level-ish at full throttle, air mode at zero throttle, the vortex ring's shake,
# the pack's sag, knocks (bounce, tumble, break), turtle, and what a game tick of the 480 Hz loop costs. Flown in « marseille » (1:4)
# at real scale, with a made-up radio read AETR (its gas stick stays where it is put).
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(2500)
await page.evaluate("window.FAKE = { id: 'Radio de test (Vendor: 1209 Product: 4f54)', index: 0, connected: true, mapping: '', axes: [0, 0, -1, 0, 0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [FAKE];")
await page.evaluate("__game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("""(() => { const G = __game; G.setAmbiance('jour'); G.pro.cfg.radio = 'aetr'; G.setPlay('libre'); G.setCraft('quad'); G.setMode('acro'); G.startGame(); window.requestAnimationFrame = () => 0;
  window.K = {}; const d = G.drone, C = G.pro.cfg, A = G.acro, H = 1 / 120;
  K.step = (sec, ax, each) => { FAKE.axes = ax.concat([0, 0, 0, 0]).slice(0, 8); for (let i = 0; i < Math.round(sec * 120); i++) { G.readInput(H); G.updateDrone(H); if (each) each(i); } };
  K.gas = (thr) => thr * 2 - 1;                                                     // linear curve: stick share = throttle
  K.y0 = d.pos.y + 60;
  K.fresh = (q) => { if (q) { C.quad = q; C.twr = G.ACRO.QUADS[q].twr; } G.acroNewPack(); d.pos.y = K.y0; d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.grounded = false; d.airT = 1; d.quat.set(0, 0, 0, 1); d.pr = d.rr = d.yawRate = 0; d.thrust = 9.81; G.proPidReset();
    const h = G.acroHover(), c = C.idle + (1 - C.idle) * h; A.r.fill(c * (1.15 - 0.15 * c)); A.armed = true; };
  K.u = () => G.acroU(); K.up = () => +new d.pos.constructor(0, 1, 0).applyQuaternion(d.quat).y.toFixed(3); K.dps = (v) => Math.round(v * 180 / Math.PI);
})()""")
for q in ['5', '3', '65']:
    r = await J("""(() => { const G = __game, d = G.drone, C = G.pro.cfg, A = G.acro, q = '%s'; K.fresh(q); const out = { quad: G.ACRO.QUADS[q].name, twr: C.twr, hoverThrottlePct: Math.round(G.acroHover() * 100), scale_m_per_unit: K.u() };
  const hv = K.gas(G.acroHover()); K.step(2, [0, 0, hv, 0]); out.hover_vy_after2s = +(d.vel.y * K.u()).toFixed(2); out.hover_up = K.up();
  // roll step: full right roll from hover
  K.fresh(); K.step(0.3, [0, 0, hv, 0]); const want = G.proRate(1, 'roll'); let t63 = null, t90 = null, peak = 0, ang = 0, tFlip = null;
  K.step(0.6, [1, 0, hv, 0], (i) => { const w = -d.rr * 180 / Math.PI; ang += w / 120; if (t63 === null && w >= 0.63 * want) t63 = Math.round((i + 1) * 1000 / 120); if (t90 === null && w >= 0.9 * want) t90 = Math.round((i + 1) * 1000 / 120); peak = Math.max(peak, w); if (tFlip === null && ang >= 360) tFlip = Math.round((i + 1) * 1000 / 120); });
  out.roll = { want: Math.round(want), ms63: t63, ms90: t90, peak: Math.round(peak), overshootPct: Math.round((peak / want - 1) * 100), flip360_ms: tFlip, after600ms: Math.round(-d.rr * 180 / Math.PI) };
  K.step(0.6, [0, 0, hv, 0]); out.roll.rateAfterRelease = Math.round(Math.abs(d.rr * 180 / Math.PI)); out.roll.keptAttitude_upY = K.up();
  // yaw step
  K.fresh(); K.step(0.3, [0, 0, hv, 0]); let y63 = null; const yw = G.proRate(1, 'yaw'); K.step(0.6, [0, 0, hv, 1], (i) => { const w = -d.yawRate * 180 / Math.PI; if (y63 === null && w >= 0.63 * yw) y63 = Math.round((i + 1) * 1000 / 120); });
  out.yaw = { want: Math.round(yw), ms63: y63, after600ms: Math.round(-d.yawRate * 180 / Math.PI) };
  // punch-out: full throttle from hover, level
  K.fresh(); const h0 = d.pos.y, vs = []; K.step(3, [0, 0, 1, 0], (i) => { if ((i + 1) %% 120 === 0) vs.push(+(d.vel.y * K.u()).toFixed(1)); }); out.punch = { climb_mps_at_1_2_3s: vs, metres_in_3s: Math.round((d.pos.y - h0) * K.u()), amps: Math.round(A.amp), volts: +A.volt.toFixed(1) };
  // forward flight: pitched 55 deg nose down at full throttle for 6 s (sticks centred: acro holds the attitude)
  K.fresh(); d.quat.setFromAxisAngle(new d.pos.constructor(1, 0, 0), -55 * Math.PI / 180); let top = 0; K.step(5, [0, 0, 1, 0], () => { top = Math.max(top, Math.hypot(d.vel.x, d.vel.z)); d.pos.y = Math.max(d.pos.y, K.y0); }); out.forward55_fullThrottle = { topKmh: Math.round(top * K.u() * 3.6), vy: +(d.vel.y * K.u()).toFixed(1) };
  K.fresh(); d.quat.setFromAxisAngle(new d.pos.constructor(1, 0, 0), -75 * Math.PI / 180); top = 0; K.step(5, [0, 0, 1, 0], () => { top = Math.max(top, Math.hypot(d.vel.x, d.vel.z)); d.pos.y = Math.max(d.pos.y, K.y0); }); out.forward75_fullThrottle = { topKmh: Math.round(top * K.u() * 3.6), vy: +(d.vel.y * K.u()).toFixed(1) };
  // air mode: zero throttle, full roll for 0.4 s
  const zero = (air) => { C.air = air; K.fresh(); let t = null; K.step(0.4, [1, 0, -1, 0], (i) => { if (t === null && -d.rr * 180 / Math.PI > 0.9 * want) t = Math.round((i + 1) * 1000 / 120); }); C.air = 1; return { ms90: t }; }; out.zeroThrottleRoll_dps = { airmode: zero(1), noAirmode: zero(0) };
  // a whole pack at full throttle, climbing (thrust and voltage fall)
  K.fresh(); const T0 = []; K.step(0.2, [0, 0, 1, 0]); T0.push(+(d.thrust / 9.81).toFixed(2), +A.volt.toFixed(1)); K.step(60, [0, 0, 1, 0], (i) => { if (i %% 240 === 0) { d.pos.y = K.y0; d.vel.set(0, 0, 0); } }); out.pack = { fresh_twr_volts: T0, after60s_twr_volts_mah: [+(d.thrust / 9.81).toFixed(2), +A.volt.toFixed(1), Math.round(A.mah)] };
  return out; })()""" % q)
    print('quad', json.dumps(r, ensure_ascii=False))
# the vortex ring: sinking at the speed of her own downwash with the gas at hover
print('wash', await J("""(() => { const G = __game, d = G.drone, C = G.pro.cfg; const shake = (w, sink) => { C.wash = w; K.fresh('5'); const hv = K.gas(G.acroHover()); let m = 0; K.step(1.2, [0, 0, hv, 0], (i) => { d.vel.y = -sink / K.u(); d.pos.y = K.y0; m = Math.max(m, Math.abs(d.rr), Math.abs(d.pr)); }); return { peak_dps: Math.round(m * 180 / Math.PI), washShare: +G.acro.washS.toFixed(2) }; };
  const r = { sink7: shake(1, 7), sink7_off: shake(0, 7), sink2: shake(1, 2), sink20: shake(1, 20) }; C.wash = 1; return r; })()"""))
# knocks against the ground, at real scale: light ones bounce, a prop strike tumbles, a hard one breaks her (default 11 m/s)
print('knocks', await J("""(() => { const G = __game, d = G.drone; const n = new d.pos.constructor(0, 1, 0), out = {};
  for (const v of [1, 3, 6, 9, 14]) { K.fresh('5'); d.vel.set(2 / K.u(), -v / K.u(), 0); G.acroHit(n, d.vel.dot(n)); out[v + ' m/s'] = { state: d.state, bounce_mps: +(d.vel.y * K.u()).toFixed(2), slide_mps: +(d.vel.x * K.u()).toFixed(2), spin_dps: Math.round(Math.hypot(d.pr, d.rr, d.yawRate) * 180 / Math.PI) }; d.state = 'fly'; }
  return out; })()"""))
# turtle: landed on her back, armed, roll stick: she rolls over onto her feet
print('turtle', await J("""(() => { const G = __game, d = G.drone; K.fresh('5'); K.step(0.1, [0, 0, -1, 0]); d.quat.setFromAxisAngle(new d.pos.constructor(0, 0, 1), Math.PI); d.landed = true; d.grounded = true; d.vel.set(0, 0, 0);
  const before = K.up(); let t = null; K.step(3, [1, 0, -1, 0], (i) => { d.landed = true; if (t === null && K.up() > 0.5) t = Math.round((i + 1) * 1000 / 120); }); return { upBefore: before, upAfter: K.up(), ms: t, turtleFlag: G.acro.turtle }; })()"""))
# the arm switch: button 4; refused with the gas up, granted with it down
print('arm switch', await J("""(() => { const G = __game, d = G.drone, C = G.pro.cfg, A = G.acro; C.sw.arm = { t: 'b', i: 4, on: 1, off: 0 }; K.fresh('5'); const out = {};
  FAKE.buttons[4] = { pressed: false, value: 0 }; K.step(0.1, [0, 0, 0.2, 0]); out.off = { armed: A.armed, line: G.radioSwLine() };
  FAKE.buttons[4] = { pressed: true, value: 1 }; K.step(0.1, [0, 0, 0.2, 0]); out.onWithGasUp = { armed: A.armed, refused: A.block };
  K.step(0.1, [0, 0, -1, 0]); out.gasDown = { armed: A.armed }; FAKE.buttons[4] = { pressed: false, value: 0 }; K.step(0.5, [0, 0, -1, 0]); out.disarmedInAir_vy = +(d.vel.y * K.u()).toFixed(1); C.sw.arm = null; G.proSave && 0; return out; })()"""))
# what a game tick costs (1/120 s of flight = four steps of the quad, plus the collision of updateDrone), and the model alone
print('cost', await J("""(() => { const G = __game, d = G.drone; K.fresh('5'); const hv = K.gas(G.acroHover()); FAKE.axes = [0.3, 0.2, hv, 0.1, 0, 0, 0, 0]; G.readInput(1 / 120);
  let t = performance.now(); for (let i = 0; i < 4000; i++) { if (i % 200 === 0) { d.pos.y = K.y0; d.vel.set(0, 0, 0); } G.acroFly(1 / 120); } const model = (performance.now() - t) / 4000;
  K.fresh(); t = performance.now(); for (let i = 0; i < 2000; i++) { if (i % 200 === 0) { d.pos.y = K.y0; d.vel.set(0, 0, 0); } G.updateDrone(1 / 120); } const tick = (performance.now() - t) / 2000;
  return { model_ms_per_tick: +model.toFixed(4), updateDrone_ms_per_tick: +tick.toFixed(4), ms_per_frame_at_60fps: +(2 * tick).toFixed(3) }; })()"""))
# the loop's gains do what they say: roll step to 20 % stick (110 deg/s) with the default tune, a soft P, a high P without D; drawn as a plot
print('gains', await J("""(() => { const G = __game, d = G.drone, C = G.pro.cfg; window.PLOT = {}; const run = (name, g) => { C.pid.roll = g; K.fresh('5'); const hv = K.gas(G.acroHover()); K.step(0.2, [0, 0, hv, 0]); const want = G.proRate((0.4 - C.dead) / (1 - C.dead), 'roll'), tr = []; let t63 = null, peak = 0;
    K.step(0.25, [0.4, 0, hv, 0], (i) => { const w = -d.rr * 180 / Math.PI; tr.push([+(w).toFixed(1), +G.acro.r[1].toFixed(3), +G.acro.r[2].toFixed(3)]); if (t63 === null && w >= 0.63 * want) t63 = Math.round((i + 1) * 1000 / 120); peak = Math.max(peak, w); }); PLOT[name] = { want, tr }; return { ms63: t63, overshootPct: Math.round((peak / want - 1) * 100) }; };
  const r = { 'default 58/50/22': run('défaut P58 I50 D22', [58, 50, 22]), 'soft P20': run('P20 (mou)', [20, 50, 22]), 'P150 D0': run('P150 D0 (vibre)', [150, 50, 0]) }; C.pid.roll = [58, 50, 22]; return r; })()"""))
await page.evaluate("""(() => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.style.cssText = 'position:fixed;inset:0;z-index:999;background:#0b0e12'; document.body.append(c); const g = c.getContext('2d'), X0 = 90, Y0 = 640, W = 1120, H = 520, ms = 250, top = 160;
  g.fillStyle = '#f3efe4'; g.font = '22px monospace'; g.fillText('Roulis, échelon à 40 % du manche, zone morte 2 % (Betaflight 1.15/0.70 : ' + Math.round(PLOT[Object.keys(PLOT)[0]].want) + ' °/s), quad 5 pouces, 480 Hz', X0, 50);
  g.strokeStyle = 'rgba(243,239,228,.35)'; g.lineWidth = 1; g.font = '16px monospace'; for (let v = 0; v <= top; v += 40) { const y = Y0 - v / top * H; g.beginPath(); g.moveTo(X0, y); g.lineTo(X0 + W, y); g.stroke(); g.fillText(v + ' °/s', 10, y + 5); } for (let t = 0; t <= ms; t += 50) { const x = X0 + t / ms * W; g.fillText(t + ' ms', x - 18, Y0 + 26); }
  const cols = ['#ff7a1a', '#4d8dff', '#35d07f']; Object.entries(PLOT).forEach(([name, P], k) => { g.strokeStyle = cols[k]; g.lineWidth = 3; g.beginPath(); P.tr.forEach((p, i) => { const x = X0 + (i + 1) * 1000 / 120 / ms * W, y = Y0 - p[0] / top * H; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.fillStyle = cols[k]; g.fillText(name, X0 + W - 260, 90 + 24 * k); });
  const w = PLOT[Object.keys(PLOT)[0]].want; g.setLineDash([8, 6]); g.strokeStyle = '#f3efe4'; g.beginPath(); g.moveTo(X0, Y0 - w / top * H); g.lineTo(X0 + W, Y0 - w / top * H); g.stroke(); g.setLineDash([]); })()""")
await page.screenshot(path='/home/claude/test/k52-step.png')
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
