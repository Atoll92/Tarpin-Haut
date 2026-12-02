# Touch buttons (jump, turbo, throw) on an emulated phone: which ones show for each craft, that they drive the same inputs as the keys,
# that two fingers work together, that the menu lets go of everything, and that nothing overlaps in landscape or upright.
import json
cdp = await page.context.new_cdp_session(page)
await cdp.send('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 5})
await page.set_viewport_size({'width': 844, 'height': 390})
fingers = {}
async def touch(kind):
    await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in fingers.items()]})
async def down(i, x, y): fingers[i] = (x, y); await touch('touchStart')
async def up(i): fingers.pop(i, None); await touch('touchEnd')
async def centre(sel):
    r = await page.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }", sel); return r
async def state(): return json.loads(await page.evaluate("""JSON.stringify((() => { const G = __game, v = (id) => { const e = document.getElementById(id); return !e.hidden && e.getBoundingClientRect().width > 0; };
  return { touch: !document.getElementById('touch').hidden, active: G.touchAxes.active, hop: v('tb-hop'), boost: v('tb-boost'), fire: v('tb-fire'), word: document.getElementById('tb-fire').textContent, air: document.getElementById('touch').classList.contains('air'),
    btn: G.touchBtn, brake: G.input.brake, boostIn: G.input.boost, thr: +G.input.throttle.toFixed(2), y: +G.drone.pos.y.toFixed(3), grounded: !!G.drone.grounded, turbo: !!G.drone.turbo, shots: G.cannon.shots, st: G.game.state }; })())"""))
async def overlaps(): return json.loads(await page.evaluate("""JSON.stringify((() => { const els = [...document.querySelectorAll('#touch > *, .osd-btns')].filter((e) => !e.hidden && e.getBoundingClientRect().width), out = [], W = innerWidth, H = innerHeight;
  for (const a of els) { const r = a.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > W || r.bottom > H) out.push('off screen: ' + (a.id || a.className)); }
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect(); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push((els[i].id || els[i].className) + ' × ' + (els[j].id || els[j].className)); }
  return out; })())"""))
