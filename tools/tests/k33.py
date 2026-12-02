# One's own quarter (src/35-quartier.js) in the level « marseille »: picking it, the three tallies, the menu line, what is kept on the device.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
print('menu, none picked', await J("(() => { __game.openMenu('menu'); return { row: !document.getElementById('quartier-row').hidden, tally: !document.getElementById('quartier-tally').hidden, options: document.getElementById('quartier-select').options.length }; })()"))
print('picked, counted', await J("""(() => { const G = __game, d = G.drone, sel = document.getElementById('quartier-select'); sel.value = 'panier'; sel.dispatchEvent(new Event('change'));
  d.state = 'fly'; d.vel.set(5, 0, 0); for (let i = 0; i < 100; i++) G.quartierTick(0.1);                       // 10 s at 5 units/s = 20 m/s: 200 m
  G.quartierAdd('eur', 7.5); G.quartierAdd('sard', 1); G.quartierAdd('sard', 1); d.vel.set(0, 0, 0); G.openMenu('menu');
  return { txt: document.getElementById('quartier-txt').textContent, kept: JSON.parse(localStorage.getItem('drone-bureau-quartier')) }; })()"""))
print('another quarter starts from nothing', await J("(() => { const sel = document.getElementById('quartier-select'); sel.value = 'la-plaine'; sel.dispatchEvent(new Event('change')); return document.getElementById('quartier-txt').textContent; })()"))
await page.set_viewport_size({'width': 500, 'height': 1500}); await page.evaluate("document.getElementById('quartier-row').scrollIntoView({ block: 'center' })"); await page.wait_for_timeout(300); await page.screenshot(path='/home/claude/test/k33-menu.png')
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
