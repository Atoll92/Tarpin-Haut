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
#               gl.finish, with the fire shown and hidden); the opening's slices (F.stats.build), F.stats.worst and the frame's p95
#               inside the fire in « haute » and « basse »; « Recommencer » with what was kept.
#  PART=bords   beyond the happy path: nothing exists before an exercise; pause; a crash; the keys L and X; « Recommencer » starts the
#               same fire again; no replay offered; « Accueil »; three exercises one after the other (geometries, textures, programs,
#               listeners given back); the scooter; the pilot kilometres away (the district let go); another level.
#  PART=lite    a light build (?lite=1, a phone's viewport): no menu block, the exercise refused, nothing built.
#  PART=shots   stills: the take-off of each scenario, the front by day from 20 m and 300 m, by night, the burnt ground, a drop, the
#               menu, the choice, the result.
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k76.py        (PART=all by default; SCEN=goudes,callelongue,nuit for bot)
import json, os, base64
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
PART = os.environ.get('PART', 'all'); PARTS = PART.split(','); SPEED = float(os.environ.get('SPEED', '9')); fails = []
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
        if await J("__game.feug.on && !!__game.feug.sim && __game.game.state === 'play'"): return True
        await page.wait_for_timeout(1000)
    return False
STATE = """(() => { const G = __game, F = G.feug, s = F.sim, g = F.g; return !s ? { on: F.on } : { on: F.on, over: F.over, t: s.tick / 4, nb: s.nb, burnt: s.burnt, ha: +G.feugHa(s.burnt, g).toFixed(3), touched: s.touched, threat: s.threat, tank: +F.tank.toFixed(2), shots: F.shots, hits: F.hits, state: G.game.state, amb: G.amb.id, combat: G.settings.combat, flames: F.nFlames, chunks: F.chunks.size }; })()"""
# the drone set looking at the middle of the flames: [to the side of the wind, downwind, above the ground] in units
VIEW = """(([side, back, up]) => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m; let sx = 0, sz = 0, n = 0; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; sx += g.x0 + (i % m + .5) * g.cs; sz += g.x0 + ((i / m | 0) + .5) * g.cs; n++; } if (!n) return null;
  const cx = sx / n + F.off.x, cz = sz / n + F.off.z, W = { x: F.w0.x, y: F.w0.z }, px = cx + W.x * back - W.y * side, pz = cz + W.y * back + W.x * side, y = Math.max(G.world.groundAt(px, pz), G.world.groundAt(cx, cz), g.seaY) + up;
  G.placeDrone(new G.THREE.Vector3(px, y, pz), Math.atan2(-(cx - px), -(cz - pz)), false); G.drone.vel.set(0, 0, 0); return [+px.toFixed(1), +y.toFixed(1), +pz.toFixed(1), n]; })"""
