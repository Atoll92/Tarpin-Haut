import json, os
LVL = os.environ.get('LVL', 'global')
await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(2500)
J = lambda s: page.evaluate(f"JSON.stringify({s})")
print('office', await J("(() => { const G = __game, w = G.world; return { play: G.settings.play, gates: w.gates.length, list: w.gateList.length, shown: w.gateGroup.visible, startBtnHidden: document.getElementById('btn-start').hidden, seg: [...document.querySelectorAll('#play-seg button')].map((b) => b.getAttribute('aria-pressed')).join(), medalsHidden: document.getElementById('medals').hidden }; })()"))
await page.evaluate("__game.setPlay('course')"); await page.wait_for_timeout(300)
print('office course', await J("(() => { const w = __game.world; return { gates: w.gates.length, shown: w.gateGroup.visible, medalsHidden: document.getElementById('medals').hidden }; })()"))
await page.evaluate("__game.setPlay('libre')")
await page.evaluate(f"__game.setLevel('{LVL}')")
for k in range(80):
    await page.wait_for_timeout(3000)
    if await page.evaluate(f"!!(__game.world.city && __game.city.col && __game.world.cityId === '{LVL}')"): break
await page.wait_for_timeout(1500)
await page.evaluate("window.requestAnimationFrame = () => 0; window.TT = 1e7; window.pump = (n = 3) => { for (let i = 0; i < n; i++) { TT += 33; __game.frame(TT); } }"); await page.wait_for_timeout(500)
async def shot(name):
    await page.evaluate('pump(3)'); await page.screenshot(path=f'/home/claude/test/k8-{name}.png', timeout=120000)
info = "(() => { const G = __game, w = G.world, d = G.depart; return { cur: G.dist.cur, busy: d.busy, at: d.at && [+d.at.x.toFixed(1), +d.at.z.toFixed(1)], label: d.label, spawn: [+w.spawn.pos.x.toFixed(1), +w.spawn.pos.y.toFixed(2), +w.spawn.pos.z.toFixed(1)], yaw: +w.spawn.yaw.toFixed(2), drone: [+G.drone.pos.x.toFixed(1), +G.drone.pos.z.toFixed(1)], gates: w.gates.length, shown: w.gateGroup.visible, btn: document.getElementById('start-label').textContent, btnHidden: document.getElementById('btn-start').hidden, playDisabled: document.getElementById('btn-play').disabled, status: document.getElementById('scan-status').textContent, state: G.game.state, built: G.dist.list ? G.dist.list.map((q) => q.state ? 'g' : q.data ? 'd' : '-').join('') : '' }; })()"
print('level', await J(info))
await shot('menu-' + LVL)
await page.click('#btn-start'); await page.wait_for_timeout(1500)
await shot('map-' + LVL)
pts = {'global': [-50.2, 1001.7], 'bb': [115, -255], 'marseille': [20, 30]}[LVL]
xy = json.loads(await J(f"(() => {{ const V = __game.depart.view, c = document.getElementById('sm-canvas'); return [({pts[0]} - V.x) * V.k + c.clientWidth / 2, ({pts[1]} - V.z) * V.k + c.clientHeight / 2, V.k]; }})()")); print('click at', xy)
await page.mouse.move(640, 300); await page.mouse.wheel(0, -600); await page.wait_for_timeout(300)
xy = json.loads(await J(f"(() => {{ const V = __game.depart.view, c = document.getElementById('sm-canvas'); return [({pts[0]} - V.x) * V.k + c.clientWidth / 2, ({pts[1]} - V.z) * V.k + c.clientHeight / 2, V.k]; }})()")); print('after zoom', xy)
if not (20 < xy[0] < 1260 and 20 < xy[1] < 580):
    await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(640 + (640 - xy[0]), 300 + (300 - xy[1]), steps=6); await page.mouse.up(); await page.wait_for_timeout(200)
    xy = json.loads(await J(f"(() => {{ const V = __game.depart.view, c = document.getElementById('sm-canvas'); return [({pts[0]} - V.x) * V.k + c.clientWidth / 2, ({pts[1]} - V.z) * V.k + c.clientHeight / 2, V.k]; }})()")); print('after pan', xy)
await page.mouse.click(xy[0], xy[1]); await page.wait_for_timeout(300)
print('picked', await J("({ pick: __game.depart.pick, info: document.getElementById('sm-info').textContent, ok: !document.getElementById('sm-ok').disabled })"))
await shot('pick-' + LVL)
await page.click('#sm-ok')
for k in range(60):
    await page.wait_for_timeout(1500); await page.evaluate('pump(1)')
    if not await page.evaluate("__game.depart.busy"): break
print('applied', await J(info))
await page.evaluate('pump(12)'); await shot('after-' + LVL)
await page.evaluate("__game.startGame(); pump(20)"); await page.wait_for_timeout(300)
print('playing', await J("(() => { const G = __game; return { state: G.game.state, drone: [+G.drone.pos.x.toFixed(1), +G.drone.pos.y.toFixed(2), +G.drone.pos.z.toFixed(1)], osdGates: document.getElementById('osd-gates').textContent, osdTime: document.getElementById('osd-time').textContent, banner: (document.getElementById('banner') || {}).textContent, blocked: G.collide ? undefined : undefined }; })()"))
await shot('play-' + LVL)
print('corner', await J("[...document.querySelectorAll('body > *, #osd > *')].filter((e) => { const r = e.getBoundingClientRect(); return !e.hidden && r.width > 0 && r.width < 80 && r.left < 20 && r.top < 20 && getComputedStyle(e).display !== 'none'; }).map((e) => e.id + '.' + e.className)"))
await page.keyboard.press('Escape'); await page.wait_for_timeout(400)
print('paused', await J("({ state: __game.game.state, startHidden: document.getElementById('btn-start').hidden })"))
await page.evaluate("__game.setPlay('course')")
for k in range(40):
    await page.wait_for_timeout(1000); await page.evaluate('pump(1)')
    if not await page.evaluate("__game.depart.busy"): break
print('course', await J(info))
await page.evaluate("__game.setPlay('libre')")
for k in range(40):
    await page.wait_for_timeout(1000); await page.evaluate('pump(1)')
    if not await page.evaluate("__game.depart.busy"): break
print('libre again', await J(info))
if LVL == 'global':
    r = await page.evaluate("__game.departApply({ x: -330, z: 1000 }).then((v) => v)"); print('sea pick ->', r, await J(info))
    r = await page.evaluate("__game.departApply({ x: 0, z: 0 }).then((v) => v)"); print('centre pick ->', r, await J(info))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
