import json, os, pathlib
# The whole menu tree with a gamepad alone (62-manette.js) and the « Carnet de vol » (63-carnet.js), at the Steam Deck's 1280 x 800.
# A fake standard pad (navigator.getGamepads) is pressed by the test: the D-pad walks to each target (greedy: the direction of the target),
# A presses, B goes back, LB / RB change tabs, Start pauses. Checks: the ring and the focus, every launcher's window opened and closed with
# the focus given back, the Réglages fold and a slider, the start map's cursor, the flight settings page, the Carnet and its tabs, pause and
# resume with Start (no bounce), Select in flight (sticks still fly, buttons do not leak), the replay's bar, a text field's hint, nothing read
# while a radio is being assigned, the Carnet's achievement texts against desktop/steam/achievements.json.
# Run: tools/tests/prepare.sh dist; ROOT=$PWD/dist GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k86.py   (pictures k86-*.png in OUT)
REPO = pathlib.Path(os.environ.get('REPO', '.')).resolve()
FAILS = []
def ok(cond, what):
    print(('PASS ' if cond else 'FAIL ') + what)
    if not cond: FAILS.append(what)
async def shot(n): await page.screenshot(path=f'/home/claude/test/k86-{n}.png')
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def press(i, hold=90):
    await page.evaluate(f"(() => {{ const b = window.FAKE.buttons[{i}]; b.pressed = true; b.value = 1; }})()"); await page.wait_for_timeout(hold)
    await page.evaluate(f"(() => {{ const b = window.FAKE.buttons[{i}]; b.pressed = false; b.value = 0; }})()"); await page.wait_for_timeout(110)
async def axes(a):
    await page.evaluate(f"window.FAKE.axes = {json.dumps(a)}")
A, B, X, Y, LB, RB, SEL, START, UP, DOWN, LEFT, RIGHT = 0, 1, 2, 3, 4, 5, 8, 9, 12, 13, 14, 15
async def active():
    return await J("(() => { const a = document.activeElement, c = window.__game.mnt.el; const e = c && c.tagName === 'CANVAS' ? c : a; return e ? { id: e.id, tag: e.tagName, t: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 40) } : null; })()")
async def reach(sel, n=40):
    """press the D-pad toward the element matching sel until it has the focus"""
    for i in range(n):
        d = await J(f"""(() => {{ const t = [...document.querySelectorAll({json.dumps(sel)})].find((e) => e.getClientRects().length); if (!t) return 'missing';
          const G = window.__game, c = G.mnt.el && G.mnt.el.isConnected ? G.mnt.el : document.activeElement; if (c === t || (document.activeElement === t)) return 'here';
          if (!c || c === document.body) return 'down';
          const a = c.getBoundingClientRect(), b = t.getBoundingClientRect(), dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
          if (Math.abs(dy) > Math.max(8, Math.min(a.height, b.height) / 2)) return dy > 0 ? 'down' : 'up'; return dx > 0 ? 'right' : 'left'; }})()""")
        if d == 'here': return True
        if d == 'missing': print('  missing', sel); return False
        await press({'up': UP, 'down': DOWN, 'left': LEFT, 'right': RIGHT}[d], 70)
    print('  not reached', sel, await active()); return False
async def modal():
    return await J("(() => { const m = window.__game.mntScopeNow(); return m === 'hud' ? 'hud' : m ? (m.id || m.className.slice(0, 30)) : null; })()")
async def focus_in(sel):
    return await J(f"(() => {{ const s = document.querySelector({json.dumps(sel)}), a = document.activeElement; return !!s && !!a && s.contains(a); }})()")

await page.set_viewport_size({'width': 1280, 'height': 800})
await page.add_init_script("""window.FAKE = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; navigator.getGamepads = () => [window.FAKE];""")
await page.goto('http://game.test/play.html?lieu=vieux-port')
for i in range(120):
    await page.wait_for_timeout(1000)
    st = await J("window.__tarpin ? window.__tarpin.getState() : {}")
    if st.get('city') and st.get('state') == 'menu' and i > 3 and await page.evaluate("document.getElementById('loading').hidden"): break
await page.wait_for_timeout(1500)
print('level', st.get('cityId'), 'state', st.get('state'))

# ---- the achievements' texts: the engine's table against the Steam list
steam = json.load(open(REPO / 'desktop/steam/achievements.json'))['achievements']
eng = await J("window.__game.CARNET_SUCC"); ids = await J("window.__game.succ_ && [...(window.__game.SUCC_IDS || [])]")
same = all(eng.get(a['id']) == [a['fr']['name'], a['fr']['desc'], a['en']['name'], a['en']['desc']] for a in steam) and len(eng) == len(steam)
ok(same, f'Carnet texts = achievements.json ({len(steam)} achievements)')

