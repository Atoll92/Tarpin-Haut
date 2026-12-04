# « Feu de garrigue » (4 December 2026): the experimental wildfire mission of game-src/56-feu.js.
#  PART=sim     the automaton by itself, on made-up grids (flat and even fuel; a slope) and on the real one: downwind faster than upwind,
#               uphill faster than downhill, the same seed gives the same fire, another seed another one; rock, sea, roads and houses
#               never burn; the area in hectares is the count of cells × 36 m²; cost of a step.
#  PART=play    ?mission=feu&scenario=goudes opens the mission (sky, wind, the cannon as an extinguisher in the Parc's core); a grenade
#               fired by script at a cell puts cells out and wets the others; one fired with the F key from above the fire; the tank
#               empties, fills when skimming the sea (not when hovering, not over land); « Quitter la mission » gives everything back.
#  PART=ends    the three ends: the village reached (nobody fights), the fire out (every flame doused by script), the time up; the
#               result screen, the record kept on the device.
#  PART=bot     a scripted pilot (carried at SPEED units/s, a grenade every 0.22 s on the head of the fire, the tank filled over the
#               nearest sea) plays each scenario: can it be won, with how many hectares.
#  PART=perf    per-frame cost of the simulation and of the picture (the module's own timers; frames drawn and waited for with
#               gl.finish, with the fire shown and hidden).
#  PART=lite    a light build (?lite=1, as a phone): no menu block, the mission refused, nothing built.
#  PART=shots   stills: the front by day and by night, the burnt ground, a hit, the scooping, the menu, the choice, the result.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k76.py        (PART=all by default; SCEN=goudes,callelongue,nuit for bot)
import json, os, base64
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
PART = os.environ.get('PART', 'all'); SPEED = float(os.environ.get('SPEED', '9')); fails = []
def check(name, ok, info=''):
    print('PASS' if ok else 'FAIL', name, info)
    if not ok: fails.append(name)
async def ready():
    for n in range(150):
        await page.wait_for_timeout(2000)
        if await page.evaluate("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): return n
async def boot(q='lieu=goudes'):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); return await ready()
async def mission(sc, wait=1200):
    r = await J("__tarpin.missions.feu('%s')" % sc); await page.wait_for_timeout(wait); return r
async def wait_on(n=60):
    for k in range(n):
        if await J("__game.feug.on && !!__game.feug.sim"): return True
        await page.wait_for_timeout(1000)
    return False
STATE = """(() => { const G = __game, F = G.feug, s = F.sim, g = F.g; return !s ? { on: F.on } : { on: F.on, over: F.over, t: s.tick / 4, nb: s.nb, burnt: s.burnt, ha: +G.feugHa(s.burnt, g).toFixed(3), touched: s.touched, threat: s.threat, tank: +F.tank.toFixed(2), shots: F.shots, hits: F.hits, state: G.game.state, amb: G.amb.id, combat: G.settings.combat, flames: F.nFlames, chunks: F.chunks.size }; })()"""
# the drone set looking at the middle of the flames: [to the side of the wind, downwind, above the ground] in units
VIEW = """(([side, back, up]) => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m; let sx = 0, sz = 0, n = 0; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; sx += g.x0 + (i % m + .5) * g.cs; sz += g.x0 + ((i / m | 0) + .5) * g.cs; n++; } if (!n) return null;
  const cx = sx / n + F.off.x, cz = sz / n + F.off.z, W = G.amb.uni.uWindDir.value, px = cx + W.x * back - W.y * side, pz = cz + W.y * back + W.x * side, y = Math.max(G.world.groundAt(px, pz), G.world.groundAt(cx, cz), g.seaY) + up;
  G.placeDrone(new G.THREE.Vector3(px, y, pz), Math.atan2(-(cx - px), -(cz - pz)), false); G.drone.vel.set(0, 0, 0); return [+px.toFixed(1), +y.toFixed(1), +pz.toFixed(1), n]; })"""
