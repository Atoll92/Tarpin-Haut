# Marseille on the menu of the deliveries (src/18-livraison.js) in the level « marseille »: each order carries a dish that fits its kitchen,
# long throws and doorsteps have their words.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear(); __game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col && __game.world.cityId === 'marseille') && !__game.depart.busy"): break
await page.evaluate("__game.setPlay('libre'); __game.setCraft('car'); __game.setDelivery(true); __game.startGame()")
for n in range(30):
    await page.wait_for_timeout(1000)
    if await page.evaluate("!!(__game.liv.ready && __game.liv.order)"): break
await page.evaluate("window.requestAnimationFrame = () => 0; window.B = () => { const b = document.getElementById('banner'), s = b.querySelector('small'); return [b.firstChild ? b.firstChild.textContent : '', s ? s.textContent : '']; }")
print('orders', await J("""(() => { const G = __game, out = [], bad = []; for (let i = 0; i < 40; i++) { G.livNewOrder(); const f = G.liv.order && G.liv.order.from; if (!f) continue; const ok = (G.LIV_PLATS[f.kind] || G.LIV_PLATS.Cuisine).includes(f.plat); if (!ok) bad.push([f.kind, f.plat]); if (out.length < 5) out.push(f.kind + ' · ' + f.name + ' → ' + f.plat); }
  return { sample: out, mismatched: bad, banner: B() }; })()"""))
print('long throw', await J("(() => { const G = __game; G.liv.state = 'drop'; G.liv.t = 5; G.liv.dmg = 0; G.livDeliver(62); const b = B(); return { title: b[0], known: G.LIV_MOTS.loin.includes(b[0]), sub: b[1] }; })()"))
print('by hand, quick', await J("(() => { const G = __game; G.liv.state = 'drop'; G.liv.t = 2; G.liv.dmg = 0; G.livDeliver(0); const b = B(); return { sub: b[1], known: G.LIV_MOTS.vite.some((m) => b[1].endsWith(m)) }; })()"))
print('by hand, late', await J("(() => { const G = __game; G.liv.state = 'drop'; G.liv.t = G.liv.order.par * 2; G.liv.dmg = 0; G.livDeliver(0); const b = B(); return { sub: b[1], known: G.LIV_MOTS.tard.some((m) => b[1].endsWith(m)) }; })()"))
print('by hand, in pieces', await J("(() => { const G = __game; G.liv.state = 'drop'; G.liv.t = 2; G.liv.dmg = 3; G.livDeliver(0); const b = B(); return { sub: b[1], known: G.LIV_MOTS.casse.some((m) => b[1].endsWith(m)) }; })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