# ---- home: the first press shows the ring on « Décoller »
await press(DOWN)
ok(await page.evaluate("document.documentElement.classList.contains('pad-nav')"), 'ring on after the first press')
ok((await active() or {}).get('id') == 'btn-play', 'first focus on Décoller: %s' % (await active()))
await shot('01-home-focus')
# a walk down the menu: what the D-pad visits
seen = []
for i in range(30):
    await press(DOWN, 60); a = await active(); seen.append((a or {}).get('id') or (a or {}).get('t'))
print('walk down:', seen)
ok(len(set(seen)) >= 6, 'the D-pad walks the home menu (%d controls)' % len(set(seen)))
await page.evaluate("document.getElementById('menu').scrollTop = 0")

# ---- the launchers of the shell (portalled into #menu-quick, #menu-commu): open with A, close with B, focus back
for lab in ['Lieux', 'Circuits', 'Scores', 'Défi du jour', 'Communauté']:
    sel = f"#menu-quick button, #menu-commu button"
    tgt = await J(f"(() => {{ const b = [...document.querySelectorAll({json.dumps(sel)})].find((e) => e.textContent.includes({json.dumps(lab)}) && e.getClientRects().length); if (!b) return null; b.setAttribute('data-k86', {json.dumps(lab)}); return b.textContent.trim().slice(0, 30); }})()")
    if not tgt: print('  no launcher', lab); continue
    r = await reach(f'[data-k86="{lab}"]')
    ok(r, f'reach launcher « {lab} »')
    if not r: continue
    await press(A); await page.wait_for_timeout(700)
    m = await modal(); fin = await J("(() => { const m = document.querySelector('#root .fixed.inset-0'), a = document.activeElement; return !!m && m.contains(a); })()")
    ok(m is not None and m != 'menu' and fin, f'« {lab} » window open, focus inside ({m})')
    await shot('02-' + lab.split()[0].lower())
    # tabs, where there are
    tabs = await J("(() => { const g = document.querySelector('#root .fixed.inset-0 [role=tablist], #root .fixed.inset-0 [data-pad-tabs]'); return g ? [...g.querySelectorAll('[role=tab], button')].map((t) => t.getAttribute('aria-selected') || t.getAttribute('aria-pressed')) : null; })()")
    if tabs:
        await press(RB); await page.wait_for_timeout(400)
        t2 = await J("(() => { const g = document.querySelector('#root .fixed.inset-0 [role=tablist], #root .fixed.inset-0 [data-pad-tabs]'); return g ? [...g.querySelectorAll('[role=tab], button')].map((t) => t.getAttribute('aria-selected') || t.getAttribute('aria-pressed')) : null; })()")
        ok(t2 != tabs, f'RB changes the tab in « {lab} »')
    # a text field there: A gives the hint
    tf = await J("(() => { const i = [...document.querySelectorAll('#root .fixed.inset-0 input[type=text], #root .fixed.inset-0 input[type=search], #root .fixed.inset-0 input:not([type])')].find((e) => e.getClientRects().length); if (!i) return false; i.setAttribute('data-k86t', '1'); return true; })()")
    if tf and await reach('[data-k86t="1"]', 25):
        await press(A); await page.wait_for_timeout(300)
        ok('Champ de texte' in await page.evaluate("document.getElementById('toast').textContent"), f'text field hint in « {lab} »')
        await shot('02-' + lab.split()[0].lower() + '-texte')
    await press(B); await page.wait_for_timeout(500)
    gone = await page.evaluate("!document.querySelector('#root .fixed.inset-0')")
    back = await J(f"(() => document.activeElement && document.activeElement.getAttribute('data-k86'))()")
    ok(gone and back == lab, f'B closes « {lab} », focus back on its launcher ({back})')

# ---- the Carnet de vol, from the home screen
await page.evaluate("window.__game.succ('brevet'); window.__game.carnet.vus.add('global'); localStorage.setItem('tarpin-brevet', JSON.stringify({ date: '2026-12-04', t: 52.3, crashes: 1, where: 'vieux-port' }))")
ok(await reach('#btn-carnet'), 'reach « Carnet de vol »')
await press(A); await page.wait_for_timeout(500)
ok(await modal() == 'carnet' and await focus_in('#carnet'), 'Carnet open, focus inside')
names = []
for i in range(5):
    names.append(await page.evaluate("document.querySelector('#carnet .cn-tab[aria-selected=true]').textContent"))
    await shot(f'03-carnet-{i}')
    await press(RB); await page.wait_for_timeout(350)
