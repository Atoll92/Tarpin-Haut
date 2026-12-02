import json, os
LVL = os.environ.get('LVL', 'global')
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
await page.evaluate("__game.setPlay('libre'); __game.setAmbChoice('jour'); __game.startGame()"); await page.wait_for_timeout(1000)
await page.evaluate("""() => { window.requestAnimationFrame = () => 0; const G = __game; window.T = { t: 1e7 }; const d = G.drone, s = G.world.spawn.pos; d.pos.set(s.x, s.y + 12, s.z); d.landed = false; d.grounded = false; d.thrust = 9.81; d.state = 'fly';
  T.stat = (label) => { const R = G.renderer, I = R.info; I.autoReset = false; for (let i = 0; i < 2; i++) { T.t += 33; G.frame(T.t); } I.reset(); const t0 = performance.now(); T.t += 33; G.frame(T.t); const ms = Math.round(performance.now() - t0); const o = { label, q: G.fx.quality, ao: G.fx.gtao.enabled, calls: I.render.calls, trisM: +(I.render.triangles / 1e6).toFixed(2), ms, geo: I.memory.geometries, tex: I.memory.textures }; I.autoReset = true; return JSON.stringify(o); }; }""")
for q in ('high', 'medium', 'low'):
    await page.evaluate(f"__game.setQuality('{q}', true)"); print(await page.evaluate(f"T.stat('{q}')"))
await page.evaluate("__game.setQuality('high', true); __game.fx.gtao.enabled = false"); print(await page.evaluate("T.stat('high, AO off')"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
