import json
await page.goto('http://game.test/index.html?lite=0'); await page.wait_for_timeout(2500)
J = lambda s: page.evaluate(f"JSON.stringify({s})")
await page.evaluate("localStorage.removeItem('drone-bureau-ambiance'); localStorage.removeItem('drone-bureau-meteo'); __game.setLevel('marseille')")
for k in range(40):
    await page.wait_for_timeout(1500)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille')"): break
await page.wait_for_timeout(800)
S = "(() => { const G = __game, s = document.getElementById('amb-select'); return { rowHidden: document.getElementById('amb-row').hidden, value: s.value, options: [...s.options].map((o) => o.value + '=' + o.textContent), choice: G.settings.ambChoice, weather: G.settings.weather, amb: G.amb.id, pass: !!G.amb.usePass, flock: G.amb.flock ? [G.amb.flock.geometry.instanceCount, G.amb.flock.visible] : null, stored: [localStorage.getItem('drone-bureau-ambiance'), localStorage.getItem('drone-bureau-meteo')] }; })()"
print('default', await J(S))
await page.evaluate("window.requestAnimationFrame = () => 0; window.TT = 1e7; window.pump = (n = 3) => { const t0 = performance.now(); for (let i = 0; i < n; i++) { TT += 33; __game.frame(TT); } return Math.round((performance.now() - t0) / n); }")
for v in ('nuit', 'mistral'):
    await page.select_option('#amb-select', v); await page.evaluate('pump(3)'); r = json.loads(await J(S)); print(v, {k: r[k] for k in ('value', 'choice', 'weather', 'amb', 'pass', 'flock', 'stored')})
await page.evaluate("__game.startGame(); pump(3)"); print('after take-off', await J("[__game.amb.id, __game.game.state]"))
await page.keyboard.press('KeyL'); await page.evaluate('pump(2)'); print('after L', await J("__game.amb.id"))
await page.keyboard.press('Escape'); await page.evaluate("pump(1); __game.startGame(); pump(2)"); print('next flight', await J("__game.amb.id"))
print('ms/frame with weather', await page.evaluate('pump(6)'))
await page.keyboard.press('Escape'); await page.evaluate('pump(1)')
await page.select_option('#amb-select', 'off'); await page.evaluate('pump(3)'); r = json.loads(await J(S)); print('off', {k: r[k] for k in ('value', 'choice', 'weather', 'amb', 'pass', 'flock', 'stored')})
await page.evaluate("__game.startGame(); pump(3)"); print('ms/frame without', await page.evaluate('pump(6)'), await J("__game.amb.id"))
await page.keyboard.press('Escape'); await page.evaluate('pump(1)')
await page.select_option('#amb-select', 'alea'); await page.evaluate('pump(3)'); r = json.loads(await J(S)); print('alea', {k: r[k] for k in ('value', 'choice', 'weather', 'amb', 'pass', 'stored')}, r['options'][0])
await page.select_option('#amb-select', 'orage'); await page.evaluate('pump(2)')
await page.reload(); await page.wait_for_timeout(9000)
print('after reload', await J("(() => { const G = __game; return { level: G.world.cityId, choice: G.settings.ambChoice, amb: G.amb.id, select: document.getElementById('amb-select').value }; })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