print('carnet tabs:', names)
ok(await page.evaluate("document.activeElement && document.activeElement.getAttribute('aria-selected') === 'true'"), 'the focus follows the selected tab')
ok(len(set(names)) >= 4, 'RB walks the Carnet\'s four tabs')
await page.evaluate("[...document.querySelectorAll('#carnet .cn-tab')].find((t) => t.textContent.startsWith('Succès')).click()"); await page.wait_for_timeout(300)
for i in range(6): await press(DOWN, 60)
ok(await focus_in('#carnet-body'), 'D-pad reads the achievements one by one')
await shot('03-carnet-succes-focus')
counts = await J("[document.querySelectorAll('#carnet .cn-s').length, document.querySelectorAll('#carnet .cn-s.on').length]")
ok(counts[0] == len(steam) and counts[1] >= 1, f'achievements shown {counts[0]}, unlocked {counts[1]}')
await press(B); await page.wait_for_timeout(300)
ok(await page.evaluate("document.getElementById('carnet').hidden") and (await active() or {}).get('id') == 'btn-carnet', 'B closes the Carnet, focus back on its button')

# ---- the Réglages fold: open, a slider, B folds it back
ok(await reach('#menu-more > summary'), 'reach « Réglages »')
await press(A); await page.wait_for_timeout(300)
ok(await page.evaluate("document.getElementById('menu-more').open"), 'A opens Réglages')
if await reach('#vol'):
    v0 = await page.evaluate("document.getElementById('vol').value"); await press(LEFT); await press(LEFT)
    v1 = await page.evaluate("document.getElementById('vol').value"); ok(v0 != v1, f'left on the volume slider: {v0} -> {v1}')
    await press(RIGHT); await press(RIGHT)
await shot('04-reglages')
# the flight settings page (38-pro.js): open, B closes, focus back
if await reach('#btn-pro', 30):
    await press(A); await page.wait_for_timeout(500)
    ok(await modal() == 'proset' and await focus_in('#proset'), 'Réglages de vol open, focus inside')
    await shot('05-proset')
    # a radio being assigned: the pad must not move anything
    before = await active(); await page.evaluate("window.__game.pro.wiz = { timer: 0 }"); await press(DOWN); await press(DOWN); after = await active()
    await page.evaluate("window.__game.pro.wiz = null"); await page.wait_for_timeout(200)
    print('  after the radio wizard:', await J("{ own: window.__game.mnt.own, scope: (window.__game.mnt.scope || {}).id, modal: (window.__game.mntScopeNow() || {}).id, wiz: !!window.__game.pro.wiz }"))
    ok(before == after, 'nothing moves while the flight settings listen to a radio')
    await press(B); await page.wait_for_timeout(400)
    ok(await page.evaluate("document.getElementById('proset').hidden") and (await active() or {}).get('id') == 'btn-pro', 'B closes Réglages de vol, focus back (%s, %s)' % (await page.evaluate("document.getElementById('proset').hidden"), await active()))
print('  before folding', await active())
await press(B); await page.wait_for_timeout(300)
ok(not await page.evaluate("document.getElementById('menu-more').open") and (await active() or {}).get('t', '').startswith('Réglages'), 'B folds Réglages, focus on its title')
await page.evaluate("document.getElementById('menu').scrollTop = 0")

# ---- the start map: the cursor
if await reach('#btn-start', 30):
    await press(A); await page.wait_for_timeout(700)
    ok(await modal() == 'startmap', 'start map open')
    a = await active(); ok(a and a.get('id') == 'sm-canvas', f'focus on the map ({a})')
    await press(A); await page.wait_for_timeout(200)
    ok(await page.evaluate("!!window.__game.mnt.cur"), 'A on the map: the cursor')
    await axes([0.8, 0, 0, 0]); await page.wait_for_timeout(250); await axes([0, 0, 0, 0]); await page.wait_for_timeout(100)
    await press(A); await page.wait_for_timeout(300)
    pick = await J("window.__game.depart && window.__game.depart.pick")
    ok(pick is not None, f'A with the cursor picks a start: {pick}')
    await shot('06-startmap')
    await press(B); await page.wait_for_timeout(200)
    ok(not await page.evaluate("!!window.__game.mnt.cur"), 'B leaves the cursor')
    await press(B); await page.wait_for_timeout(500)
    ok(await page.evaluate("document.getElementById('startmap').hidden"), 'B closes the start map')

