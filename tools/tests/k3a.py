await page.wait_for_timeout(1500)
print('office', await page.evaluate("""() => { const G = __game; G.startGame(); for (let i = 0; i < 240; i++) G.tick(1 / 120); return JSON.stringify({ city: G.world.city, name: G.world.name, bounds: [G.world.bounds.min.x, G.world.bounds.max.x], pos: G.drone.pos.toArray().map((v) => +v.toFixed(2)), state: G.game.state }); }"""))
print('select', await page.evaluate("[...document.getElementById('level-select').options].map((o) => o.value + ':' + o.textContent).join(' | ')"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