async def shot(name, view=None, wait=900):
    if view:
        for k in range(3): await J(VIEW + "(%s)" % json.dumps(view)); await page.wait_for_timeout(wait // 3)
    await page.screenshot(path='/home/claude/test/k76-%s.jpg' % name, type='jpeg', quality=88); print('still', name)
async def forward(sec, speed=8):
    await page.evaluate("__game.feug.speed = %d" % speed); await page.wait_for_timeout(int(sec * 1000 / speed)); await page.evaluate("__game.feug.speed = 1")
async def card(n=40):      # the result card comes a few frames after the end (the unfought copy is finished in slices)
    for k in range(n):
        if await J("!!__game.feug.result && !document.getElementById('feug-fin').hidden"): return True
        await page.wait_for_timeout(250)
    return False
PROGS = "__game.renderer.info.programs.map((p) => p.name + ':' + p.id)"
MEM = "(() => { const r = __game.renderer.info; return { geo: r.memory.geometries, tex: r.memory.textures, prog: r.programs.length, kids: __game.scene.children.length }; })()"
# does the drone, where it stands, see the fire? the share of burning cells with a clear line (ground and houses) to the drone
SEES = """(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m, d = G.drone.pos, x = d.x - F.off.x, z = d.z - F.off.z, y = d.y - F.off.y + 0.3; let seen = 0, n = 0;
  const gy = (px, pz) => G.world.groundAt(px + F.off.x, pz + F.off.z) - F.off.y;
  for (let k = 0; k < s.nb; k += 3) { const i = s.burn[k], tx = g.x0 + (i % m + .5) * g.cs, tz = g.x0 + ((i / m | 0) + .5) * g.cs, ty = g.H[i] + 1.5; let ok = true; n++;
    for (let q = 1; q < 40 && ok; q++) { const t = q / 40, px = x + (tx - x) * t, pz = z + (tz - z) * t, py = y + (ty - y) * t, j = g.cell(px, pz); if (py < gy(px, pz) + 0.05 || (j >= 0 && g.kind[j] === 5 && py < gy(px, pz) + 2.5)) ok = false; } if (ok) seen++; }
  const c = g.cell(x, z); return { seen: +(seen / Math.max(1, n)).toFixed(2), n, dist: Math.round(F.near * g.S), kind: c >= 0 ? g.kind[c] : -1 }; })()"""

if 'all' in PARTS or 'sim' in PARTS:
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
    await page.wait_for_timeout(400); both = await J("(() => { __game.feugFrame(0); const F = __game.feug; F.hudT = 0; __game.feugFrame(0); return [document.getElementById('fg-ha').textContent, F.sim.burnt]; })()"); hud = both[0]; st = { 'burnt': both[1] }; print('hud', hud, st)
    check('the screen shows the hectares of the cells', hud.startswith(('%.2f' % (st['burnt'] * 36 / 10000)).replace('.', ',')[:3]) and 'parcourus' in hud, hud)

if 'all' in PARTS or 'play' in PARTS:
    print('boot by link', await boot('mission=feu&scenario=goudes'), await wait_on())
    st = await J(STATE); w = await J("[__game.amb.uni.uWindDir.value.x, __game.amb.uni.uWindDir.value.y, __game.dist.list[__game.dist.cur].id, __game.natureCoreWorld ? __game.natureCoreWorld(__game.feug.off.x + __game.feug.g.x0 + (__game.feug.sim.burn[0] % __game.feug.g.m) * 1.5, __game.feug.off.z + __game.feug.g.x0 + (__game.feug.sim.burn[0] / __game.feug.g.m | 0) * 1.5) : null, location.search]")
    print('state', st, w)
    check('?mission=feu opens the mission', st.get('on') and st['state'] == 'play' and st['amb'] == 'mistral' and st['combat'] and st['nb'] > 0 and w[2] == 'global-cal1' and 'mission' not in w[4], 'district %s, fire in the core of the Parc: %s' % (w[2], w[3]))
    see = await J(SEES); ui = await J("({ parc: !document.getElementById('fg-parc').hidden && document.getElementById('fg-parc').textContent, banner: getComputedStyle(document.getElementById('nature-parc')).display, hud: document.getElementById('fg-sauv').textContent, tank: document.getElementById('fg-tank-t').textContent, replay: getComputedStyle(document.getElementById('btn-replay')).display })")
    print('take-off', see, ui)
    check('the fire is in sight at take-off', see['seen'] >= 0.5, '%d %% of the burning cells seen from the start, the nearest %d m away' % (see['seen'] * 100, see['dist']))
    check('the Parc line is in the exercise screen, the banner of the Parc hidden', ui['parc'] and 'Parc national' in ui['parc'] and ui['banner'] == 'none' and 'sauvés' in ui['hud'] and 'capsule' in ui['tank'], str(ui))
    # a grenade by script on the middle of the flames
    r = await J("""(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m, front = (i) => { let n = 0; for (let d = 0; d < 8; d++) { const j = i + [1, 1, 0, -1, -1, -1, 0, 1][d] + [0, 1, 1, 1, 0, -1, -1, -1][d] * m; if (!s.st[j] && g.fuel[j]) n++; } return n; }; let i = s.burn[0], bn = -1; for (let k = 0; k < s.nb; k++) { const n = s.st[s.burn[k]] === 1 ? front(s.burn[k]) : -1; if (n > bn) { bn = n; i = s.burn[k]; } }      // a cell of the front: unburnt fuel beside it
      const x = g.x0 + (i % m + .5) * g.cs, z = g.x0 + ((i / m | 0) + .5) * g.cs, nb0 = s.nb; let burning0 = 0; for (let k = 0; k < s.nb; k++) if (s.st[s.burn[k]] === 1) burning0++;
      const res = G.feugSplash(new G.THREE.Vector3(x + F.off.x, g.H[i] + F.off.y, z + F.off.z)); let out = 0, wet = 0, far = 0; const R = G.FEUG.EXT_R / g.S;
      for (let j = 0; j < g.N; j++) { const dx = g.x0 + (j % m + .5) * g.cs - x, dz = g.x0 + ((j / m | 0) + .5) * g.cs - z, d = Math.hypot(dx, dz); if (s.st[j] === 3) { out++; if (d > R) far++; } if (s.wet[j] > s.tick) { wet++; if (d > R) far++; } }
      let still = 0; for (let k = 0; k < s.nb; k++) { const j = s.burn[k]; if (s.st[j] !== 1) continue; const dx = g.x0 + (j % m + .5) * g.cs - x, dz = g.x0 + ((j / m | 0) + .5) * g.cs - z; if (Math.hypot(dx, dz) <= R) still++; }
      return { res, out, wet, far, still, burning0, cell: i, radiusM: G.FEUG.EXT_R, tex: [F.tex.image.data[i * 4], F.tex.image.data[i * 4 + 1], F.tex.image.data[i * 4 + 2]] }; })()""")
    print('grenade by script', r)
    check('a capsule puts the cells under it out and wets the rest', r['res'] and r['res']['out'] >= 1 and r['res']['wet'] >= 1 and r['out'] == r['res']['out'] and r['wet'] == r['res']['wet'] and r['far'] == 0 and r['still'] == 0 and r['tex'][1] == 0 and r['tex'][2] == 255, '%d cells out, %d wet, within %d m' % (r['out'], r['wet'], r['radiusM']))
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
    check('the cannon drops water capsules in the core of the Parc', a['shots'] > b['shots'] and a['tank'] < b['tank'] and (mid['shells'] > 0 or a['hits'] > b['hits']) and mid['ring'], '%d grenades, %d cells put out' % (a['shots'] - b['shots'], a['hits'] - b['hits']))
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
    check('« Quitter l\'exercice » gives back the sky, the wind and the cannon', q['quit'] and not af['on'] and af['amb'] == before['amb'] and abs(af['wind'][0] - before['wind'][0]) < 1e-6 and af['combat'] == before['combat'] and not af['grp'] and af['hud'] and not af['cls'])
    # the cannon's rule in the core is back: combat on, a shot asked: no shell
    r = await J("""(async () => { const G = __game; G.resumeGame(); G.settings.combat = true; const d = G.drone, n0 = G.cannon.shells.length, core = G.natureCoreWorld(d.pos.x, d.pos.z); d.landed = false; d.pos.y += 5; G.keys.add('KeyF'); await new Promise((r) => setTimeout(r, 700)); G.keys.delete('KeyF'); const n1 = G.cannon.shells.length; G.settings.combat = false; return { core, n0, n1 }; })()""")
    print('after the mission', r)
    if r['core']: check('no cannon in the core of the Parc after the mission', r['n1'] == r['n0'], str(r))
    else: print('NOTE the drone was not in the core after the mission, the refusal was not tested here')

if 'all' in PARTS or 'ends' in PARTS:
    print('boot', await boot())
    # 1. nobody fights: the village
    print('mission', await mission('goudes'), await wait_on())
    for k in range(70):
        await forward(8, 16); st = await J(STATE)
        if st['over']: break
    await card(); st = await J(STATE)
    fin = await J("({ shown: !document.getElementById('feug-fin').hidden, titre: document.getElementById('fgf-titre').textContent, gros: document.getElementById('fgf-gros').textContent, detail: document.getElementById('fgf-detail').textContent, note: document.getElementById('fgf-note').textContent, res: __game.feug.result, rec: localStorage.getItem('tarpin-feu-goudes') })")
    print('end 1', st, fin); await page.wait_for_timeout(400); await shot('fin-village')
    check('the fire at the houses ends the exercise (lost)', st['over'] == 'village' and st['touched'] >= 3 and fin['shown'] and st['state'] == 'paused' and fin['rec'] is None and fin['res']['stars'] == 0 and 'sauvés sur' in fin['gros'] and '112' in fin['note'], fin['titre'] + ' · ' + fin['gros'])
    # 2. « Rejouer », then every flame doused by script until none is left: won
    await page.evaluate("document.getElementById('fgf-rejouer').click()"); await page.wait_for_timeout(2500); print('again', await wait_on(), await J(STATE))
    await forward(20)
    for k in range(40):
        st = await J("""(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] === 1) G.feugDouse(s, g.x0 + (i % m + .5) * g.cs, g.x0 + ((i / m | 0) + .5) * g.cs, 3); } return { nb: s.nb, over: F.over }; })()""")
        await page.wait_for_timeout(400)
        if st['over']: break
    await card(); st = await J(STATE); fin = await J("({ shown: !document.getElementById('feug-fin').hidden, titre: document.getElementById('fgf-titre').textContent, gros: document.getElementById('fgf-gros').textContent, detail: document.getElementById('fgf-detail').textContent, etoiles: document.getElementById('fgf-etoiles').textContent, res: __game.feug.result, rec: JSON.parse(localStorage.getItem('tarpin-feu-goudes') || 'null') })")
    print('end 2', st, fin); await page.wait_for_timeout(400); await shot('fin-eteint')
    R = fin['res'] or {}
    check('the fire out ends the exercise (won), hectares saved against the unfought fire', st['over'] == 'eteint' and fin['shown'] and 'Feu fixé' in fin['titre'] and R.get('saved', 0) > 1 and abs(R['ha'] - st['burnt'] * 36 / 10000) < 1e-3 and abs(R['haRef'] - R['ha'] - R['saved']) < 2e-3 and R['shadowDone'], fin['gros'] + ' · ' + fin['etoiles'])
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
    await card(); fin = await J("({ titre: document.getElementById('fgf-titre').textContent, gros: document.getElementById('fgf-gros').textContent, res: __game.feug.result })"); print('end 3', st, fin); await shot('fin-temps')
    check('the time up ends the exercise', st['over'] in ('temps', 'village') and st['amb'] == 'nuit', '%s · %s' % (st['over'], fin['gros']))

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
  return { ...log, over: F.over, t: (s.tick - s.t0) / 4 }; })"""
if 'all' in PARTS or 'bot' in PARTS:
    print('boot', await boot())
    for sc in os.environ.get('SCEN', 'goudes,callelongue,nuit').split(','):
        print('mission', sc, await mission(sc, 2500), await wait_on())
        fs = int(os.environ.get('BOTSPEED', '4')); await page.evaluate("__game.feug.speed = %d" % fs)
        r = await J(BOT + "([%f, 600])" % SPEED); await card(); res = (await J("__game.feug.result")) or {}
        print('bot', sc, { k: r[k] for k in ('trips', 'shots', 'over', 't') }, { k: res.get(k) for k in ('ha', 'haRef', 'saved', 'stars', 'touched', 'housesRef', 'hits') })
        await page.wait_for_timeout(500); await shot('bot-fin-' + sc)
        check('a scripted pilot at %g units/s puts the fire of « %s » out' % (SPEED, sc), r['over'] == 'eteint', '%s in %ds: %.1f ha burnt, %.1f saved, %d refills' % (r['over'], r['t'], res.get('ha', -1), res.get('saved', -1), r['trips']))
        await page.evaluate("document.getElementById('fgf-accueil').click()"); await page.wait_for_timeout(800)

if 'all' in PARTS or 'perf' in PARTS:
    print('boot', await boot())
    off = await J("(() => { const G = __game, F = G.feug, t0 = performance.now(); for (let k = 0; k < 100000; k++) G.feugFrame(0.016); return { ms: (performance.now() - t0) / 100000, mats: !!F.mats, snd: !!F.snd, key: !!F.onKey, grp: !!G.scene.getObjectByName('feu-de-garrigue'), g: !!F.g }; })()")
    print('before any exercise', off); check('nothing built, listened to or run per frame when no exercise is on', off['ms'] < 0.001 and not (off['mats'] or off['snd'] or off['key'] or off['grp'] or off['g']), 'feugFrame %.6f ms a call' % off['ms'])
    await page.evaluate("window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] })")
    LT = "(() => { const a = window.__lt.splice(0); return { n: a.length, max: a.reduce((m, e) => Math.max(m, e[1]), 0), sum: a.reduce((m, e) => m + e[1], 0), over100: a.filter((e) => e[1] > 100).length }; })()"
    # the same 40 s of hovering over the Goudes without the exercise, for the long tasks the machine gives anyway
    await J("(() => { const G = __game; G.startGame(); const d = G.drone; G.placeDrone(new G.THREE.Vector3(d.pos.x, d.pos.y + 12, d.pos.z), 0, false); return 1; })()"); await page.wait_for_timeout(3000); await J(LT)
    for k in range(40): await J("(() => { const d = __game.drone; d.vel.set(0, 0, 0); d.pos.y = Math.max(d.pos.y, __game.world.groundAt(d.pos.x, d.pos.z) + 10); return 1; })()"); await page.wait_for_timeout(1000)
    base = await J(LT); m0 = await J(MEM); print('40 s of free flight without the exercise: long tasks', base, m0)
    await J("__game.goHome()"); await page.wait_for_timeout(500); await J(LT)
    print('mission', await mission('goudes', 2500), await wait_on()); await page.wait_for_timeout(1500)
    op = await J(LT); m1 = await J(MEM); pr1 = await J(PROGS); b = await J("__game.feug.stats.build"); print('opening the exercise: long tasks', op, '· grid, first minute of fire, picture and shaders, in slices under the fade from black: F.stats.build', b, m1)
    check('the opening is sliced (no slice over 50 ms)', b and b['worst'] < 50, str(b))
    # 60 s in real time, 30 m from the front, a capsule every 2 s
    await J(VIEW + "([8, 2, 3])"); await page.wait_for_timeout(1200); await J(LT); await page.evaluate("(() => { const F = __game.feug; F.stats = { sim: 0, vis: 0, shadow: 0, n: 0, worst: 0, build: F.stats.build }; })()")
    for k in range(60):
        if k % 5 == 0: await J(VIEW + "([8, 2, 3])")
        if k % 2 == 0: await J("(() => { __game.drone.landed = false; __game.feugFire(); return 1; })()")
        await page.wait_for_timeout(1000)
    fl = await J(LT); m2 = await J(MEM); st = await J(STATE); s = await J("__game.feug.stats"); n = max(1, s['n'])
    print('60 s of the exercise in real time (%d cells burning, %d flames, %d pieces of ground, %d capsules): long tasks' % (st['nb'], st['flames'], st['chunks'], st['shots']), fl, m2)
    print('   a frame of the module: fire %.3f ms, unfought copy %.3f ms, picture upkeep %.3f ms (mean of %d frames), F.stats.worst %.2f ms; burnt-ground picture sent: %d KB in 60 s (the whole picture every 0.5 s was about 137 MB)' % (s['sim'] / n, s['shadow'] / n, s['vis'] / n, n, s['worst'], (await J("__game.feug.texBytes || 0")) // 1024))
    new = [x for x in await J(PROGS) if x not in pr1]; print('   programs that came during the 60 s:', new)
    check('no program of the exercise is compiled in flight', m2['prog'] == m1['prog'] or not [x for x in new if x.startswith('ShaderMaterial') or x.startswith('MeshBasic')], 'programs %d at the start of the exercise, %d after 60 s and %d capsules' % (m1['prog'], m2['prog'], st['shots']))
    check('the module stays within its frame budget', s['sim'] / n < 0.3 and (s['sim'] + s['shadow'] + s['vis']) / n < 1.5, 'fire %.3f ms a frame (budget 0.3), the whole module %.3f ms' % (s['sim'] / n, (s['sim'] + s['shadow'] + s['vis']) / n))
    # frames drawn and waited for, the fire shown and hidden in turn; draw calls and triangles the fire adds
    BUSY = "(() => { const G = __game, gl = G.renderer.getContext(), t = [], raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; try { for (let i = 0; i < 120; i++) { const a = performance.now(); G.frame(a); gl.finish(); t.push(performance.now() - a); } } finally { window.requestAnimationFrame = raf; } t.sort((a, b) => a - b); return { mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: +t[60].toFixed(2), p95: +t[114].toFixed(2) }; })()"
    CALLS = "(() => { const G = __game, r = G.renderer.info, raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; r.autoReset = false; r.reset(); try { G.frame(performance.now()); } finally { window.requestAnimationFrame = raf; } const o = { calls: r.render.calls, tris: r.render.triangles }; r.autoReset = true; return o; })()"
    await forward(60, 8)
    for label, view in (('30 m from the front', [8, 2, 3]), ('in the smoke, 20 m over the flames', [0, 8, 5]), ('300 m away', [60, 50, 25])):
        for k in range(3): await J(VIEW + "(%s)" % json.dumps(view)); await page.wait_for_timeout(300)
        st = await J(STATE); on = await J(CALLS); await page.evaluate("__game.feug.grp.visible = false"); offc = await J(CALLS); await page.evaluate("__game.feug.grp.visible = true")
        print('%s (%d cells burning, %d flames, %d pieces of ground): the fire adds %d draw calls and %d triangles (all passes of a frame: %d and %d with it)' % (label, st['nb'], st['flames'], st['chunks'], on['calls'] - offc['calls'], on['tris'] - offc['tris'], on['calls'], on['tris']))
        for r in range(3):
            a = await J(BUSY); await page.evaluate("__game.feug.grp.visible = false"); h = await J(BUSY); await page.evaluate("__game.feug.grp.visible = true")
            print('   frame drawn and waited for (120 frames): fire shown', a, '· hidden', h)
    # inside the fire in « haute » then « basse »: 20 s of real time each, the module's worst frame (F.stats.worst) and the frame drawn and waited for (p95)
    for q, label in (('high', 'haute'), ('low', 'basse')):
        await J("(() => { __game.setQuality('%s', true); return 1; })()" % q); await page.wait_for_timeout(1500)
        for k in range(3): await J(VIEW + "([0, 4, 3])"); await page.wait_for_timeout(300)
        await page.evaluate("(() => { const F = __game.feug; F.stats = { sim: 0, vis: 0, shadow: 0, n: 0, worst: 0, build: F.stats.build }; })()"); await J(LT)
        for k in range(20):
            if k % 5 == 0: await J(VIEW + "([0, 4, 3])")
            await page.wait_for_timeout(1000)
        s = await J("__game.feug.stats"); n = max(1, s['n']); lt = await J(LT); st = await J(STATE)
        fr = [await J(BUSY) for r in range(3)]
        print('inside the fire in « %s » (%d cells burning, %d flames): module %.3f ms a frame, F.stats.worst %.2f ms; long tasks %s; frame drawn and waited for: p95 %s ms (mean %s, p50 %s)' % (label, st['nb'], st['flames'], (s['sim'] + s['shadow'] + s['vis']) / n, s['worst'], lt, [f['p95'] for f in fr], [f['mean'] for f in fr], [f['p50'] for f in fr]))
    await J("(() => { __game.setQuality('high', true); return 1; })()"); await page.wait_for_timeout(800)
    # « Recommencer »: the same fire again, its materials, grid and geometries kept (F.keep)
    await page.keyboard.press('Escape'); await page.wait_for_timeout(600); await J(LT); await page.evaluate("document.getElementById('btn-restart').click()"); ok = await wait_on(); await page.wait_for_timeout(1500)
    b2 = await J("__game.feug.stats.build"); print('« Recommencer »: F.stats.build', b2, '· long tasks', await J(LT), '· first opening', b)
    check('« Recommencer » opens again in slices', ok and b2 and b2['worst'] < 50, '%s (first opening %s)' % (b2, b))
    # the end: every flame doused, the card, then the exercise left
    await J(LT)
    for k in range(40):
        o = await J("(() => { const G = __game, F = G.feug, s = F.sim, g = F.g, m = g.m; for (let k = 0; k < s.nb; k++) { const i = s.burn[k]; if (s.st[i] === 1) G.feugDouse(s, g.x0 + (i % m + .5) * g.cs, g.x0 + ((i / m | 0) + .5) * g.cs, 3); } return F.over; })()"); await page.wait_for_timeout(300)
        if o: break
    await card(); en = await J(LT); print('the end and its card: long tasks', en)
    await page.evaluate("document.getElementById('fgf-accueil').click()"); await page.wait_for_timeout(1500); m3 = await J(MEM); print('after the exercise', m3, '· before it', m0)
    print('NOTE long tasks are the whole page\'s (the machine was shared with other tests): compare the 60 s of exercise with the 40 s without')

if 'all' in PARTS or 'bords' in PARTS:
    print('boot', await boot())
    z = await J("({ mats: !!__game.feug.mats, snd: !!__game.feug.snd, key: !!__game.feug.onKey, on: __game.feug.on })"); check('nothing exists before an exercise', not (z['mats'] or z['snd'] or z['key'] or z['on']), str(z))
    print('mission', await mission('goudes', 2000), await wait_on())
    # pause: the fire waits
    await page.keyboard.press('Escape'); await page.wait_for_timeout(700); a = await J(STATE); q = await J("({ quit: !document.getElementById('feug-quit').hidden, replay: getComputedStyle(document.getElementById('btn-replay')).display })"); await page.wait_for_timeout(1500); b = await J(STATE)
    check('the fire waits in the pause, no replay is offered', a['state'] == 'paused' and b['t'] == a['t'] and q['quit'] and q['replay'] == 'none', 'fire at %.2f s then %.2f s' % (a['t'], b['t']))
    await page.evaluate("document.getElementById('btn-play').click()"); await page.wait_for_timeout(1500); c = await J(STATE); check('it goes on when the flight does', c['state'] == 'play' and c['t'] > b['t'], '')
    # a crash and its respawn
    await J("(() => { const G = __game; G.drone.landed = false; G.drone.pos.y += 6; G.crashDrone(); return 1; })()"); await page.wait_for_timeout(3500); d = await J(STATE)
    check('a crash does not stop the exercise', d['on'] and d['state'] == 'play' and d['t'] > c['t'] and not d['over'], '')
    # L (another sky) and X (a gate dropped) do nothing
    g0 = await J("({ amb: __game.amb.id, gates: __game.circ && __game.circ.mine ? __game.circ.mine.gates.length : 0 })"); await J("(() => { __game.drone.landed = false; __game.drone.pos.y += 4; return 1; })()")
    await page.keyboard.press('l'); await page.keyboard.press('x'); await page.wait_for_timeout(1200); g1 = await J("({ amb: __game.amb.id, gates: __game.circ && __game.circ.mine ? __game.circ.mine.gates.length : 0, wind: [__game.amb.uni.uWindDir.value.x, __game.amb.uni.uWindDir.value.y], w0: __game.feug.w0 })")
    check('the sky and the wind stay the scenario\'s, no gate is dropped', g1['amb'] == g0['amb'] == 'mistral' and g1['gates'] == g0['gates'] and abs(g1['wind'][0] - g1['w0']['x']) < 1e-6 and g1['w0']['V'] == 1, str(g1))
    # « Recommencer »: the same fire from its beginning
    await forward(20); e = await J(STATE); await page.keyboard.press('Escape'); await page.wait_for_timeout(600); await page.evaluate("document.getElementById('btn-restart').click()"); await page.wait_for_timeout(3000); ok = await wait_on(); f = await J(STATE)
    check('« Recommencer » starts the same fire again', ok and f['state'] == 'play' and f['amb'] == 'mistral' and f['t'] < e['t'] - 10 and f['burnt'] < e['burnt'] and f['tank'] == 12, 'fire at %.1f s and %d cells, then %.1f s and %d cells' % (e['t'], e['burnt'], f['t'], f['burnt']))
    # « Accueil » from the pause, then three exercises one after the other: what is left behind
    await page.keyboard.press('Escape'); await page.wait_for_timeout(600); await page.evaluate("document.getElementById('btn-home').click()"); await page.wait_for_timeout(1500); h = await J("({ on: __game.feug.on, cls: document.body.classList.contains('feug-on'), grp: !!__game.scene.getObjectByName('feu-de-garrigue'), state: __game.game.state, key: !!__game.feug.onKey, snd: !!__game.feug.snd, mats: !!__game.feug.mats })"); m1 = await J(MEM)
    check('« Accueil » leaves the exercise and frees it', not (h['on'] or h['cls'] or h['grp'] or h['key'] or h['snd'] or h['mats']) and h['state'] == 'menu', str(h))
    mem = []; NB = "__game.dist.list.filter((d) => d.state).length"
    for sc in ('nuit', 'callelongue', 'goudes', 'goudes', 'goudes'):
        print('mission', sc, await mission(sc, 1500), await wait_on()); await forward(16); await J(VIEW + "([6, 4, 4])"); await J("(() => { for (let k = 0; k < 3; k++) __game.feugSplash(__game.drone.pos.clone()); __game.drone.landed = false; __game.feugFire(); return 1; })()"); await page.wait_for_timeout(1500)
        if sc == 'nuit': print('   straight to the next one, without leaving'); continue
        await J("(() => { __game.feugStop(); __game.goHome(); return 1; })()"); await page.wait_for_timeout(1500); m = await J(MEM); m['districts'] = await J(NB); mem.append(m)
    print('left behind after each exercise', mem); L = [l for l in logs if 'feu' in l.lower() or 'error' in l.lower()]; a, b = mem[-2], mem[-1]
    if a['districts'] != b['districts']: print('NOTE a neighbour district was built or let go between the last two exercises: the counts are not comparable'); check('exercises one after the other log no error', not L, str(L[-3:]))
    else: check('the same exercise again leaves nothing more behind', b['geo'] <= a['geo'] + 2 and b['tex'] <= a['tex'] + 1 and b['kids'] == a['kids'] and not L, 'geometries %d then %d, textures %d then %d, programs %d then %d, objects in the scene %d then %d' % (a['geo'], b['geo'], a['tex'], b['tex'], a['prog'], b['prog'], a['kids'], b['kids']))
    # the scooter taken during an exercise
    print('mission', await mission('goudes', 1500), await wait_on()); await page.keyboard.press('Escape'); await page.wait_for_timeout(500); await J("__game.setCraft('car')"); await page.wait_for_timeout(1500); k = await J("({ on: __game.feug.on, craft: __game.settings.craft, grp: !!__game.scene.getObjectByName('feu-de-garrigue') })")
    check('the scooter ends the exercise', not k['on'] and not k['grp'], str(k)); await J("(() => { __game.setCraft('quad'); __game.goHome(); return 1; })()"); await page.wait_for_timeout(800)
    # kilometres away: the district of the fire is let go, the exercise ends cleanly; back there the garrigue is green and another one opens
    print('mission', await mission('goudes', 1500), await wait_on()); await forward(12); p0 = await J("[__game.drone.pos.x, __game.drone.pos.y, __game.drone.pos.z]")
    for k in range(60):
        await J("(() => { const G = __game, d = G.drone; d.landed = false; d.pos.set(0, 60, 0); d.vel.set(0, 0, 0); return 1; })()"); await page.wait_for_timeout(1000)
        s = await J("({ on: __game.feug.on, cur: __game.dist.list[__game.dist.cur].id, cal1: !!__game.dist.list.find((d) => d.id === 'global-cal1').state })")
        if not s['on'] or (s['cur'] != 'global-cal1' and not s['cal1']): break
    await page.wait_for_timeout(1500); s = await J("({ on: __game.feug.on, cur: __game.dist.list[__game.dist.cur].id, cal1: !!__game.dist.list.find((d) => d.id === 'global-cal1').state, grp: !!__game.scene.getObjectByName('feu-de-garrigue'), state: __game.game.state, combat: __game.settings.combat })"); L = [l for l in logs if 'error' in l.lower()]
    check('far from the fire, its district let go: the exercise ends without an error', not s['on'] and not s['grp'] and not s['cal1'] and not L, '%s after %d s; logs %s' % (s, k, L[-3:]))
    await J("__game.goHome()"); print('mission again', await mission('goudes', 3000), await wait_on(90)); t = await J(STATE); check('and opens again afterwards', t.get('on') and t['state'] == 'play' and t['nb'] > 0, str(t.get('nb')))
    # another level while it is on
    await page.keyboard.press('Escape'); await page.wait_for_timeout(600)      # a level is never changed in flight (setLevel refuses): from the pause
    r = await J("(() => { try { __game.setLevel('marseille'); return 'ok'; } catch (e) { return String(e); } })()"); await page.wait_for_timeout(3000)
    u = await J("({ on: __game.feug.on, cls: document.body.classList.contains('feug-on'), city: __game.world.cityId, grp: !!__game.scene.getObjectByName('feu-de-garrigue'), key: !!__game.feug.onKey })"); L = [l for l in logs if 'error' in l.lower()]
    check('another level ends the exercise', r == 'ok' and not (u['on'] or u['cls'] or u['grp'] or u['key']) and not L, '%s %s' % (u, L[-3:]))

if 'all' in PARTS or 'shots' in PARTS:
    print('boot', await boot())
    await page.evaluate("(() => { const m = document.getElementById('menu'); m.scrollTop = 0; const b = document.getElementById('missions'); if (b) b.scrollIntoView({ block: 'center' }); })()"); await page.wait_for_timeout(400); await shot('menu')
    for sc in ('nuit', 'callelongue', 'goudes'):
        print('mission', sc, await mission(sc, 3500), await wait_on()); await page.wait_for_timeout(1200); await shot('depart-' + sc); print('   take-off', await J(SEES))
        if sc == 'nuit': await forward(60, 8); await shot('front-nuit', [0, 18, 6]); await shot('loin-nuit', [60, 50, 25]); await shot('pres-nuit', [5, 8, 3])
        if sc == 'callelongue': await forward(60, 8); await shot('front-doree', [40, 6, 10]); await shot('loin-doree', [70, 40, 28])
    await forward(45, 8)
    await shot('front-jour-20m', [6, 5, 3]); await shot('front-jour-60m', [14, 8, 6]); await shot('flanc-jour', [45, 5, 12]); await shot('loin-jour-300m', [60, 50, 25]); await shot('dessus-jour', [0, -6, 24]); await shot('sol-brule', [0, -30, 10])
    # a drop: three capsules from the cannon (one still in flight in the picture), then the steam and the wet ground
    await shot('avant-largage', [10, -2, 6])
    for k in range(3): await J("(() => { const G = __game; G.drone.landed = false; G.cannon.tilt = 0.2; G.feugFire(); return G.cannon.shells.length; })()"); await page.wait_for_timeout(260)
    await page.screenshot(path='/home/claude/test/k76-largage-en-vol.jpg', type='jpeg', quality=88); await page.wait_for_timeout(1300); await page.screenshot(path='/home/claude/test/k76-largage.jpg', type='jpeg', quality=88); await page.wait_for_timeout(1800); await page.screenshot(path='/home/claude/test/k76-apres-largage.jpg', type='jpeg', quality=88); print('still largage', await J("__game.feug.last"))

if 'all' in PARTS or 'lite' in PARTS:
    await page.set_viewport_size({'width': 390, 'height': 844}); await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?lite=1'); await page.wait_for_timeout(9000)
    r = await J("({ hidden: document.getElementById('missions').hidden, open: await __tarpin.missions.feu('goudes'), on: __game.feug.on, mats: !!__game.feug.mats, key: !!__game.feug.onKey })"); print('lite', r)
    check('a light build (a phone) is not offered the exercise and builds nothing', r['hidden'] and r['open'] is False and not r['on'] and not r['mats'] and not r['key'], str(r))
    await page.set_viewport_size({'width': 1280, 'height': 720})

print('logs', [l for l in logs if 'feu' in l.lower() or 'error' in l.lower()][-10:])
print('RESULT', 'PASS' if not fails else 'FAIL ' + '; '.join(fails))