await page.wait_for_timeout(1000)
# --- scooter
await page.evaluate("__game.setCombat(false); __game.setDelivery(false); __game.setCraft('car'); __game.startGame()"); await page.wait_for_timeout(600)
print('before touch', {k: v for k, v in (await state()).items() if k in ('touch', 'active', 'st')})
await down(9, 420, 150); await up(9); await page.wait_for_timeout(400)
s = await state(); print('scooter', {k: s[k] for k in ('touch', 'active', 'hop', 'boost', 'fire', 'air')}, 'overlaps', await overlaps())
await page.screenshot(path='/home/claude/test/k27-scooter-landscape.png')
print('turbo look, empty gauge', await page.evaluate("[__game.drone.gauge, document.getElementById('tb-boost').classList.contains('empty')]"))
y0 = s['y']; hx, hy, *_ = await centre('#tb-hop')
await down(1, hx, hy); await page.wait_for_timeout(350); s = await state(); print('jump held', {'btn': s['btn']['hop'], 'brake': s['brake'], 'rose': round(s['y'] - y0, 3), 'grounded': s['grounded'], 'pressed look': await page.evaluate("document.getElementById('tb-hop').classList.contains('on')")})
await up(1); await page.wait_for_timeout(900); s = await state(); print('jump released', {'btn': s['btn']['hop'], 'brake': s['brake'], 'grounded': s['grounded']})
# two fingers: left stick pushed up, turbo held
lx, ly, lw, lh = await centre('#stick-l'); bx, by, *_ = await centre('#tb-boost')
await page.evaluate("__game.drone.gauge = 1")
await down(0, lx, ly - lh * 0.45); await page.wait_for_timeout(500); await down(2, bx, by); await page.wait_for_timeout(500)
s = await state(); print('stick + turbo', {'thr': s['thr'], 'boostIn': s['boostIn'], 'turbo': s['turbo'], 'empty look': await page.evaluate("document.getElementById('tb-boost').classList.contains('empty')")})
# the menu opens with both fingers still down
await page.evaluate("__game.openMenu('pause')"); await page.wait_for_timeout(200)
s = await state(); print('menu', {'st': s['st'], 'btn': s['btn'], 'axes': await page.evaluate("JSON.stringify(__game.touchAxes)")})
await up(0); await up(2)
await page.evaluate("__game.resumeGame()"); await page.wait_for_timeout(300); s = await state(); print('resumed', {'thr': s['thr'], 'boostIn': s['boostIn'], 'touch': s['touch']})
# --- the cannon: Tirer
await page.evaluate("__game.setCombat(true)"); await page.wait_for_timeout(300)
s = await state(); print('scooter + combat', {k: s[k] for k in ('hop', 'boost', 'fire', 'word', 'air')}, 'overlaps', await overlaps())
await page.screenshot(path='/home/claude/test/k27-scooter-combat-landscape.png')
await page.set_viewport_size({'width': 390, 'height': 844}); await page.wait_for_timeout(400)
print('upright overlaps', await overlaps()); await page.screenshot(path='/home/claude/test/k27-scooter-combat-upright.png')
await page.set_viewport_size({'width': 844, 'height': 390}); await page.wait_for_timeout(300)
# --- drone: no jump, no turbo, the throw over the left stick
await page.evaluate("__game.openMenu('pause'); __game.setCraft('quad'); __game.startGame()"); await page.wait_for_timeout(500)
s = await state(); print('drone + combat', {k: s[k] for k in ('hop', 'boost', 'fire', 'word', 'air')}, 'overlaps', await overlaps())
rx, ry, rw, rh = await centre('#stick-r'); lx, ly, lw, lh = await centre('#stick-l')
await down(0, lx, ly - lh * 0.45); await page.wait_for_timeout(1500); await up(0)                # take off
fx, fy, *_ = await centre('#tb-fire'); n0 = (await state())['shots']
await down(0, rx, ry - rh * 0.3); await down(1, fx, fy); await page.wait_for_timeout(700)
s = await state(); print('drone fires while flying', {'shots': s['shots'] - n0, 'btn': s['btn']['fire'], 'drone': await page.evaluate("__game.drone.state")})
await up(1); await up(0); await page.screenshot(path='/home/claude/test/k27-drone-combat-landscape.png')
await page.set_viewport_size({'width': 390, 'height': 844}); await page.wait_for_timeout(400)
print('upright overlaps', await overlaps()); await page.screenshot(path='/home/claude/test/k27-drone-combat-upright.png')
await page.evaluate("__game.setCombat(false)"); await page.wait_for_timeout(300); s = await state(); print('drone, no combat', {k: s[k] for k in ('hop', 'boost', 'fire')})
# --- delivery in the city: the button is « Lancer », and only with a bag on board
await page.evaluate("__game.openMenu('pause')"); await page.set_viewport_size({'width': 844, 'height': 390})
await page.evaluate("__game.setLevel('marseille')")
for n in range(60):
    await page.wait_for_timeout(2000)
    if await page.evaluate("!!(__game.world.city && __game.city.col)"): break
await page.evaluate("__game.setPlay('libre'); __game.setDelivery(true); __game.setCraft('car'); __game.startGame()")
for n in range(30):
    await page.wait_for_timeout(1000)
    if await page.evaluate("!!(__game.liv.ready && __game.liv.order)"): break
s = await state(); print('delivery, no bag yet', {k: s[k] for k in ('touch', 'hop', 'boost', 'fire')}, await page.evaluate("__game.liv.state"))
for n in range(40):                                                             # stand in the orange zone until the bag is on board
    await page.evaluate("(() => { const G = __game, z = G.liv.order.from.zone, d = G.drone; d.pos.x = z.x; d.pos.z = z.z; d.vel.set(0, 0, 0); })()")
    await page.wait_for_timeout(150)
    if await page.evaluate("__game.liv.state") == 'drop': break
await page.wait_for_timeout(300); s = await state(); print('bag on board', {k: s[k] for k in ('hop', 'boost', 'fire', 'word', 'air')}, await page.evaluate("__game.liv.state"), 'overlaps', await overlaps())
await page.screenshot(path='/home/claude/test/k27-delivery-landscape.png')
fx, fy, *_ = await centre('#tb-fire'); await down(1, fx, fy)                      # the city draws at a frame every few seconds here: wait for the outcome, not for the flight
for n in range(40):
    await page.wait_for_timeout(500)
    if await page.evaluate("__game.liv.state") != 'drop' or await page.evaluate("!!__game.liv.shot"): break
print('thrown', await page.evaluate("JSON.stringify({ shot: !!__game.liv.shot, state: __game.liv.state, banner: document.getElementById('banner').textContent })")); await up(1); await page.wait_for_timeout(600)
s = await state(); print('after the throw', {k: s[k] for k in ('fire', 'btn')})
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
