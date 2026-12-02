import json, os
MODE = os.environ.get('MODE', 'link')
J = lambda s: page.evaluate(f"JSON.stringify({s})")
errs = []; page.on('pageerror', lambda e: errs.append(str(e))); page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
if MODE == 'phone':
    await page.goto('http://game.test/index.html?lite=1&lieu=vieux-port'); await page.wait_for_timeout(6000)
    for k in range(20):
        if await page.evaluate("!!(__game.world.city && __game.city.col)"): break
        await page.wait_for_timeout(1500)
    print('phone', await J("({ lvl: __game.world.cityId, search: location.search, note: document.getElementById('scan-status').textContent, kicker: document.getElementById('kicker').textContent, share: !document.getElementById('btn-share').hidden })"))
    print('errors', errs)
else:
    await page.goto('http://game.test/index.html?lite=1&grand=1&lieu=mucem&ciel=mistral')
    seen = []
    for k in range(120):
        await page.wait_for_timeout(1000)
        s = await J("({ ld: !document.getElementById('loading').hidden, t: document.getElementById('ld-title').textContent, s: document.getElementById('ld-sub').textContent, w: document.getElementById('ld-fill').style.width, keys: document.getElementById('ld-keys').children.length })")
        if s not in seen: seen.append(s)
        if k == 2: await page.screenshot(path='/home/claude/test/k18-loading.png', timeout=60000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col && __game.world.cityId === 'global' && !__game.depart.busy && document.getElementById('loading').hidden)"): break
    print('loading states', len(seen)); [print('  ', x) for x in seen[:4] + seen[-3:]]
    await page.wait_for_timeout(1500)
    await page.evaluate("window.requestAnimationFrame = () => 0; window.TT = 1e7; window.pump = (n = 3) => { for (let i = 0; i < n; i++) { TT += 33; __game.frame(TT); } }"); await page.wait_for_timeout(400)
    print('arrived', await J("(() => { const G = __game, d = G.depart; return { search: location.search, lvl: G.world.cityId, cur: G.dist.cur, at: d.at && [+d.at.x.toFixed(1), +d.at.z.toFixed(1)], label: d.label, amb: G.amb.id, choice: G.settings.ambChoice, once: G.amb.once || null, play: G.settings.play, kicker: document.getElementById('kicker').textContent, lede: document.getElementById('lede').textContent.slice(0, 60), share: !document.getElementById('btn-share').hidden, start: document.getElementById('start-label').textContent }; })()"))
    await page.evaluate('pump(4)'); await page.screenshot(path='/home/claude/test/k18-menu.png', timeout=120000)
    await page.click('#btn-start'); await page.wait_for_timeout(1200)
    await page.fill('#sm-q', 'cane'); await page.wait_for_timeout(1500)
    print('find cane', await J("[...document.querySelectorAll('#sm-res li')].map((l) => l.textContent)"))
    await page.fill('#sm-q', 'rue paradis'); await page.wait_for_timeout(400)
    print('find paradis', await J("[...document.querySelectorAll('#sm-res li')].map((l) => l.textContent)"))
    await page.fill('#sm-q', 'zzzz'); await page.wait_for_timeout(300)
    print('find none', await J("[...document.querySelectorAll('#sm-res li')].map((l) => l.textContent)"))
    await page.fill('#sm-q', 'velod'); await page.wait_for_timeout(400)
    await page.evaluate('pump(2)'); await page.screenshot(path='/home/claude/test/k18-search.png', timeout=120000)
    await page.press('#sm-q', 'Enter'); await page.wait_for_timeout(400)
    print('picked', await J("({ pick: __game.depart.pick, info: document.getElementById('sm-info').textContent, ok: !document.getElementById('sm-ok').disabled, q: document.getElementById('sm-q').value })"))
    await page.screenshot(path='/home/claude/test/k18-pick.png', timeout=120000)
    await page.click('#sm-ok'); ld = []
    for k in range(90):
        await page.wait_for_timeout(1000); await page.evaluate('pump(1)')
        s = await J("({ ld: !document.getElementById('loading').hidden, t: document.getElementById('ld-title').textContent, s: document.getElementById('ld-sub').textContent })")
        if s not in ld: ld.append(s)
        if not await page.evaluate("__game.depart.busy"): break
    print('district load', ld[:3], ld[-1:])
    print('applied', await J("(() => { const G = __game, d = G.depart; return { cur: G.dist.cur, at: d.at && [+d.at.x.toFixed(1), +d.at.z.toFixed(1)], label: d.label, ld: !document.getElementById('loading').hidden }; })()"))
    await page.evaluate("__game.startGame(); pump(20)"); await page.wait_for_timeout(300)
    print('here', await J("__game.lienHere()"), await J("({ state: __game.game.state, photoBtn: !!document.getElementById('btn-photo') })"))
    async with page.expect_download(timeout=60000) as dl:
        await page.evaluate("__game.photoAsk(); pump(1)")
    d = await dl.value; await d.save_as('/home/claude/test/k18-photo.jpg'); print('photo', d.suggested_filename, os.path.getsize('/home/claude/test/k18-photo.jpg'), await J("({ busy: __game.photo.busy, toast: document.getElementById('toast').textContent })"))
    # auto quality: a lower quality that buys nothing is given back
    print('auto', await J("""(() => { const G = __game, f = G.fx, out = []; G.setQuality('high', false); f.trial = null; f.hold = false; f.acc = 0; f.frames = 0;
      const feed = (dt, n) => { for (let i = 0; i < n; i++) G.watchFrameRate(dt); out.push([f.quality, !!f.trial, !!f.hold]); };
      feed(0.04, 90); feed(0.04, 90); feed(0.039, 90); feed(0.04, 90);
      f.hold = false; feed(0.04, 90); feed(0.03, 90); feed(0.024, 90); feed(0.024, 90); out.push(document.getElementById('toast').textContent); return out; })()"""))
    print('errors', errs)
