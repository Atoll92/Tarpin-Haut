import json, os, pathlib, mimetypes
# The surface as a first-time player sees it (React shell in dist/): landing, the game opened by « Jouer maintenant », the first flight
# and its card of controls, the launchers of the menu and their windows, a race, pause, result, replay, the « new version » notice,
# then a phone held upright and sideways (a new visit each, touch). Pictures <PRE>-*.png in OUT (PRE defaults to b53).
# Run: tools/tests/prepare.sh dist; ROOT=$PWD/dist GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k53.py
#      PHONE=0 skips the phones, DESK=0 the computer. ?accueil=1 asks for the first-flight card, which automated browsers do not get.
P = os.environ.get('PRE', 'b53')
ROOTP = pathlib.Path(os.environ.get('ROOT', 'dist'))
async def shot(pg, n, full=False):
    await pg.screenshot(path=f'/home/claude/test/{P}-{n}.png', full_page=full)
async def serve(route):
    url = route.request.url
    if url.startswith('http://game.test/'):
        p = ROOTP / (url.split('game.test/')[1].split('?')[0] or 'index.html')
        if not p.exists(): return await route.fulfill(status=404, body='')
        return await route.fulfill(path=str(p), content_type=mimetypes.guess_type(str(p))[0] or 'text/html')
    return await route.abort()
async def state(pg):
    return json.loads(await pg.evaluate("window.__tarpin ? JSON.stringify(window.__tarpin.getState()) : '{}'"))
async def wait_state(pg, want, n=90):
    for i in range(n):
        await pg.wait_for_timeout(1000)
        st = await state(pg)
        if st.get('city') and st.get('state') == want and i > 2: return st
    return await state(pg)
async def vis(pg, sel):
    return await pg.evaluate(f"(() => {{ const e = document.querySelector('{sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return e.offsetParent !== null || getComputedStyle(e).position === 'fixed' ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null; }})()")

