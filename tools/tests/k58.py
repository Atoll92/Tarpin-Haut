import json, os, mimetypes, pathlib
# The course editor and the community screen (game-src/49-editeur.js, src/Communaute.tsx). Pictures e58-*.png in OUT.
#   PART=engine (default; tools/tests/prepare.sh): in Marseille global at the Vieux-Port, the editor opened, six gates dropped in flight with X,
#     one taken with H and carried, one dragged on the map, one renamed, undo and redo, the start placed, « Tester » flown through every gate
#     (back to the editor with the time), the AI check, publishing to a faked window.__tarpin.comm (pending moderation: the link at once,
#     the preview picture), then with no comm module (the link only), and the link opened in a new page (name, labels, start come back).
#   PART=react (tools/tests/prepare.sh dist; ROOT=$PWD/dist; PART=phone: only its last step, a phone opening the editor): the home screen's « Créer un parcours » and « Communauté », the tabs, a card flown
#     (its runs carry courseId c:<id>), « J'aime » only once finished, report reasons, remix into the editor, one's own courses with a hidden one,
#     the screen offline (official courses and « Crée le premier parcours »).
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k58.py   (about 4 minutes; the AI check is the long part)
PART = os.environ.get('PART', 'engine')
O = '/home/claude/test/e58-'
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
async def shot(n): await page.screenshot(path=O + n + '.png')
async def city(pg=None, want='global'):
    pg = pg or page
    for n in range(90):
        await pg.wait_for_timeout(1500)
        if await pg.evaluate(f"!!(window.__game && __game.world.city && __game.city.col && __game.world.cityId === '{want}') && !__game.depart.busy"): return True
    return False
STUB = """window.__pubs = []; window.__likes = []; window.__reports = [];
window.__tarpin.comm = {
  async commPublish(p) { window.__pubs.push(p); return { ok: true, data: { id: 'c58', slug: 'tour-du-vieux-port', statut: 'en-attente' } }; },
  async commList(o) { window.__lastList = o; return { ok: true, data: o.tri === 'records' ? [] : window.__LIST || [] }; },
  async commGet(id) { const c = (window.__LIST || []).find((x) => String(x.id) === String(id)) || window.__MINE; return c ? { ok: true, data: c } : { ok: false, reason: 'refus', message: 'introuvable' }; },
  async commLike(id) { window.__likes.push(id); return { ok: true, data: {} }; },
  async commReport(id, motif) { window.__reports.push([id, motif]); return { ok: true, data: {} }; },
  async commDelete(id) { return { ok: true, data: {} }; },
};"""

