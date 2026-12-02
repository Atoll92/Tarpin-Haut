import json
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
J = lambda s: page.evaluate(f"JSON.stringify({s})")
await page.evaluate("__game.setLevel('global')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'global')"): break
await page.wait_for_timeout(1000)
r = await page.evaluate("__game.departApply({ x: 333, z: 803.5 }).then((v) => v)"); print('start near the stadium ->', r, await J("[__game.dist.cur, __game.depart.label]"))
await page.evaluate("window.requestAnimationFrame = () => 0; window.TT = 1e7; window.pump = (n = 3) => { for (let i = 0; i < n; i++) { TT += 100; __game.frame(TT); } }"); await page.wait_for_timeout(300)
await page.click('#btn-play'); await page.evaluate("__game.setAmbiance('nuit'); pump(4)")
S = "(() => { const G = __game, V = G.velo, m = V.mus, c = G.camera || null; return { state: G.game.state, night: +V.state.night.toFixed(2), d_m: V.tmp ? Math.round(G.drone.pos.distanceTo(V.tmp) * 4) : null, ctx: G.audioState ? G.audioState() : '', mus: m ? { paused: m.el.paused, t: +m.el.currentTime.toFixed(2), ready: m.el.readyState, dur: Math.round(m.el.duration || 0), gain: +m.gain.gain.value.toFixed(3), lp: Math.round(m.lp.frequency.value), failed: m.failed, want: m.want } : null, crowd: V.snd ? +V.snd.gn.gain.value.toFixed(3) : null, hockey: V.hk ? V.hk.H.visible : null }; })()"
print('night, 215 m', await J(S))
await page.wait_for_timeout(2500); await page.evaluate("pump(3)"); await page.wait_for_timeout(1500); await page.evaluate("pump(2)"); print('a few seconds later', await J(S))
async def at(dx, label):
    await page.evaluate(f"(() => {{ const G = __game, d = G.drone, x = 372.75 + {dx}, z = 767.25; d.pos.set(x, G.world.groundAt(x, z) + 12, z); d.vel.set(0, 0, 0); d.landed = false; d.grounded = false; pump(8); }})()"); await page.wait_for_timeout(1200); await page.evaluate("pump(3)"); await page.wait_for_timeout(600); await page.evaluate("pump(1)")
    print(label, await J(S))
await at(0, 'over the pitch'); await at(-62, '250 m west'); await at(-112, '450 m west'); await at(-140, '560 m west'); await at(-180, '720 m west'); await at(-50, 'back at 200 m')
await page.keyboard.press('Escape'); await page.evaluate("pump(2)"); await page.wait_for_timeout(500); await page.evaluate("pump(1)"); print('paused', await J(S))
await page.click('#btn-play'); await page.evaluate("pump(3)"); await page.wait_for_timeout(600); await page.evaluate("pump(1)"); print('resumed', await J(S))
await page.evaluate("__game.setAmbiance('jour'); pump(4)"); await page.wait_for_timeout(600); await page.evaluate("pump(1)"); print('day (no match)', await J(S))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