if os.environ.get('DESK', '1') == '1':
    await page.wait_for_timeout(1200)
    await shot(page, '01-landing')
    await page.goto('http://game.test/play.html?lieu=vieux-port&nouveau=1&accueil=1')       # what « Jouer maintenant » opens
    await page.wait_for_timeout(1500); await shot(page, '02-loading')
    st = await wait_state(page, 'menu')
    await page.wait_for_timeout(1500); await shot(page, '03-home')
    print('home', st.get('cityId'), 'quick', await vis(page, '#menu-quick'), 'more open', await page.evaluate("document.getElementById('menu-more').open"))
    await page.locator('#btn-play').click(); await page.wait_for_timeout(1500)
    await shot(page, '04-first-flight')
    print('card', await vis(page, '#bienvenue .bv-box'), await page.evaluate("document.getElementById('bv-keys').innerText.slice(0, 200)"))
    await page.keyboard.down('KeyW'); await page.wait_for_timeout(1800); await page.keyboard.up('KeyW')
    await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(6000); await page.keyboard.up('ArrowUp')
    print('card after 7 s in the air', await page.evaluate("!document.getElementById('bienvenue').hidden"), 'seen', await page.evaluate("localStorage.getItem('tarpin-bienvenue')"))
    await page.keyboard.press('Escape'); await page.wait_for_timeout(700)
    await shot(page, '05-pause')
    print('pause', (await state(page)).get('state'), 'resume btn', await vis(page, '#btn-play'))
    await page.locator('#btn-help').click(); await page.wait_for_timeout(500); await shot(page, '06-help')
    await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
    print('help closed', await page.evaluate("document.getElementById('bienvenue').hidden"), 'still paused', (await state(page)).get('state'))
    await page.locator('#btn-home').click(); await page.wait_for_timeout(800)
    print('home again', (await state(page)).get('state'))
    await page.locator('#menu-more > summary').click(); await page.wait_for_timeout(300); await page.locator('#menu-more').scroll_into_view_if_needed(); await shot(page, '07-settings')
    await page.locator('#menu-more > summary').click(); await page.evaluate("document.getElementById('menu').scrollTop = 0")
    for lab, n in [('Lieux', '08-spots'), ('Circuits', '09-circuits'), ('Scores', '10-scores'), ('Défi du jour', '11-daily')]:
        b = page.locator('#menu-quick button', has_text=lab).first
        if await b.count():
            await b.click(); await page.wait_for_timeout(700); await shot(page, n); await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
    print('modal after Escape', await page.locator('#root .fixed.inset-0').count())
    await page.locator('#menu-quick button', has_text='Circuits').first.click(); await page.wait_for_timeout(500)
    await page.locator('#root button', has_text='Course').first.click()
    await wait_state(page, 'play'); await page.wait_for_timeout(2000)
    await shot(page, '12-race-start')
    await page.keyboard.down('KeyW'); await page.wait_for_timeout(1500); await page.keyboard.up('KeyW')
    await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(2000); await page.keyboard.up('ArrowUp')
    await shot(page, '13-race-fly')
    # a crash, and a key: how soon it flies again
    t = await page.evaluate("""new Promise((res) => { const G = window.__game; G.drone.state = 'fly'; G.drone.vel.set(0, 0, 0);
      (function crash() { G.drone.state = 'crash'; G.drone.t = 0; })(); const t0 = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
      const iv = setInterval(() => { if (G.drone.state === 'fly') { clearInterval(iv); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' })); res(performance.now() - t0); } }, 20); })""")
    print('crash to flying again with a key held: %.0f ms' % t)
    # the finish: every gate passed, a first time then a slower one (the delta to the record)
    for tt in (371.4, 380.2):
        await page.evaluate("window.__tarpin.resumePlay()"); await page.wait_for_timeout(300)
        await page.evaluate(f"(() => {{ const G = window.__game; G.game.time = {tt}; G.game.splits = G.world.gates.map((g, i) => 15 * (i + 1)); G.game.next = G.world.gates.length; G.finishRun(); }})()")
        await page.wait_for_timeout(1200)
    await shot(page, '14-results')
    print('result', await page.evaluate("document.getElementById('result').innerText.replace(/\\n/g, ' | ')"), 'buttons', await page.evaluate("[...document.querySelectorAll('#menu .actions .btn')].filter((b) => b.offsetParent).map((b) => b.textContent)"))
    if await page.locator('#btn-replay').is_visible():
        await page.locator('#btn-replay').click(); await page.wait_for_timeout(2500); await shot(page, '15-replay')
        print('race strip in replay', await page.locator('#root >> text=Cap sur').count())
        await page.keyboard.press('Escape'); await page.wait_for_timeout(800)
    # a newer deploy: the page notices it when it comes back to the front
    await page.route('**/version.json*', lambda r: r.fulfill(status=200, body='{"id":"une-autre-version"}', content_type='application/json'))
    await page.goto('http://game.test/play.html'); await page.wait_for_timeout(4000)                 # a page of its own: the check waits a minute between two looks
    await page.evaluate("window.dispatchEvent(new Event('focus'))"); await page.wait_for_timeout(1500)
    await shot(page, '16-new-version')
    print('notice', await page.locator('text=Nouvelle version disponible').count())

if os.environ.get('PHONE', '1') == '1':
    br = page.context.browser
    await page.goto('about:blank')          # the computer's page stops drawing: a phone has the GPU to itself (with the city still flying there, the phone's first build, sliced on its frames, crawled past 40 s)
    for (w, h, n) in [(390, 844, 'phone-port'), (844, 390, 'phone-land')]:
        ctx = await br.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, device_scale_factor=2)
        pg = await ctx.new_page(); await pg.route('**/*', serve)
        await pg.goto('http://game.test/play.html?lieu=vieux-port&nouveau=1&accueil=1'); await pg.wait_for_timeout(1500); await shot(pg, n + '-1-loading')
        await wait_state(pg, 'menu', 40); await pg.wait_for_timeout(1500); await shot(pg, n + '-2-home')
        b = pg.locator('#menu-quick button', has_text='Circuits').first
        if await b.count(): await b.tap(); await pg.wait_for_timeout(600); await shot(pg, n + '-3-circuits'); await pg.locator('#root button[aria-label="Fermer"]').first.tap(); await pg.wait_for_timeout(300)
        await pg.locator('#btn-play').tap(); await pg.wait_for_timeout(2000)
        await shot(pg, n + '-4-fly')
        await pg.locator('#bv-go').tap(); await pg.wait_for_timeout(400); await shot(pg, n + '-5-fly-nocard')
        await pg.locator('#btn-menu').tap(); await pg.wait_for_timeout(600); await shot(pg, n + '-6-pause')
        await ctx.close()