if PART == 'engine':
    await page.evaluate("localStorage.clear(); localStorage.setItem('tarpin-pilot-name', ''); __game.setLevel('global')")
    print('city', await city())
    await page.evaluate(STUB)
    await page.evaluate("__game.setDelivery(false); __game.setCraft('quad'); __game.setPlay('libre', true)")
    await page.evaluate("__tarpin.editeur.ouvrir()"); await page.wait_for_timeout(2500)
    await shot('01-editor-empty')
    print('editor open', await J("{ open: __ed.edit.open, sum: document.getElementById('ed-sum').textContent }"))
    await page.click('#ed-fly'); await page.wait_for_timeout(1500)
    print('flying', await J("{ state: __game.game.state, on: __ed.edit.on, bar: !document.getElementById('ed-bar').hidden }"))
    # six gates round the basin of the Vieux-Port, each dropped with the key X where the craft is, facing the next one
    P = [[-112, 96], [-150, 102], [-195, 97], [-236, 82], [-200, 60], [-150, 58]]
    for i, (x, z) in enumerate(P):
        nx, nz = P[(i + 1) % len(P)]
        await page.evaluate(f"""(() => {{ const G = __game, d = G.drone, y = Math.max(G.world.groundAt({x}, {z}) + 2.2, G.citySurf({x}, {z}) + 1.4); d.pos.set({x}, y, {z}); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.yaw = Math.atan2(-({nx} - {x}), -({nz} - {z})); }})()""")
        await page.keyboard.press('x'); await page.wait_for_timeout(250)
    print('dropped', await J("__ed.edit.d.gates.map((g) => [g.x, g.y, g.z, Math.round(g.yaw / Math.PI * 180)])"))
    # take gate 5 with H, carry it 3 units on, put it down with H
    g5 = await J("__ed.edit.d.gates[4]")
    await page.evaluate(f"(() => {{ const d = __game.drone; d.pos.set({g5['x']} + 1, {g5['y']}, {g5['z']}); d.vel.set(0, 0, 0); }})()"); await page.wait_for_timeout(150)
    await page.keyboard.press('h'); await page.wait_for_timeout(200)
    print('held', await J("__ed.edit.held"))
    await page.evaluate(f"(() => {{ const d = __game.drone; d.pos.set({g5['x']} - 2, {g5['y']} + 0.8, {g5['z']} - 2); d.vel.set(0, 0, 0); }})()"); await page.wait_for_timeout(300)
    await page.keyboard.press('h'); await page.wait_for_timeout(200)
    print('gate 5 moved', g5, '->', await J("(() => { const g = __ed.edit.d.gates[4]; return [g.x, g.y, g.z, __ed.edit.held]; })()"))
    # a view of the editor in flight: chase camera behind the craft, the gates, their numbers and the line
    await page.evaluate("""(() => { const G = __game, d = G.drone, g = __ed.edit.d.gates[0]; d.pos.set(g.x + 6, g.y + 3, g.z + 4); d.vel.set(0, 0, 0); d.yaw = Math.atan2(6, 4) ; G.settings.cam = 'chase'; })()""")
    await page.wait_for_timeout(2500); await shot('02-flight-editor')
    # the map (Y), gate 3 dragged 70 px east
    await page.keyboard.press('y'); await page.wait_for_timeout(2500)
    print('map', await J("{ open: __ed.edit.open, state: __game.game.state, from: __ed.edit.from }"))
    await shot('03-map')
    p3 = await J("(() => { const T = __ed.editToScreen(), g = __ed.edit.d.gates[2]; return [T.X(g.x), T.Z(g.z), g.x, g.z]; })()")
    await page.mouse.move(p3[0], p3[1]); await page.mouse.down(); await page.mouse.move(p3[0] + 30, p3[1] + 5, steps=4); await page.mouse.move(p3[0] + 70, p3[1] + 10, steps=6); await page.mouse.up()
    await page.wait_for_timeout(300)
    print('gate 3 dragged', p3[2:], '->', await J("(() => { const g = __ed.edit.d.gates[2]; return [g.x, g.z]; })()"), await page.evaluate("document.getElementById('ed-info').textContent"))
    # gate 4 chosen by a click, renamed, turned; undo the turn and the name, redo the name
    p4 = await J("(() => { const T = __ed.editToScreen(), g = __ed.edit.d.gates[3]; return [T.X(g.x), T.Z(g.z)]; })()")
    await page.mouse.click(p4[0], p4[1]); await page.wait_for_timeout(200)
    print('selected', await J("__ed.edit.sel"))
    await page.fill('#ed-lab', 'Fort Saint-Nicolas'); await page.press('#ed-lab', 'Enter'); await page.wait_for_timeout(150)
    await page.click('#ed-r'); await page.wait_for_timeout(150)
    yaw_turned = await J("Math.round(__ed.edit.d.gates[3].yaw / Math.PI * 180)")
    await page.click('#ed-undo'); await page.wait_for_timeout(100)
    await page.click('#ed-undo'); await page.wait_for_timeout(100)
    after_undo = await J("[__ed.edit.d.gates[3].label, Math.round(__ed.edit.d.gates[3].yaw / Math.PI * 180)]")
    await page.click('#ed-redo'); await page.wait_for_timeout(100)
    print('rename/turn/undo/redo', yaw_turned, after_undo, await J("[__ed.edit.d.gates[3].label, Math.round(__ed.edit.d.gates[3].yaw / Math.PI * 180)]"))
    await page.click('#ed-bg'); await page.wait_for_timeout(100)
    print('size', await J("[__ed.edit.d.gates[3].r, document.getElementById('ed-sel-info').textContent]"))
    # the first gate named too, the course named, the start placed on the quai des Belges
    p1 = await J("(() => { const T = __ed.editToScreen(), g = __ed.edit.d.gates[0]; return [T.X(g.x), T.Z(g.z)]; })()")
    await page.mouse.click(p1[0], p1[1]); await page.fill('#ed-lab', 'Quai des Belges'); await page.press('#ed-lab', 'Enter')
    await page.fill('#ed-nom', 'Tour du Vieux-Port'); await page.press('#ed-nom', 'Enter'); await page.wait_for_timeout(100)
    await page.click('#ed-dep'); sp = await J("(() => { const T = __ed.editToScreen(); return [T.X(-95), T.Z(88)]; })()"); await page.mouse.click(sp[0], sp[1]); await page.wait_for_timeout(200)
    print('named', await J("{ nom: __ed.edit.d.nom, spawn: __ed.edit.d.spawn, km: __ed.editKm(), labels: __ed.edit.d.gates.map((g) => g.label), mine: __game.circ.mine.gates.length }"))
    await page.mouse.click(p4[0] + 5, p4[1] + 5); await page.wait_for_timeout(300)
    await shot('04-map-edited')
    # « Tester »: the course raced at once; flown through its gates by hand, three, a picture, then the rest
    await page.click('#ed-test')
    for n in range(40):
        await page.wait_for_timeout(500)
        if await page.evaluate("__game.game.state === 'play' && __game.circIsOn()"): break
    print('test', await J("{ state: __game.game.state, gates: __game.world.gates.length, names: __game.world.gates.map((g) => g.name), r: __game.world.gates.map((g) => g.r), spawn: [+__game.world.spawn.pos.x.toFixed(1), +__game.world.spawn.pos.z.toFixed(1)] }"))
    thru = """(n0, n1, dt) => { const G = __game; for (let i = n0; i < n1; i++) { const g = G.world.gates[i]; G.drone.state = 'fly'; G.game.prev.copy(g.pos).addScaledVector(g.n, -0.3); G.drone.pos.copy(g.pos).addScaledVector(g.n, 0.3); G.game.time += dt; G.checkGate(); } return G.game.next; }"""
    print('passed', await page.evaluate(f"({thru})(0, 4, 7.3)"))
    await page.evaluate("(() => { const G = __game, g = G.world.gates[4], d = G.drone; d.pos.copy(G.world.gates[3].pos).addScaledVector(G.world.gates[3].n, 1.2); d.vel.set(0,0,0); d.yaw = G.world.gates[3].yaw; G.settings.cam = 'chase'; })()")
    await page.wait_for_timeout(700); await shot('05-test-flight')
    print('passed', await page.evaluate(f"({thru})(4, 6, 8.1)"))
    await page.wait_for_timeout(500); await shot('06-test-finish')
    await page.wait_for_timeout(2500)
    print('back in editor', await J("{ open: __ed.edit.open, on: __ed.edit.on, info: document.getElementById('ed-info').textContent, test: document.getElementById('ed-test').textContent }"))
    # the AI check
    await page.click('#ed-ia')
    for n in range(240):
        await page.wait_for_timeout(1000)
        if await page.evaluate("!__ed.edit.aiGen"): break
    print('ai', n, 's', await J("__ed.edit.ai"))
    await page.wait_for_timeout(300); await shot('07-ai-check')
    # a gate put inside a building: the AI must say where it is stuck; then undone (the first verdict comes back, kept by course)
    print('gate 2 into a building', await J("""(() => { const G = __game, E = __ed, g = E.edit.d.gates[1]; for (let r = 4; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
      if (G.citySurf(x, z) - G.world.groundAt(x, z) > 6 && E.edit.d.gates.every((q) => Math.hypot(q.x - x, q.z - z) > 8)) { E.edit.undo.push(JSON.stringify(E.edit.d)); g.x = x; g.z = z; g.y = G.world.groundAt(x, z) + 2; E.editSave(); return [+x.toFixed(1), +z.toFixed(1)]; } } return null; })()"""))
    await page.click('#ed-ia')
    for n in range(240):
        await page.wait_for_timeout(1000)
        if await page.evaluate("!__ed.edit.aiGen"): break
    print('ai blocked', n, 's', await J("__ed.edit.ai"))
    await page.wait_for_timeout(300); await shot('07b-ai-blocked')
    await page.click('#ed-undo'); await page.wait_for_timeout(200)
    print('undone', await J("{ g2: [__ed.edit.d.gates[1].x, __ed.edit.d.gates[1].z], ai: __ed.edit.ai && __ed.edit.ai.status }"))
    # publish: with the faked server (pending moderation), then with none
    await page.click('#ed-publish'); await page.wait_for_timeout(200)
    print('publish form', await J("{ go: !document.getElementById('ed-pub-go').disabled, what: document.getElementById('ed-pub-what').textContent }"))
    await page.click('#ed-pub-go'); await page.wait_for_timeout(200)
    print('no pilot name', await page.evaluate("document.getElementById('ed-pub-msg').textContent"))
    await page.fill('#ed-pub-pilote', 'Testeuse'); await page.wait_for_timeout(100); await shot('08-publish-form')
    await page.click('#ed-pub-go'); await page.wait_for_timeout(2500)
    print('published', await J("{ pubs: window.__pubs, rt: document.getElementById('ed-pub-rt').textContent, url: document.getElementById('ed-pub-url').value, img: !document.getElementById('ed-pub-img').hidden, mine: JSON.parse(localStorage.getItem('tarpin-commu-miens')), pilot: __tarpin.getState().pilotName }"))
    await shot('09-published')
    blob = await page.evaluate("(async () => { const b = __ed.edit.pubBlob; if (!b) return ''; const r = new FileReader(); return await new Promise((res) => { r.onload = () => res(r.result); r.readAsDataURL(b); }); })()")
    if blob:
        import base64; open(O + '10-preview.png', 'wb').write(base64.b64decode(blob.split(',')[1]))
    await page.click('#ed-pub-close')
    await page.evaluate("delete window.__tarpin.comm")
    await page.click('#ed-publish'); await page.wait_for_timeout(200); await page.click('#ed-pub-go'); await page.wait_for_timeout(1500)
    url = await page.evaluate("document.getElementById('ed-pub-url').value")
    print('offline', await J("{ rt: document.getElementById('ed-pub-rt').textContent, pubs: window.__pubs.length }"), url)
    await shot('11-offline-link')
    await page.click('#ed-pub-close'); await page.click('#ed-close'); await page.wait_for_timeout(300)
    print('closed', await J("{ open: __ed.edit.open, state: __game.game.state, circ: document.getElementById('circ-txt').textContent }"))
    # the link, opened by someone else: a fresh page that races the course with its name, labels and start
    pg = await page.context.new_page(); pg.on('pageerror', lambda e: logs.append(f'[pageerror 2] {e}'))
    async def serve(route):
        u = route.request.url
        if u.startswith('http://game.test/'):
            p = pathlib.Path(os.environ.get('ROOT', str(pathlib.Path(OUT).parent / 'drone'))) / (u.split('game.test/')[1].split('?')[0] or 'index.html')
            if not p.exists(): return await route.fulfill(status=404, body='')
            return await route.fulfill(path=str(p), content_type=mimetypes.guess_type(str(p))[0] or 'text/html')
        return await route.abort()
    await pg.route('**/*', serve)
    await pg.goto(url.replace(url.split('?')[0], 'http://game.test/index.html'))
    ok = await city(pg)
    for n in range(20):
        await pg.wait_for_timeout(500)
        if await pg.evaluate("__game.circIsOn()"): break
    print('link opened', ok, await pg.evaluate("JSON.stringify({ on: __game.circIsOn(), nom: __game.circ.cur && __game.circ.cur.nom, id: __game.circ.cur && __game.circ.cur.id, t: __game.circ.cur && __game.circ.cur.t, names: __game.world.gates.map((g) => g.name), spawn: __game.circ.cur && __game.circ.cur.spawn, recu: document.getElementById('circ-recu-txt').textContent, courseId: __tarpin.getState().courseId })"))
    await pg.wait_for_timeout(1000); await pg.screenshot(path=O + '12-link-menu.png')
    await pg.close()

