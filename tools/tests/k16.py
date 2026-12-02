import json, os
LVL = os.environ.get('LVL', 'global')
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
await page.evaluate("__game.setPlay('libre'); __game.setAmbChoice('jour'); __game.startGame()"); await page.wait_for_timeout(1000)
print(await page.evaluate("""(() => { window.requestAnimationFrame = () => 0; const G = __game, R = G.renderer, I = R.info; G.setQuality('high', true); const d = G.drone, s = G.world.spawn.pos; d.pos.set(s.x, s.y + 12, s.z); d.landed = false; d.grounded = false; d.thrust = 9.81; d.state = 'fly'; let t = 1e7;
  for (let i = 0; i < 3; i++) { t += 33; G.frame(t); }
  const vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }, B = {}; let total = 0, cast = 0, noCull = 0;
  G.scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine) || !vis(o)) return; total++; if (o.castShadow) cast++; if (!o.frustumCulled) noCull++; let top = o; while (top.parent && top.parent !== G.scene && top.parent !== G.city.group) top = top.parent; const k = (top.parent === G.city.group ? 'city/' : 'scene/') + (top.name || top.type) + (top === o ? '' : ' (group)'); B[k] = (B[k] || 0) + 1; });
  I.autoReset = false; I.reset(); t += 33; G.frame(t); const out = { ao: G.fx.gtao.enabled, calls: I.render.calls, trisM: +(I.render.triangles / 1e6).toFixed(2), visibleMeshes: total, castShadow: cast, neverCulled: noCull, top: Object.entries(B).sort((a, b) => b[1] - a[1]).slice(0, 14) }; I.autoReset = true; return JSON.stringify(out); })()"""))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
