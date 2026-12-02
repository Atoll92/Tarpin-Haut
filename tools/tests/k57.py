import json, os
# The tutorial (game-src/48-tuto.js), step by step: a first visit on a computer (?premier=1: the level a first visit opens, Marseille
# global; ?tuto=1: automated browsers get the tutorial at the first take-off like a newcomer), take-off with the keys, then each gate
# reached by putting the craft just before it and flying through with ↑, the landing on the circle, the end card, the acro step (a flip
# forced on the attitude), the door « Voler ici » and what the level gets back; « Je sais voler » and « Passer »; a hint; then a phone
# (touch, the small level of the rue d'Italie, its five gates) and the card a phone gets before the whole of Marseille.
# Pictures k57-*.png in OUT. Run: tools/tests/prepare.sh; GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k57.py
#      DESK=0 skips the computer, PHONE=0 the phone.
P = 'k57'
fails = []
def check(ok, what):
    print(('OK   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
async def shot(pg, n):
    await pg.screenshot(path=f'/home/claude/test/{P}-{n}.png')
async def ready(pg, n=150):
    for i in range(n):
        await pg.wait_for_timeout(1000)
        if await pg.evaluate("!!(window.__game && __game.world.city && __game.game.state === 'menu' && !__game.depart.busy && document.getElementById('loading').hidden)") and i > 2: return True
    return False
async def T(pg):
    return json.loads(await pg.evaluate("JSON.stringify({ on: __tuto.tuto.on, phase: __tuto.tuto.phase, next: __game.game.next, n: __game.world.gates.length, state: __game.game.state, air: __tuto.tuto.airborne, step: document.getElementById('tuto-step').textContent, line: document.getElementById('tuto-line').textContent, keys: document.getElementById('tuto-keys').innerText.replace(/\\n/g, ' '), fin: !document.getElementById('tuto-fin').hidden, play: __game.settings.play, mode: __game.settings.mode })"))
async def hold(pg, key, ms):
    await pg.keyboard.down(key); await pg.wait_for_timeout(ms); await pg.keyboard.up(key)
# put the craft a little before gate i, facing it, in the air; then fly through with ↑
async def through(pg, i, back=2.6, ms=1500, name='', side=1):
    await pg.evaluate(f"""(() => {{ const G = __game, g = G.world.gates[{i}], s = {side}, p = g.pos.clone().addScaledVector(g.n, -{back} * s); G.placeDrone(p, Math.atan2(g.n.x * s, g.n.z * s) + Math.PI, false); G.game.prev.copy(G.drone.pos); }})()""")
    await pg.wait_for_timeout(350)
    if name: await shot(pg, name)
    await pg.keyboard.down('ArrowUp')
    for _ in range(ms // 100):
        await pg.wait_for_timeout(100)
        if await pg.evaluate(f"__game.game.next > {i} || __tuto.tuto.phase !== 'gates'"): break
    await pg.keyboard.up('ArrowUp')
    ok = await pg.evaluate(f"__game.game.next > {i} || __tuto.tuto.phase !== 'gates'")
    if not ok and side == 1 and back < 2:                    # the narrow streets of the small level: a wall may stand a few metres before a gate; come from its other side
        print('  gate', i, 'blocked from the front, from the back:', await pg.evaluate(f"JSON.stringify({{ drone: __game.drone.pos.toArray().map(v => +v.toFixed(2)), v: +__game.drone.vel.length().toFixed(2) }})"))
        return await through(pg, i, back, ms, '', -1)
    if not ok: print('  gate', i, 'missed:', await pg.evaluate(f"(() => {{ const G = __game, g = G.world.gates[{i}], d = G.drone.pos; return JSON.stringify({{ next: G.game.next, gate: g.pos.toArray().map(v => +v.toFixed(2)), r: g.r, drone: d.toArray().map(v => +v.toFixed(2)), v: +G.drone.vel.length().toFixed(2), state: G.game.state, phase: __tuto.tuto.phase }}); }})()"))
    return ok
async def land(pg, name):
    await pg.evaluate("""(() => { const G = __game, p = __tuto.tuto.pad; G.placeDrone(p.clone().setY(p.y + 1.4), G.drone.yaw, false); G.game.prev.copy(G.drone.pos); })()""")
    await pg.wait_for_timeout(400); await shot(pg, name)
    await pg.keyboard.down('KeyS')
    for _ in range(60):
        await pg.wait_for_timeout(100)
        if await pg.evaluate("__tuto.tuto.phase === 'fin'"): break
    await pg.keyboard.up('KeyS')
EV = "window.__ev = []; for (const n of ['start', 'step', 'skip', 'finish', 'exit', 'astuce', 'lourd']) window.addEventListener('tuto:' + n, (e) => window.__ev.push(n + ':' + (e.detail.step || e.detail.door || e.detail.variant || '')))"

# ---- a computer, first visit
if os.environ.get('DESK', '1') == '1':
    await page.goto('http://game.test/index.html?premier=1&tuto=1', wait_until='commit', timeout=120000)
    await page.wait_for_timeout(2500); await shot(page, '00-chargement')
    print('loading teaches', await page.evaluate("document.getElementById('ld-h').textContent + ' | ' + document.getElementById('ld-keys').innerText.replace(/\\n/g, ' ')"))
    check(await ready(page), 'first visit opens a city')
    check(await page.evaluate("__game.world.cityId") == 'global', 'a first visit on a computer opens Marseille global')
    await page.evaluate(EV)
    await page.locator('#btn-play').click(); await page.wait_for_timeout(1200)
    t = await T(page); print(t)
    check(t['on'] and t['n'] == 4 and t['play'] == 'course', 'the first take-off starts the tutorial (4 gates)')
    check(await page.evaluate("document.getElementById('bienvenue').hidden"), 'no « Avant de décoller » card on top of it')
    await page.keyboard.press('KeyC'); await page.wait_for_timeout(1500)           # chase view for the pictures
    await shot(page, '01-depart')
    # take-off and forward, by hand
    await hold(page, 'KeyW', 900)
    await page.wait_for_timeout(300); t = await T(page)
    check(t['air'], 'take-off: airborne after Z'); print('prompt after take-off:', t['keys'])
    await shot(page, '02-envol')
    passed = False
    await page.keyboard.down('ArrowUp')
    for _ in range(70):
        await page.wait_for_timeout(100)
        if await page.evaluate("__game.game.next > 0"): passed = True; break
    await page.keyboard.up('ArrowUp')
    if not passed: passed = await through(page, 0)
    check(passed, 'gate 1 (take-off, forward) passed' + ('' if passed else ''))
    await page.wait_for_timeout(500); await shot(page, '03-porte1')
    for i, name in [(1, '04-virage'), (2, '05-toits'), (3, '06-plongeon')]:
        ok = await through(page, i, name=name)
        t = await T(page); check(ok, f'gate {i + 1} passed · {t["step"]}')
        await page.wait_for_timeout(600)
    await shot(page, '07-apres-plongeon')
    t = await T(page); check(t['phase'] == 'pose', 'after the last gate: the landing step, no finish screen'); print(t['line'])
    await land(page, '08-pose')
    t = await T(page); check(t['fin'] and t['phase'] == 'fin', 'landed on the circle: the end card')
    await page.wait_for_timeout(1200); await shot(page, '09-brevet')
    print('badge', await page.evaluate("localStorage.getItem('tarpin-brevet')"), 'trail', await page.evaluate("localStorage.getItem('tarpin-trainee')"))
    check(await page.evaluate("!!localStorage.getItem('tarpin-brevet') && localStorage.getItem('tarpin-trainee') === 'or'"), 'badge and golden trail kept on the device')
    # the optional acro step: a flip
    await page.locator('#tf-acro').click(); await page.wait_for_timeout(800)
    t = await T(page); check(t['phase'] == 'acro' and t['mode'] == 'acro', 'acro step offered, in acro'); await shot(page, '10-acro')
    for up in (False, True):                                                       # the attitude forced upside down, then upright, a few frames each
        for _ in range(6):
            await page.evaluate(f"(() => {{ const d = __game.drone; d.omega.set(0, 0, 0); d.quat.setFromEuler(new __game.THREE.Euler({0 if up else 3.1416}, d.yaw, 0, 'YXZ')); }})()"); await page.wait_for_timeout(50)
    await page.wait_for_timeout(300)
    t = await T(page); check(t['fin'], 'flip detected: back to the end card'); await shot(page, '11-flip')
    await page.locator('#tf-libre').click(); await page.wait_for_timeout(800)
    t = await T(page); print(t)
    check(not t['on'] and t['state'] == 'play' and t['n'] == 0, '« Voler ici »: free flight, the tutorial gone')
    check(await page.evaluate("__game.world.gateList.length") == 24 and await page.evaluate("__game.ia.n") >= 0, 'the level has its own 24 gates back')
    await page.evaluate("__tuto.tutoHint('photo')"); await page.wait_for_timeout(300); await shot(page, '12-astuce')
    print('hint', await page.evaluate("document.getElementById('toast').textContent"))
    # again from the menu: « Je sais voler » and « Passer »
    await page.keyboard.press('Escape'); await page.wait_for_timeout(500)
    await page.evaluate("__tuto.tutoStart('test')"); await page.wait_for_timeout(2500)
    t = await T(page); check(t['on'], 'the tutorial again from the pause'); await shot(page, '13-encore')
    await page.locator('#tuto-know').click(); await page.wait_for_timeout(600)
    t = await T(page); check(t['fin'], '« Je sais voler »: straight to the end card'); await shot(page, '14-sait-voler')
    await page.locator('#tf-libre').click(); await page.wait_for_timeout(400)
    await page.evaluate("__tuto.tutoStart('test')"); await page.wait_for_timeout(1500)
    await page.locator('#tuto-skip').click(); await page.wait_for_timeout(400)
    t = await T(page); check(not t['on'] and t['state'] == 'play', '« Passer »: free flight at once')
    print('events', await page.evaluate("window.__ev"))

# ---- a phone: the small level, touch prompts, five gates; and the warning before the whole city
if os.environ.get('PHONE', '1') == '1':
    import pathlib, mimetypes
    REPO = pathlib.Path(OUT).resolve().parents[1] if os.environ.get('TARPIN_TEST') is None else pathlib.Path(os.environ['TARPIN_TEST'])
    ROOTP = pathlib.Path(os.environ.get('ROOT', str(pathlib.Path(os.environ.get('TARPIN_TEST', str(pathlib.Path(OUT).parent))) / 'drone')))
    async def serve(route):
        url = route.request.url
        if url.startswith('http://game.test/'):
            f = ROOTP / (url.split('game.test/')[1].split('?')[0] or 'index.html')
            if not f.exists(): return await route.fulfill(status=404, body='')
            return await route.fulfill(path=str(f), content_type=mimetypes.guess_type(str(f))[0] or 'text/html')
        return await route.abort()
    br = page.context.browser
    ctx = await br.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
    pg = await ctx.new_page(); await pg.route('**/*', serve)
    await pg.goto('http://game.test/index.html?premier=1&tuto=1', wait_until='commit', timeout=120000); await pg.wait_for_timeout(1500)
    await shot(pg, '20-tel-chargement')
    check(await ready(pg, 90), 'phone: a city opens')
    check(await pg.evaluate("__game.world.cityId") == 'marseille', 'a first visit on a phone opens the rue d\'Italie')
    await pg.evaluate(EV)
    await pg.locator('#btn-play').tap(); await pg.wait_for_timeout(1500)
    t = await T(pg); print(t)
    check(t['on'] and t['n'] == 5, 'phone: the tutorial on the small level, 5 gates')
    # a thumb on the left stick: the prompts turn to touch words
    await pg.evaluate("__game.touchAxes.active = true; __game.touchAxes.ly = 0.9"); await pg.wait_for_timeout(1200); await pg.evaluate("__game.touchAxes.ly = 0")
    await pg.wait_for_timeout(700); t = await T(pg); print('touch prompt:', t['keys'])
    check('ouce' in t['keys'], 'phone: touch prompts (thumbs)')
    await shot(pg, '21-tel-depart')
    for i in range(5):
        ok = await through(pg, i, back=1.6, ms=3500, name=f'2{2 + i}-tel-porte{i + 1}' if i in (1, 3) else '')
        check(ok, f'phone: gate {i + 1} passed')
        await pg.wait_for_timeout(300)
    await land(pg, '27-tel-pose')
    t = await T(pg); check(t['fin'], 'phone: landed, end card'); await pg.wait_for_timeout(900); await shot(pg, '28-tel-brevet')
    await pg.locator('#tf-libre').tap(); await pg.wait_for_timeout(500)
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(600)
    # the whole city from a phone: warned, not blocked
    import asyncio
    pr = asyncio.ensure_future(pg.evaluate("window.__tarpin.startDefaultRace({ courseId: 'grand-tour-marseille', withRivals: 0 }).then(() => 'done')"))
    await pg.wait_for_timeout(800)
    check(await pg.evaluate("!document.getElementById('tuto-lourd').hidden"), 'phone: a card before the whole of Marseille')
    print('card', await pg.evaluate("document.getElementById('tuto-lourd').innerText.replace(/\\n/g, ' | ')"))
    await shot(pg, '29-tel-lourd')
    await pg.locator('#tl-no').tap(); print(await pr)
    check(await pg.evaluate("__game.world.cityId") == 'marseille', '« Rester léger »: still on the small level')
    print('phone events', await pg.evaluate("window.__ev"))
    await ctx.close()

check(not fails, 'all steps')