if PART == 'react':
    await page.goto('http://game.test/play.html?niveau=global&d=-95,88')
    print('city', await city())
    await page.evaluate(STUB)
    lst = [
        {'id': 'k1', 'slug': 'tour-du-vieux-port', 'nom': 'Tour du Vieux-Port', 'auteur': 'Testeuse', 'niveau': 'global', 'km': 1.2, 'plays': 14, 'likes': 3, 'best': {'sec': 52.4, 'nom': 'Zou'},
         'gates': [[-112, 2.6, 96, 1.47, 'Quai des Belges'], [-150, 2.6, 102, 1.68, ''], [-195, 2.6, 97, 1.92, ''], [-236, 2.6, 82, 2.6, 'Fort Saint-Nicolas'], [-200, 2.6, 60, -1.75, ''], [-150, 2.6, 58, -1.5, 'Arrivée']], 'spawn': [-95, 88]},
        {'id': 'k2', 'slug': 'major-panier', 'nom': 'La Major par le Panier', 'auteur': 'Nono13', 'niveau': 'global', 'km': 0.9, 'plays': 5, 'likes': 1, 'best': None,
         'gates': [[-290, 5, -30, 1.4, 'La Major'], [-250, 8, -20, 1.2, ''], [-232, 8, -17, 0.4, 'Le Refuge'], [-200, 6, 20, -0.6, '']]},
    ]
    await page.evaluate("window.__LIST = " + json.dumps(lst) + "; window.__MINE = Object.assign({}, window.__LIST[0], { id: 'm1', nom: 'Mon parcours masqué', moderation: { statut: 'masque', motif: 'nom injurieux' } }); localStorage.setItem('tarpin-commu-miens', JSON.stringify([{ id: 'm1', nom: 'Mon parcours masqué', niveau: 'global', gates: 6, km: 1.2 }]))")
    await page.wait_for_timeout(800); await shot('r01-home')
    print('quick', await page.locator('#menu-commu button').all_inner_texts())
    await page.locator('#menu-commu button', has_text='Communauté').click(); await page.wait_for_timeout(800)
    await shot('r02-selection')
    print('list', await J("window.__lastList"), await page.locator('#root li').count())
    like = page.locator('#root li').first.locator('button', has_text="J'aime")
    print('like before finishing', await like.is_disabled(), await like.get_attribute('title'))
    await page.locator('#root li').first.locator('button', has_text='Signaler').click(); await page.wait_for_timeout(200); await shot('r03-report')
    await page.locator('#root button', has_text='Lieu sensible').click(); await page.wait_for_timeout(300)
    print('reported', await J("window.__reports"))
    await page.locator('#root [role=tab]', has_text='Records').click(); await page.wait_for_timeout(600); await shot('r04-records-empty')
    await page.locator('#root [role=tab]', has_text='Mes parcours').click(); await page.wait_for_timeout(800); await shot('r05-mine')
    print('mine', await page.locator('#root li').first.inner_text())
    await page.locator('#root [role=tab]', has_text='Sélection').click(); await page.wait_for_timeout(600)
    # fly the first card, with two rivals
    await page.locator('#root select[aria-label="Rivaux IA"]').select_option('2')
    await page.locator('#root li').first.locator('button', has_text='Voler').click()
    for n in range(60):
        await page.wait_for_timeout(500)
        if await page.evaluate("__game.game.state === 'play'"): break
    await page.wait_for_timeout(2500)
    print('flying', await J("{ st: __tarpin.getState().state, courseId: __tarpin.getState().courseId, nom: __tarpin.getState().circuitNom, gates: __game.world.gates.map((g) => g.name), ia: __game.ia.n, bots: __game.ia.bots.length }"))
    await shot('r06-fly-community')
    got = await page.evaluate("""new Promise((res) => { window.addEventListener('tarpin:circuit-fini', (e) => res(e.detail), { once: true }); const G = __game; for (let i = 0; i < G.world.gates.length; i++) { const g = G.world.gates[i]; G.drone.state = 'fly'; G.game.prev.copy(g.pos).addScaledVector(g.n, -0.3); G.drone.pos.copy(g.pos).addScaledVector(g.n, 0.3); G.game.time += 9; G.checkGate(); } setTimeout(() => res(null), 3000); })""")
    print('finished event', got)
    await page.wait_for_timeout(1200); await shot('r07-finished')
    await page.locator('#btn-home').click(); await page.wait_for_timeout(800)
    await page.locator('#menu-commu button', has_text='Communauté').click(); await page.wait_for_timeout(800)
    like = page.locator('#root li').first.locator('button', has_text="J'aime")
    print('like after finishing', await like.is_disabled()); await like.click(); await page.wait_for_timeout(300)
    print('liked', await J("window.__likes"), await page.locator('#root li').first.locator('button', has_text='Aimé').count())
    await page.locator('#root li').nth(1).locator('button', has_text='Remixer').click(); await page.wait_for_timeout(2500)
    print('remix', await J("{ open: __ed.edit.open, nom: __ed.edit.d.nom, remix: __ed.edit.d.remix, n: __ed.edit.d.gates.length, labels: __ed.edit.d.gates.map((g) => g.label) }"))
    await shot('r08-remix-editor')
    await page.click('#ed-close'); await page.wait_for_timeout(300)
    await page.evaluate("delete window.__tarpin.comm")
    await page.locator('#menu-commu button', has_text='Communauté').click(); await page.wait_for_timeout(800)
    await shot('r09-offline')
    print('offline', await page.locator('#root button', has_text='Crée le premier parcours').count(), await page.locator('#root button', has_text='Grand Tour').count())
    await page.locator('#root button[aria-label="Fermer"]').first.click()

if PART in ('react', 'phone'):
    br = page.context.browser
    ctx = await br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    pg = await ctx.new_page()
    async def serve(route):
        u = route.request.url
        if u.startswith('http://game.test/'):
            p = pathlib.Path(os.environ['ROOT']) / (u.split('game.test/')[1].split('?')[0] or 'index.html')
            if not p.exists(): return await route.fulfill(status=404, body='')
            return await route.fulfill(path=str(p), content_type=mimetypes.guess_type(str(p))[0] or 'text/html')
        return await route.abort()
    await pg.route('**/*', serve)
    await pg.goto('http://game.test/play.html?niveau=marseille')
    for n in range(60):
        await pg.wait_for_timeout(1000)
        if await pg.evaluate("!!(window.__game && __game.world.city && __game.world.cityId === 'marseille' && __game.game.state === 'menu')"): break
    await pg.wait_for_timeout(1000); await pg.screenshot(path=O + 'r10-phone-home.png')
    await pg.locator('#menu-commu button', has_text='Créer un parcours').tap(); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=O + 'r11-phone-editor.png')
    print('phone editor', await pg.evaluate("JSON.stringify({ open: __ed.edit.open, level: __game.world.cityId })"))
    await ctx.close()