# ---- flight: Décoller with A, Start pauses (no bounce), B resumes
await page.evaluate("document.getElementById('menu').scrollTop = 0")
ok(await reach('#btn-play'), 'reach Décoller')
await press(A); await page.wait_for_timeout(1500)
st = await J("window.__tarpin.getState()"); ok(st.get('state') == 'play', 'A takes off')
own = await J("window.__game.mnt.own"); ok(own == 0, f'in flight the pad flies (own {own})')
await page.evaluate("window.__game.drone.state = 'fly'")
await axes([0, -1, 0, 0]); await page.wait_for_timeout(900); await axes([0, 0, 0, 0])
y1 = await J("window.__game.drone.pos.y"); print('  climbed to', y1)
await press(START, 150); await page.wait_for_timeout(500)
ok((await J("window.__tarpin.getState()")).get('state') == 'paused', 'Start pauses, and stays paused')
ok((await active() or {}).get('id') == 'btn-play', 'pause: focus on Reprendre')
await shot('07-pause')
# sticks in the pause do not fly: the pause stops the physics anyway; check that the menu took the stick (focus moved, no input)
t0 = (await J("window.__game.input")).get('throttle', 0)
await axes([0, -1, 0, 0]); await page.wait_for_timeout(300); await axes([0, 0, 0, 0]); await page.wait_for_timeout(150)
t1 = (await J("window.__game.input")).get('throttle', 0); ok(t1 == t0, f'no throttle read while paused ({t0} -> {t1})')
# the Carnet from the pause
if await reach('#btn-carnet'):
    await press(A); await page.wait_for_timeout(400); ok(await modal() == 'carnet', 'Carnet from the pause'); await shot('08-pause-carnet')
    await press(B); await page.wait_for_timeout(300); ok((await J("window.__tarpin.getState()")).get('state') == 'paused', 'closing the Carnet keeps the pause')
# Commandes (the controls card)
if await reach('#btn-help'):
    await press(A); await page.wait_for_timeout(400); ok(await modal() == 'bienvenue', 'Commandes card over the pause'); await shot('09-commandes')
    await press(B); await page.wait_for_timeout(300); ok((await active() or {}).get('id') == 'btn-help', 'B closes Commandes, focus back')
await press(B, 150); await page.wait_for_timeout(600)
ok((await J("window.__tarpin.getState()")).get('state') == 'play', 'B resumes from the pause')
# Select: the buttons of the screen; A on « Vue » changes the view and gives the pad back; the sticks keep flying meanwhile
await page.wait_for_timeout(300)
await press(SEL); await page.wait_for_timeout(300)
ok(await J("window.__game.mnt.own") == 1 and await J("window.__game.mnt.hud"), 'Select lends the D-pad to the screen\'s buttons')
await shot('10-hud')
cam0 = await J("window.__game.viewOf()")
if await reach('#btn-cam', 12):
    await press(A); await page.wait_for_timeout(300)
    ok(await J("window.__game.viewOf()") != cam0 and not await J("window.__game.mnt.hud"), 'A on « Vue » changes the view, flight gets the pad back')
await press(Y); await page.wait_for_timeout(200)
ok(await J("window.__game.viewOf()") == cam0, 'Y (change view) works again in flight')
# a replay: from the pause, its bar by pad
await page.wait_for_timeout(2500)
await press(START, 120); await page.wait_for_timeout(500)
if await page.evaluate("!document.getElementById('btn-replay').hidden") and await reach('#btn-replay'):
    await press(A); await page.wait_for_timeout(1500)
    ok((await J("window.__tarpin.getState()")).get('state') == 'replay', 'Revoir le vol by pad')
    p0 = await J("window.__game.rp.paused"); await press(X); await page.wait_for_timeout(200)
    ok(await J("window.__game.rp.paused") != p0, 'X pauses the replay')
    await shot('11-replay')
    await press(B); await page.wait_for_timeout(800)
    ok((await J("window.__tarpin.getState()")).get('state') != 'replay', 'B leaves the replay')
# home from the pause, by pad
if (await J("window.__tarpin.getState()")).get('state') == 'paused' and await reach('#btn-home'):
    await press(A); await page.wait_for_timeout(800)
    ok((await J("window.__tarpin.getState()")).get('state') == 'menu', 'Accueil by pad')
await shot('12-home-again')
# the mouse takes back: the ring goes
await page.mouse.move(600, 400); await page.mouse.move(640, 420); await page.wait_for_timeout(200)
ok(not await page.evaluate("document.documentElement.classList.contains('pad-nav')"), 'a mouse move hides the ring')
print('RESULT', 'PASS' if not FAILS else 'FAIL', len(FAILS), FAILS)
