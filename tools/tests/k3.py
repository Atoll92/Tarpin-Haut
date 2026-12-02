import json
await page.wait_for_timeout(1500)
print('office', await page.evaluate("""() => { const G = __game; G.startGame(); for (let i = 0; i < 240; i++) G.tick(1 / 120); return JSON.stringify({ city: G.world.city, name: G.world.name, bounds: [G.world.bounds.min.x, G.world.bounds.max.x], pos: G.drone.pos.toArray().map((v) => +v.toFixed(2)) }); }"""))
await page.keyboard.press('Escape'); await page.wait_for_timeout(400)
for lvl in ('bb', 'global'):
    await page.evaluate(f"__game.setLevel('{lvl}')")
    for k in range(80):
        await page.wait_for_timeout(3000)
        if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{lvl}')"): break
    print(lvl, await page.evaluate("""() => { const G = __game, H = G.city.data.head; G.startGame(); for (let i = 0; i < 360; i++) G.tick(1 / 120); G.frame(performance.now());
      const out = { name: G.world.name, bounds: [G.world.bounds.min.x, G.world.bounds.max.x, G.world.bounds.min.z, G.world.bounds.max.z], buildings: H.buildings.length, restos: H.restos.length, walls: (H.walls || []).length, models: (H.landmarks.models || []).length,
        fete: !!(G.fete && G.fete.key), feu: G.feuOn ? G.feuOn() : null, longchamp: !!(G.longchamp && G.longchamp.g), state: G.game.state, pos: G.drone.pos.toArray().map((v) => +v.toFixed(2)), tris: G.renderer.info.render.triangles, calls: G.renderer.info.render.calls, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576) };
      G.setDelivery && G.setDelivery(true); for (let i = 0; i < 120; i++) G.tick(1 / 120); out.liv = { ready: G.liv.ready, state: G.liv.state, restos: G.liv.restos.length }; G.setDelivery && G.setDelivery(false); return JSON.stringify(out); }"""))
    await page.keyboard.press('Escape'); await page.wait_for_timeout(400)
print('select', await page.evaluate("[...document.getElementById('level-select').options].map((o) => o.value + ':' + o.textContent).join(' | ')"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
