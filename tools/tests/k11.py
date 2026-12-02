import base64, json, os
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
J = lambda s: page.evaluate(f"JSON.stringify({s})")
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.wait_for_timeout(1000)
r = await page.evaluate("__game.departApply({ x: -231, z: -15 }).then((v) => v)"); print('start at the square ->', r, await J("[__game.dist.cur, __game.depart.label, __game.depart.at]"))
await page.evaluate("""(amb) => { window.requestAnimationFrame = () => 0; const G = __game; window.T = { t: 1e7 }; window.pump = (n = 3) => { for (let i = 0; i < n; i++) { T.t += 100; G.frame(T.t); } };
  T.w = (x, y, h) => [x / 4, (h - 14.504) / 4, -y / 4];
  T.cam = (p, l, fov) => { G.cine.on = true; G.cine.puppet = true; G.cine.pos.set(...T.w(...p)); G.cine.look.set(...T.w(...l)); G.cine.fov = fov || 60; G.drone.group.visible = false; };
  T.shot = async (n = 4) => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 50 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < n; i++) { T.t += 60; G.frame(T.t); } return G.canvas.toDataURL('image/jpeg', 0.88); }; }""", 0)
await page.click('#btn-play'); await page.evaluate(f"__game.setQuality('medium', true); __game.setAmbiance('{os.environ.get('AMB', 'jour')}'); pump(3)")
S = "(() => { const G = __game, C = G.concert, m = C.mus; return { state: G.game.state, built: !!C.g, crowd: C.n, mcs: C.mcs.length, d_m: Math.round(G.camera.position.distanceTo(C.pos) * 4), beat: +C.beat.toFixed(1), mus: m ? { paused: m.el.paused, t: +m.el.currentTime.toFixed(1), ready: m.el.readyState, dur: Math.round(m.el.duration || 0), gain: +m.gain.gain.value.toFixed(3), lp: Math.round(m.lp.frequency.value), failed: m.failed } : null }; })()"
print('at the square', await J(S))
async def save(name, p, l, fov=62):
    d = await page.evaluate(f"(async () => {{ T.cam({json.dumps(p)}, {json.dumps(l)}, {fov}); return T.shot(); }})()"); open(f'/home/claude/test/k11-{name}.jpg', 'wb').write(base64.b64decode(d.split(',')[1]))
V = dict(steps=([-906, 58, 33.5], [-941, 66.5, 27.2]), above=([-928, 28, 62], [-934, 66, 25]), stage=([-929, 62, 28.2], [-941, 66.5, 27.3], 55), side=([-938, 86, 30], [-932, 62, 26.5]))
for nme in os.environ.get('VIEWS', 'steps,above,stage,side').split(','):
    if nme in V: await save(nme, *V[nme])
print('after the views', await J(S))
# the reach of a streamed track, asked directly (no frames in between): gain and state at several distances
for name, M, F in (('concert', 'CONCERT', 'concert'), ('stadium', 'VELO_M', 'velo')):
    out = []
    for dm in (0, 100, 200, 300, 390, 450, 520, 700, 150):
        await page.evaluate(f"(() => {{ const G = __game; G.musicStream(G.{M}, G.{F}, G.{F}.pos || G.camera.position, {dm} / 4, true, true); }})()"); await page.wait_for_timeout(900)
        await page.evaluate(f"(() => {{ const G = __game; G.musicStream(G.{M}, G.{F}, G.{F}.pos || G.camera.position, {dm} / 4, true, true); }})()"); await page.wait_for_timeout(500)
        out.append(json.loads(await J(f"(() => {{ const m = __game.{F}.mus; return [{dm}, +m.gain.gain.value.toFixed(3), m.el.paused ? 'paused' : 'plays', Math.round(m.lp.frequency.value)]; }})()")))
    print(name, 'reach', out)
    print(name, 'no match / pause ->', await J(f"(() => {{ const G = __game; G.musicStream(G.{M}, G.{F}, G.camera.position, 10, false, true); return G.{F}.mus.el.paused; }})()"), await page.wait_for_timeout(600), await J(f"__game.{F}.mus.el.paused"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