async def shot(name, view=None, wait=900):
    if view:
        for k in range(3): await J(VIEW + "(%s)" % json.dumps(view)); await page.wait_for_timeout(wait // 3)
    await page.screenshot(path='/home/claude/test/k76-%s.jpg' % name, type='jpeg', quality=88); print('still', name)
async def forward(sec, speed=8):
    await page.evaluate("__game.feug.speed = %d" % speed); await page.wait_for_timeout(int(sec * 1000 / speed)); await page.evaluate("__game.feug.speed = 1")

if PART in ('all', 'sim'):
    print('boot', await boot()); print('mission', await mission('goudes'), await wait_on())
    r = await J("""(() => { const G = __game, F = G.feug, R = {};
      // a made-up grid: m × m cells of 1.5 units, even fuel, flat or a plane rising to the east at `tan`
      const fake = (m, tan) => { const N = m * m, g = { m, N, S: 4, cs: 1.5, x0: 0, H: new Float32Array(N), fuel: new Uint8Array(N), kind: new Uint8Array(N), pine: new Uint8Array(N), near: new Uint16Array(N), nd: new Uint8Array(N).fill(255), nh: 0, seaY: -1, area: 36 };
        for (let r = 1; r < m - 1; r++) for (let c = 1; c < m - 1; c++) { g.fuel[r * m + c] = 200; g.kind[r * m + c] = 1; } for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) g.H[r * m + c] = c * 1.5 * tan; return g; };
      const run = (g, seed, wx, wz, V, sec) => { const s = G.feugSim(g, seed, false), m = g.m, i0 = (m >> 1) * m + (m >> 1); G.feugIgnite(s, i0); for (let k = 0; k < sec * 4; k++) G.feugTick(s, wx, wz, V, Infinity);
        let e = 0, w = 0, n = 0, so = 0; for (let i = 0; i < g.N; i++) if (s.st[i]) { const dc = i % m - (m >> 1), dr = (i / m | 0) - (m >> 1); if (dc > e) e = dc; if (-dc > w) w = -dc; if (dr > so) so = dr; if (-dr > n) n = -dr; } return { e, w, n, s: so, burnt: s.burnt, nb: s.nb, st: s.st }; };
      // 1. wind to the south (+z), mistral strength: the reach downwind, upwind and across, mean of 6 seeds, after 90 s
      let dn = 0, up = 0, fl = 0; for (let k = 0; k < 6; k++) { const a = run(fake(241, 0), 100 + k, 0, 1, 1, 90); dn += a.s; up += a.n; fl += (a.e + a.w) / 2; } R.wind = { down: dn / 6 * 6, up: up / 6 * 6, flank: fl / 6 * 6, speedDown: +(dn / 6 * 6 / 90).toFixed(2) };
      let d2 = 0, u2 = 0; for (let k = 0; k < 6; k++) { const a = run(fake(241, 0), 100 + k, 0, 1, 0.2, 180); d2 += a.s; u2 += a.n; } R.breeze = { down: d2, up: u2 };
      // 2. no wind, a slope of 30° rising to the east: uphill against downhill, after 180 s
      let uh = 0, dh = 0; for (let k = 0; k < 6; k++) { const a = run(fake(241, Math.tan(Math.PI / 6)), 200 + k, 0, 1, 0, 180); uh += a.e; dh += a.w; } R.slope = { up: uh, down: dh };
      // 3. the same seed twice, another seed
      const A = run(fake(161, 0), 7, 0.6, 0.8, 1, 60), B = run(fake(161, 0), 7, 0.6, 0.8, 1, 60), C = run(fake(161, 0), 8, 0.6, 0.8, 1, 60); let same = A.burnt === B.burnt; for (let i = 0; i < A.st.length && same; i++) if (A.st[i] !== B.st[i]) same = false; R.seed = { same, a: A.burnt, c: C.burnt };
      // 4. the real grid: the unfought fire to its end; what burnt, by kind of cell; the area
      const g = F.g, sh = F.shadow, t0 = performance.now(); G.feugShadowStep(Infinity); R.shadowMs = +(performance.now() - t0).toFixed(1);
      const kinds = [0, 0, 0, 0, 0, 0], all = [0, 0, 0, 0, 0, 0]; let n = 0, nofuel = 0; for (let i = 0; i < g.N; i++) { all[g.kind[i]]++; if (sh.st[i]) { n++; kinds[g.kind[i]]++; if (!g.fuel[i]) nofuel++; } }
      R.real = { cells: n, burnt: sh.burnt, kinds, all, nofuel, ha: G.feugHa(sh.burnt, g), area: g.area, cellMetres: g.cs * g.S, haByHand: n * 36 / 10000, ticks: sh.tick, touched: sh.touched, spots: sh.spots, grid: g.m, burnable: g.burnable, land: g.land, houses: g.nh };
      // 5. the cost of a step with a large front: the shadow's own fire, 200 steps more on a copy of its state
      const s2 = G.feugSim(g, 5, false); s2.st.set(sh.st); s2.end.set(sh.end); s2.burn = sh.burn.slice(); s2.nb = sh.nb; s2.tick = sh.tick; const nb0 = s2.nb, t1 = performance.now(); for (let k = 0; k < 200; k++) G.feugTick(s2, F.w0.x, F.w0.z, F.w0.V, Infinity); R.step = { burning: nb0, msPerStep: +((performance.now() - t1) / 200).toFixed(4) };
      return R; })()""")
    print('sim', json.dumps(r))
    w = r['wind']; check('downwind faster than upwind (mistral)', w['down'] > 3 * w['up'] and w['down'] > 1.5 * w['flank'], '%d m downwind, %d m upwind, %d m across in 90 s (%.2f m/s)' % (w['down'], w['up'], w['flank'], w['speedDown']))
    check('a breeze still leans the fire', r['breeze']['down'] > r['breeze']['up'], str(r['breeze']))
    check('uphill faster than downhill', r['slope']['up'] > 1.5 * r['slope']['down'], str(r['slope']))
    check('same seed, same fire; another seed, another fire', r['seed']['same'] and r['seed']['a'] != r['seed']['c'], str(r['seed']))
    R = r['real']; check('rock, roads, sea and houses do not burn', R['kinds'][0] == 0 and R['kinds'][3] == 0 and R['kinds'][4] == 0 and R['kinds'][5] == 0 and R['nofuel'] == 0 and R['cells'] > 500, 'burnt by kind [rock, garrigue, pines, road, sea, house] %s of %s' % (R['kinds'], R['all']))
    check('hectares are cells × 36 m² of real ground', R['cells'] == R['burnt'] and abs(R['ha'] - R['haByHand']) < 1e-9 and R['area'] == 36 and R['cellMetres'] == 6, '%d cells = %.2f ha' % (R['cells'], R['ha']))
    print('unfought fire: %.1f ha in %d steps (%.0f ms of work), %d houses touched, %d embers; a step with %d cells burning: %.3f ms' % (R['ha'], R['ticks'], r['shadowMs'], R['touched'], R['spots'], r['step']['burning'], r['step']['msPerStep']))
    hud = await J("document.getElementById('fg-ha').textContent"); st = await J(STATE); print('hud', hud, st)
    check('the screen shows the hectares of the cells', hud.startswith(('%.2f' % (st['burnt'] * 36 / 10000)).replace('.', ',')[:3]), hud)

if PART in ('all', 'play'):
    print('boot by link', await boot('mission=feu&scenario=goudes'), await wait_on())
    st = await J(STATE); w = await J("[__game.amb.uni.uWindDir.value.x, __game.amb.uni.uWindDir.value.y, __game.dist.list[__game.dist.cur].id, __game.natureCoreWorld ? __game.natureCoreWorld(__game.feug.off.x + __game.feug.g.x0 + (__game.feug.sim.burn[0] % __game.feug.g.m) * 1.5, __game.feug.off.z + __game.feug.g.x0 + (__game.feug.sim.burn[0] / __game.feug.g.m | 0) * 1.5) : null, location.search]")
    print('state', st, w)
    check('?mission=feu opens the mission', st.get('on') and st['state'] == 'play' and st['amb'] == 'mistral' and st['combat'] and st['nb'] > 0 and w[2] == 'global-cal1' and 'mission' not in w[4], 'district %s, fire in the core of the Parc: %s' % (w[2], w[3]))
    # a grenade by script on the middle of the flames
    r = await J("""(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m, i = s.burn[s.nb >> 1], x = g.x0 + (i % m + .5) * g.cs, z = g.x0 + ((i / m | 0) + .5) * g.cs, nb0 = s.nb; let burning0 = 0; for (let k = 0; k < s.nb; k++) if (s.st[s.burn[k]] === 1) burning0++;
      const res = G.feugSplash(new G.THREE.Vector3(x + F.off.x, g.H[i] + F.off.y, z + F.off.z)); let out = 0, wet = 0, far = 0; const R = G.FEUG.EXT_R / g.S;
      for (let j = 0; j < g.N; j++) { const dx = g.x0 + (j % m + .5) * g.cs - x, dz = g.x0 + ((j / m | 0) + .5) * g.cs - z, d = Math.hypot(dx, dz); if (s.st[j] === 3) { out++; if (d > R) far++; } if (s.wet[j] > s.tick) { wet++; if (d > R) far++; } }
      let still = 0; for (let k = 0; k < s.nb; k++) { const j = s.burn[k]; if (s.st[j] !== 1) continue; const dx = g.x0 + (j % m + .5) * g.cs - x, dz = g.x0 + ((j / m | 0) + .5) * g.cs - z; if (Math.hypot(dx, dz) <= R) still++; }
      return { res, out, wet, far, still, burning0, cell: i, radiusM: G.FEUG.EXT_R, tex: [F.tex.image.data[i * 4], F.tex.image.data[i * 4 + 1], F.tex.image.data[i * 4 + 2]] }; })()""")
    print('grenade by script', r)
    check('a grenade puts the cells under it out and wets the rest', r['res'] and r['res']['out'] >= 1 and r['out'] == r['res']['out'] and r['wet'] == r['res']['wet'] and r['far'] == 0 and r['still'] == 0 and r['tex'][1] == 0 and r['tex'][2] == 255, '%d cells out, %d wet, within %d m' % (r['out'], r['wet'], r['radiusM']))
    # wet cells hold: 20 s of fire later none of them burns
    wetk = await J("(() => { const s = __game.feug.sim, a = []; for (let j = 0; j < s.wet.length; j++) if (s.wet[j] > s.tick) a.push(j); window.__wet = a; return a.length; })()")
    await forward(20); held = await J("(() => { const s = __game.feug.sim; let lit = 0; for (const j of window.__wet) if (s.st[j]) lit++; return lit; })()")
    check('wet cells resist', wetk > 0 and held == 0, '%d wet cells, %d caught fire in 20 s' % (wetk, held))
    # the cannon itself: over the flames, F held
    await J(VIEW + "([0, 0, 7])"); await page.wait_for_timeout(300)
    b = await J(STATE); await page.keyboard.down('f');
    for k in range(8): await J(VIEW + "([0, -1.5, 7])"); await page.wait_for_timeout(150)
    mid = await J("({ shells: __game.cannon.shells.filter((s) => s.eau).length, ring: __game.feug.ring.visible })")
    await page.keyboard.up('f'); await page.wait_for_timeout(2500); a = await J(STATE); last = await J("__game.feug.last")
    print('cannon', b['tank'], '->', a['tank'], 'shots', a['shots'] - b['shots'], 'hits', a['hits'] - b['hits'], mid, last)
    check('the cannon fires extinguisher grenades in the core of the Parc', a['shots'] > b['shots'] and a['tank'] < b['tank'] and (mid['shells'] > 0 or a['hits'] > b['hits']) and mid['ring'], '%d grenades, %d cells put out' % (a['shots'] - b['shots'], a['hits'] - b['hits']))
    await page.keyboard.down('f');
    for k in range(30):
        await J(VIEW + "([0, -1.5, 7])"); await page.wait_for_timeout(150)
        if (await J(STATE))['tank'] < 1: break
    await page.wait_for_timeout(600); e = await J(STATE); n0 = e['shots']; await page.wait_for_timeout(800); e2 = await J(STATE); await page.keyboard.up('f')
    check('an empty tank fires nothing', e['tank'] < 1 and e2['shots'] == n0, 'tank %.2f after %d grenades' % (e['tank'], e['shots']))
    # scooping: over land nothing, hovering over the sea nothing, skimming fills
    SEA = """(([vx, up]) => { const G = __game, F = G.feug, g = F.g, m = g.m; if (!window.__sea) { const dc = Math.floor((G.drone.pos.x - F.off.x - g.x0) / g.cs), dr = Math.floor((G.drone.pos.z - F.off.z - g.x0) / g.cs); let best = -1, bd = 1e9;
        for (let r = 6; r < m - 6; r += 2) for (let c = 6; c < m - 6; c += 2) { const i = r * m + c; if (g.kind[i] !== 4 || g.kind[i - 5] !== 4 || g.kind[i + 5] !== 4 || g.kind[i - 5 * m] !== 4 || g.kind[i + 5 * m] !== 4) continue; const d = (c - dc) ** 2 + (r - dr) ** 2; if (d < bd) { bd = d; best = i; } } window.__sea = [g.x0 + (best % m + .5) * g.cs + F.off.x, g.x0 + ((best / m | 0) + .5) * g.cs + F.off.z]; }
      const d = G.drone; d.pos.set(window.__sea[0], g.seaY + F.off.y + up, window.__sea[1]); d.vel.set(vx, 0, 0); d.landed = false; return F.tank; })"""
    t0 = (await J(STATE))['tank']
    for k in range(8): await J(VIEW + "([0, 0, 1.5])"); await page.wait_for_timeout(100)
    t1 = (await J(STATE))['tank']
    for k in range(10): await J(SEA + "([0, 1])"); await page.wait_for_timeout(100)
    t2 = (await J(STATE))['tank']
    for k in range(10): await J(SEA + "([4, 6])"); await page.wait_for_timeout(100)
    t3 = (await J(STATE))['tank']
    for k in range(34):
        await J(SEA + "([4, 1])"); await page.wait_for_timeout(100)
        if k == 6: await page.screenshot(path='/home/claude/test/k76-ecopage.jpg', type='jpeg', quality=88)
    t4 = (await J(STATE))['tank']; print('tank: start %.2f, low over land %.2f, hovering on the sea %.2f, 24 m over the sea %.2f, skimming %.2f' % (t0, t1, t2, t3, t4))
    check('the tank fills by skimming the sea only', t0 < 1 and t1 == t0 and t2 == t0 and t3 == t0 and t4 == 12, '%.2f -> %.2f' % (t0, t4))
    # « Quitter la mission »
    before = await J("({ amb: __game.feug.prev.amb, wind: [__game.feug.prev.wind.x, __game.feug.prev.wind.y], combat: __game.feug.prev.combat })")
    await page.keyboard.press('Escape'); await page.wait_for_timeout(700); q = await J("({ state: __game.game.state, quit: !document.getElementById('feug-quit').hidden })")
    await shot('pause'); await page.evaluate("document.getElementById('feug-quit').click()"); await page.wait_for_timeout(600)
    af = await J("({ on: __game.feug.on, amb: __game.amb.id, wind: [__game.amb.uni.uWindDir.value.x, __game.amb.uni.uWindDir.value.y], combat: __game.settings.combat, grp: !!__game.scene.getObjectByName('feu-de-garrigue'), hud: document.getElementById('feug-hud').hidden, cls: document.body.classList.contains('feug-on'), shells: __game.cannon.shells.length })")
    print('quit', q, before, af)
    check('« Quitter la mission » gives back the sky, the wind and the cannon', q['quit'] and not af['on'] and af['amb'] == before['amb'] and abs(af['wind'][0] - before['wind'][0]) < 1e-6 and af['combat'] == before['combat'] and not af['grp'] and af['hud'] and not af['cls'])
    # the cannon's rule in the core is back: combat on, a shot asked: no shell
    r = await J("""(async () => { const G = __game; G.resumeGame(); G.settings.combat = true; const d = G.drone, n0 = G.cannon.shells.length, core = G.natureCoreWorld(d.pos.x, d.pos.z); d.landed = false; d.pos.y += 5; G.keys.add('KeyF'); await new Promise((r) => setTimeout(r, 700)); G.keys.delete('KeyF'); const n1 = G.cannon.shells.length; G.settings.combat = false; return { core, n0, n1 }; })()""")
    print('after the mission', r)
    if r['core']: check('no cannon in the core of the Parc after the mission', r['n1'] == r['n0'], str(r))
    else: print('NOTE the drone was not in the core after the mission, the refusal was not tested here')

if PART in ('all', 'ends'):
    print('boot', await boot())
    # 1. nobody fights: the village
    print('mission', await mission('goudes'), await wait_on())
    for k in range(70):
        await forward(8, 16); st = await J(STATE)
        if st['over']: break
    fin = await J("({ shown: !document.getElementById('feug-fin').hidden, titre: document.getElementById('fgf-titre').textContent, gros: document.getElementById('fgf-gros').textContent, detail: document.getElementById('fgf-detail').textContent, res: __game.feug.result, rec: localStorage.getItem('tarpin-feu-goudes') })")
    print('end 1', st, fin); await page.wait_for_timeout(400); await shot('fin-village')
    check('the village reached ends the mission (lost)', st['over'] == 'village' and st['touched'] >= 3 and fin['shown'] and st['state'] == 'paused' and fin['rec'] is None and fin['res']['stars'] == 0, fin['titre'] + ' · ' + fin['gros'])
    # 2. « Rejouer », then every flame doused by script until none is left: won
    await page.evaluate("document.getElementById('fgf-rejouer').click()"); await page.wait_for_timeout(2500); print('again', await wait_on(), await J(STATE))
    await forward(20)
    for k in range(40):
        st = await J("""(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] === 1) G.feugDouse(s, g.x0 + (i % m + .5) * g.cs, g.x0 + ((i / m | 0) + .5) * g.cs, 3); } return { nb: s.nb, over: F.over }; })()""")
        await page.wait_for_timeout(400)
        if st['over']: break
    st = await J(STATE); fin = await J("({ shown: !document.getElementById('feug-fin').hidden, titre: document.getElementById('fgf-titre').textContent, gros: document.getElementById('fgf-gros').textContent, detail: document.getElementById('fgf-detail').textContent, etoiles: document.getElementById('fgf-etoiles').textContent, res: __game.feug.result, rec: JSON.parse(localStorage.getItem('tarpin-feu-goudes') || 'null') })")
    print('end 2', st, fin); await page.wait_for_timeout(400); await shot('fin-eteint')
    R = fin['res'] or {}
    check('the fire out ends the mission (won), hectares saved against the unfought fire', st['over'] == 'eteint' and fin['shown'] and R.get('saved', 0) > 1 and abs(R['ha'] - st['burnt'] * 36 / 10000) < 1e-3 and abs(R['haRef'] - R['ha'] - R['saved']) < 2e-3 and R['shadowDone'], fin['gros'] + ' · ' + fin['etoiles'])
    check('the record is kept on the device', fin['rec'] and abs(fin['rec']['ha'] - R['ha']) < 1e-3 and fin['rec']['stars'] == R['stars'], str(fin['rec']))
    # 3. the night scenario left alone: the time is up
    await page.evaluate("document.getElementById('fgf-accueil').click()"); await page.wait_for_timeout(800)
    await page.evaluate("document.getElementById('mission-feu').click()"); await page.wait_for_timeout(500); await shot('choix')
    lst = await J("[...document.querySelectorAll('.fgc-b')].map((b) => b.textContent)"); print('choice', lst)
    check('the choice of a scenario shows three, with the record', len(lst) == 3 and 'Record' in lst[0], '')
    await page.evaluate("document.querySelector('.fgc-b[data-id=nuit]').click()"); await page.wait_for_timeout(3000); print('night', await wait_on(), await J(STATE))
    for k in range(70):
        await forward(8, 16); st = await J(STATE)
        if st['over']: break
    fin = await J("({ titre: document.getElementById('fgf-titre').textContent, gros: document.getElementById('fgf-gros').textContent, res: __game.feug.result })"); print('end 3', st, fin); await shot('fin-temps')
    check('the time up ends the mission', st['over'] in ('temps', 'village') and st['amb'] == 'nuit', '%s · %s' % (st['over'], fin['gros']))

BOT = """(async ([speed, maxSec]) => { const G = __game, F = G.feug, g = F.g, m = g.m, s = F.sim, V3 = G.THREE.Vector3, W = G.amb.uni.uWindDir.value, R = G.FEUG.EXT_R / g.S, log = { trips: 0, shots: 0, t: [] };
  const pos = G.drone.pos.clone(); let mode = 'attack', sea = null, cd = 0, last = performance.now();
  const seaNear = () => { const dc = Math.floor((pos.x - F.off.x - g.x0) / g.cs), dr = Math.floor((pos.z - F.off.z - g.x0) / g.cs); let best = -1, bd = 1e9; for (let r = 4; r < m - 4; r += 2) for (let c = 4; c < m - 4; c += 2) { const i = r * m + c; if (g.kind[i] !== 4 || g.kind[i - 3] !== 4 || g.kind[i + 3] !== 4 || g.kind[i - 3 * m] !== 4 || g.kind[i + 3 * m] !== 4) continue; const d = (c - dc) ** 2 + (r - dr) ** 2; if (d < bd) { bd = d; best = i; } } return [g.x0 + (best % m + .5) * g.cs + F.off.x, g.x0 + ((best / m | 0) + .5) * g.cs + F.off.z]; };
  const target = () => { let best = -1, bs = -1e9; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] !== 1) continue; let edge = false; for (let d = 0; d < 8; d++) { const j = i + [1, 1, 0, -1, -1, -1, 0, 1][d] + [0, 1, 1, 1, 0, -1, -1, -1][d] * m; if (!s.st[j] && g.fuel[j]) { edge = true; break; } } if (!edge) continue;
      const x = g.x0 + (i % m + .5) * g.cs + F.off.x, z = g.x0 + ((i / m | 0) + .5) * g.cs + F.off.z, sc = (x * W.x + z * W.y) * 1.0 - Math.hypot(x - pos.x, z - pos.z) * 0.6 + (g.near[i] ? (9 - g.nd[i]) * 6 : 0); if (sc > bs) { bs = sc; best = i; } } return best; };
  while (!F.over && s.tick / 4 < maxSec) { await new Promise((r) => setTimeout(r, 50)); const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000) * (F.speed || 1); last = now; cd -= dt; if (G.game.state !== 'play') continue;
    let tx, tz, ty;
    if (mode === 'attack' && F.tank < 1) { mode = 'fill'; sea = seaNear(); log.trips++; }
    if (mode === 'fill') { tx = sea[0]; tz = sea[1]; ty = g.seaY + F.off.y + 1; if (F.tank >= G.FEUG.TANK) mode = 'attack'; }
    let i = -1; if (mode === 'attack') { i = target(); if (i < 0) { continue; } tx = g.x0 + (i % m + .5) * g.cs + F.off.x; tz = g.x0 + ((i / m | 0) + .5) * g.cs + F.off.z; ty = g.H[i] + F.off.y + 7; }
    const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz), step = Math.min(d, speed * dt); if (d > 1e-6) { pos.x += dx / d * step; pos.z += dz / d * step; } pos.y += (ty - pos.y) * Math.min(1, dt * 3);
    if (mode === 'fill' && d < 3) { const a = now / 1000 * 1.2; pos.x = sea[0] + Math.cos(a) * 2.5; pos.z = sea[1] + Math.sin(a) * 2.5; G.drone.vel.set(-Math.sin(a) * 3, 0, Math.cos(a) * 3); } else G.drone.vel.set(d > 1e-6 ? dx / d * speed : 0, 0, d > 1e-6 ? dz / d * speed : 0);
    G.drone.pos.copy(pos); G.drone.landed = false;
    if (mode === 'attack' && d < 1.5 && cd <= 0 && F.tank >= 1) { F.tank -= 1; F.shots++; cd = G.FEUG.CD; log.shots++; G.feugSplash(new V3(tx, g.H[i] + F.off.y, tz)); } }
  return { ...log, over: F.over, t: (s.tick - s.t0) / 4, res: F.result }; })"""
if PART in ('all', 'bot'):
    print('boot', await boot())
    for sc in os.environ.get('SCEN', 'goudes,callelongue,nuit').split(','):
        print('mission', sc, await mission(sc, 2500), await wait_on())
        fs = int(os.environ.get('BOTSPEED', '4')); await page.evaluate("__game.feug.speed = %d" % fs)
        r = await J(BOT + "([%f, 600])" % SPEED); res = r.get('res') or {}
        print('bot', sc, { k: r[k] for k in ('trips', 'shots', 'over', 't') }, { k: res.get(k) for k in ('ha', 'haRef', 'saved', 'stars', 'touched', 'housesRef', 'hits') })
        await page.wait_for_timeout(500); await shot('bot-fin-' + sc)
        check('a scripted pilot at %g units/s puts the fire of « %s » out' % (SPEED, sc), r['over'] == 'eteint', '%s in %ds: %.1f ha burnt, %.1f saved, %d refills' % (r['over'], r['t'], res.get('ha', -1), res.get('saved', -1), r['trips']))
        await page.evaluate("document.getElementById('fgf-accueil').click()"); await page.wait_for_timeout(800)

if PART in ('all', 'perf'):
    print('boot', await boot()); print('mission', await mission('goudes'), await wait_on())
    idle = await J("(() => { const G = __game, F = G.feug; G.feugStop(); const t0 = performance.now(); for (let k = 0; k < 100000; k++) G.feugFrame(0.016); return (performance.now() - t0) / 100000; })()")
    print('feugFrame with no mission: %.6f ms a call' % idle); check('nothing per frame when no mission is on', idle < 0.001, '')
    print('mission', await mission('goudes', 2500), await wait_on())
    for label, ff in (('start', 0), ('after 2 min', 120), ('after 4 min', 120)):
        if ff: await forward(ff, 8)
        await J(VIEW + "([40, 30, 18])"); await page.wait_for_timeout(500)
        await page.evaluate("(() => { const F = __game.feug; F.stats = { sim: 0, vis: 0, shadow: 0, n: 0, worst: 0, build: F.stats.build }; })()")
        for k in range(10): await J(VIEW + "([40, 30, 18])"); await page.wait_for_timeout(300)
        st = await J(STATE); s = await J("__game.feug.stats"); n = max(1, s['n'])
        print('%s: %d cells burning, %d flames, %d ground chunks, %.2f ha | a frame: simulation %.3f ms, shadow %.3f ms, picture upkeep %.3f ms (mean of %d frames), worst frame of the module %.2f ms' % (label, st['nb'], st['flames'], st['chunks'], st['ha'], s['sim'] / n, s['shadow'] / n, s['vis'] / n, n, s['worst']))
        if st['over']: break
        # frame() arms the next animation frame itself: that is switched off for the loop, or 120 more loops would run afterwards
        BUSY = "(() => { const G = __game, gl = G.renderer.getContext(), t = [], raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; try { for (let i = 0; i < 120; i++) { const a = performance.now(); G.frame(a); gl.finish(); t.push(performance.now() - a); } } finally { window.requestAnimationFrame = raf; } t.sort((a, b) => a - b); return { mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[60].toFixed(2), p95: +t[114].toFixed(2) }; })()"
        for r in range(2):
            a = await J(BUSY); await page.evaluate("__game.feug.grp.visible = false"); b = await J(BUSY); await page.evaluate("__game.feug.grp.visible = true")
            print('   frame drawn and waited for (120 frames): fire shown', a, '· fire hidden', b)
    print('build of the mission (grid, picture): %.0f ms' % s['build'])
    await J(VIEW + "([0, 8, 5])"); await page.wait_for_timeout(600)
    a = await J(BUSY); await page.evaluate("__game.feug.grp.visible = false"); b = await J(BUSY); await page.evaluate("__game.feug.grp.visible = true"); print('   in the smoke, 20 m over the flames: fire shown', a, '· hidden', b)
    info = await J("(() => { const r = __game.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, geo: r.memory.geometries, tex: r.memory.textures }; })()"); print('renderer', info)

if PART in ('all', 'shots'):
    print('boot', await boot())
    await page.evaluate("(() => { const m = document.getElementById('menu'); m.scrollTop = 0; const b = document.getElementById('missions'); if (b) b.scrollIntoView({ block: 'center' }); })()"); await page.wait_for_timeout(400); await shot('menu')
    print('mission', await mission('goudes', 3000), await wait_on()); await shot('depart')
    await forward(45, 8)
    await shot('front-jour', [0, 55, 14]); await shot('flanc-jour', [70, 10, 22]); await shot('loin-jour', [160, 120, 60]); await shot('pres-jour', [0, 20, 6]); await shot('sol-brule', [0, -45, 30])
    # a hit: four grenades on the head of the fire, the picture half a second later
    await shot('avant-tir', [55, -5, 12])
    await J("""(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m, d = G.drone.pos, best = []; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] !== 1) continue; best.push([Math.hypot(g.x0 + (i % m + .5) * g.cs + F.off.x - d.x, g.x0 + ((i / m | 0) + .5) * g.cs + F.off.z - d.z), i]); } best.sort((a, b) => a[0] - b[0]);
      for (let q = 0; q < 4; q++) { const i = best[Math.min(best.length - 1, 2 + q * 9)][1]; G.feugSplash(new G.THREE.Vector3(g.x0 + (i % m + .5) * g.cs + F.off.x, g.H[i] + F.off.y + 0.3, g.x0 + ((i / m | 0) + .5) * g.cs + F.off.z)); } return best.length; })()""")
    await page.wait_for_timeout(450); await page.screenshot(path='/home/claude/test/k76-tir.jpg', type='jpeg', quality=88); await page.wait_for_timeout(1500); await page.screenshot(path='/home/claude/test/k76-apres-tir.jpg', type='jpeg', quality=88); print('still tir')
    await page.evaluate("document.getElementById('fgf-accueil') && __game.feugStop(); __game.goHome && 0")
    print('mission', await mission('nuit', 3000), await wait_on()); await forward(60, 8)
    await shot('front-nuit', [0, 45, 12]); await shot('flanc-nuit', [60, 10, 20]); await shot('loin-nuit', [150, 110, 55]); await shot('pres-nuit', [0, 18, 6])
    print('mission', await mission('callelongue', 3000), await wait_on()); await forward(60, 8)
    await shot('front-doree', [0, 50, 14]); await shot('loin-doree', [120, 100, 50])

if PART in ('all', 'lite'):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(9000)
    r = await J("({ hidden: document.getElementById('missions').hidden, open: await __tarpin.missions.feu('goudes'), on: __game.feug.on, mats: !!__game.feug.mats })"); print('lite', r)
    check('a light build (phones) is not offered the mission and builds nothing', r['hidden'] and r['open'] is False and not r['on'] and not r['mats'], str(r))

print('logs', [l for l in logs if 'feu' in l.lower() or 'error' in l.lower()][-10:])
print('RESULT', 'PASS' if not fails else 'FAIL ' + '; '.join(fails))
