# « Secours en calanques » (4 December 2026, game-src/55-secours.js).
#  PART=relais (default with all): ?mission=secours opens Marseille global at Callelongue and starts the mission by itself; the three victims
#     are each on a trail of their district (distance to the nearest trail of sentiers.json) and on the ground; the speed of the mission's
#     craft is flown on the keys; the pick-up by hovering (the craft is placed by the test in the column and held there), the carry (the
#     stretcher under the craft, the gauge that melts when it is shaken), the drop in the circle of the relay, the result and the record;
#     « Quitter la mission » from the pause gives the settings back and removes every object.
#  PART=hopital: __tarpin.missions.secours('hopital'): one victim, carried by the test along the corridor to the Prado (the districts are
#     built on the way), the helipad set on the roof of the hôpital Saint-Joseph at the roof's own height, the drop on it, the result.
#  Stills into /home/claude/test/k75-*.jpg (STILLS=0 none). SKY (default jour).
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k75.py
import json, os
PART = os.environ.get('PART', 'all'); SKY = os.environ.get('SKY', 'jour'); STILLS = os.environ.get('STILLS', '1') != '0'
res = []
def check(name, ok, info=''):
    res.append(bool(ok)); print('PASS' if ok else 'FAIL', name, info)
async def J(js):
    v = await page.evaluate("(async () => JSON.stringify(await (" + js + ")))()"); return json.loads(v) if v else None
async def wait(js, n=120, ms=500):
    for k in range(n):
        if await page.evaluate(js): return True
        await page.wait_for_timeout(ms)
    return False
async def shot(name, cam=None, fov=55):
    if not STILLS: return
    if cam: await page.evaluate("(() => { const G = __game, c = %s; G.cine.on = true; G.cine.pos.set(c[0], c[1], c[2]); G.cine.look.set(c[3], c[4], c[5]); G.cine.fov = %d; })()" % (json.dumps(cam), fov))
    await page.wait_for_timeout(700); await page.screenshot(path='/home/claude/test/k75-%s.jpg' % name, type='jpeg', quality=88)
    await page.evaluate("__game.cine.on = false")
SEC = "__game.sec"
STATE = "({ on: G.sec.on, phase: G.sec.phase, i: G.sec.i, n: G.sec.list.length, etat: +G.sec.etat.toFixed(1), hold: +G.sec.hold.toFixed(2), drop: +G.sec.drop.toFixed(2), t: +G.sec.t.toFixed(1), d: G.dist.list[G.dist.cur].id, over: G.sec.over, scores: G.sec.scores })".replace('G.', '__game.')
# put the craft somewhere and keep it still (assisted mode holds the hover by itself between two calls)
PUT = "(() => { const d = __game.drone; d.pos.set(%f, %f, %f); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.grounded = false; d.thrust = 9.81; })()"
async def victim():
    return await J("(() => { const G = __game, v = G.sec.list[G.sec.i]; return v ? { x: v.x, y: v.y, z: v.z, r: v.r, n: v.n, fixed: v.fixed, cas: v.cas } : null; })()")
async def to_victim():
    """carry the craft over the victim (in two hops when far, so the district is built), wait for the ground there"""
    v = await victim()
    for k in range(240):
        await page.evaluate(PUT % (v['x'], v['y'] + 6, v['z'])); await page.wait_for_timeout(500)
        v = await victim()
        if v['fixed']: break
    return v
async def on_trail(v):
    return await J("""(() => { const G = __game, v = G.sec.list[G.sec.i], L = G.dist.list, S = 4; let best = 1e9, where = '';
      L.forEach((d, i) => { const D = i === G.dist.cur ? G.city.data : d.state ? d.state.data : null, sent = D && D.nature && D.nature.sent; if (!sent) return;
        for (const w of sent.w) for (let k = 1; k + 3 < w.length; k += 2) { const ax = w[k] / S + d.off[0], az = w[k + 1] / S + d.off[1], bx = w[k + 2] / S + d.off[0], bz = w[k + 3] / S + d.off[1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((v.x - ax) * ex + (v.z - az) * ez) / (ex * ex + ez * ez || 1e-9))), q = Math.hypot(v.x - ax - ex * t, v.z - az - ez * t) * S; if (q < best) { best = q; where = d.id; } } });
      const g = G.secSurf(v.x, v.z), gg = G.world.groundAt(v.x, v.z);
      return { trail_m: +best.toFixed(2), district: where, y: v.y, surf: g, ground_active: gg, vic_y: G.sec.vic.position.y, core: !!G.natureCoreWorld && G.natureCoreWorld(v.x, v.z) }; })()""")
async def pickup(v, name=None):
    """hold the craft in the column: the test puts it back in place every 150 ms (the gusts of the cliffs push it meanwhile)"""
    ok = False; shown = False
    for k in range(120):
        await page.evaluate(PUT % (v['x'] + 0.15, v['y'] + 2.4, v['z'] - 0.1)); await page.wait_for_timeout(150)
        s = await J(STATE)
        if name and not shown and s['hold'] > 0.5:
            shown = True; await shot(name, [v['x'] + 4.2, v['y'] + 2.2, v['z'] + 3.6, v['x'], v['y'] + 1.2, v['z']], 50)
        if s['phase'] == 'porte': ok = True; break
    return ok
async def lower(cx, cz, top, name=None):
    """over the zone, then down a little at a time until the stretcher lies in it"""
    y = top + 2.6; done = False; shown = False
    for k in range(200):
        y = max(top + 0.75, y - 0.06); await page.evaluate(PUT % (cx, y, cz)); await page.wait_for_timeout(150)
        s = await J(STATE)
        if name and not shown and y < top + 1.6: shown = True; await shot(name, [cx + 5.0, top + 2.4, cz + 4.4, cx, top + 0.8, cz], 50)
        if s['phase'] != 'porte' or s['over']: done = True; break
    return done
async def boot(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q)
    ok = await wait("!!(window.__game && __game.sec && __game.sec.on && __game.game.state === 'play' && __game.sec.vic)", 240)
    if ok: await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('%s'); G.settings.cam = 'chase'; })()" % SKY); await page.wait_for_timeout(1200)
    return ok

if PART in ('all', 'relais'):
    ok = await boot('mission=secours'); s = await J(STATE) if ok else None
    check('?mission=secours starts the mission at Callelongue', ok and s['d'] == 'global-cal1' and s['n'] == 3 and s['phase'] == 'vers', s)
    if ok:
        info = await J("({ url: location.search, play: __game.settings.play, near: __game.dist.near, k: __game.secK(), hud: !document.getElementById('sec-hud').hidden, arrow: document.getElementById('arrow').className + '|' + document.getElementById('arrow-d').textContent, missions: !!document.getElementById('sec-go-relais'), bridge: typeof __tarpin !== 'undefined' && typeof ((__tarpin.missions || {}).secours), sites: __game.sec.data.sites.length, list: __game.sec.list.map((v) => [v.site, v.n, v.cas]) })")
        print('  start', info)
        check('address cleaned, free play, pointer and display on', info['url'] == '' and info['play'] == 'libre' and info['hud'] and 'to-pick' in info['arrow'] and info['k'] == 1.8, '')
        await page.wait_for_timeout(2500); await shot('depart')
        # the craft of the mission on the keys: forward for 7 s from 12 units up
        p0 = await J("(() => { const d = __game.drone; return [d.pos.x, d.pos.y, d.pos.z]; })()")
        await page.evaluate(PUT % (p0[0] - 30, p0[1] + 25, p0[2] + 6)); await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(7000)
        sp = await J("__game.drone.vel.length()"); await page.keyboard.up('ArrowUp'); await page.wait_for_timeout(300)
        check('the mission craft is quicker (10 to 12 units/s for 5.6)', 9 < sp < 12.5, 'speed %.2f units/s = %.0f km/h' % (sp, sp * 4 * 3.6))
        for i in range(3):
            v = await to_victim(); t = await on_trail(v); print('  victim', i + 1, v, t)
            check('victim %d on a trail and on the ground' % (i + 1), v['fixed'] and t['trail_m'] < 2.5 and abs(t['vic_y'] - t['surf']) < 0.02, 'trail %.2f m, y %.3f, ground %.3f, core of the park %s' % (t['trail_m'], t['vic_y'], t['surf'], t['core']))
            if i == 0:
                await page.evaluate(PUT % (v['x'] + 6, v['y'] + 3, v['z'] + 6)); await shot('victime', [v['x'] + 3.4, v['y'] + 1.3, v['z'] + 2.8, v['x'], v['y'] + 0.7, v['z']], 50)
                await page.evaluate(PUT % (v['x'] + 40, v['y'] + 14, v['z'] + 30)); await shot('victime-loin', [v['x'] + 60, v['y'] + 18, v['z'] + 45, v['x'], v['y'] + 4, v['z']], 50)
                # outside the column, or moving: no winch
                await page.evaluate(PUT % (v['x'] + 2.5, v['y'] + 2.4, v['z'])); await page.wait_for_timeout(900); s = await J(STATE)
                check('no winch outside the column', s['hold'] == 0 and s['phase'] == 'vers', s)
            got = await pickup(v, 'treuil' if i == 0 else None); s = await J(STATE)
            check('victim %d winched by hovering' % (i + 1), got, s)
            if i == 0:
                # the carry: the stretcher hangs under the craft; shaken, the gauge melts
                await page.evaluate(PUT % (v['x'], v['y'] + 6, v['z'])); await page.wait_for_timeout(2500)
                b = await J("(() => { const G = __game, d = G.drone, b = G.sec.bob; return { under: +(d.pos.y - b.y).toFixed(2), off: +Math.hypot(d.pos.x - b.x, d.pos.z - b.z).toFixed(2), line: G.sec.line, vis: G.sec.litter.visible, etat: G.sec.etat, k: G.secK() }; })()")
                check('the stretcher hangs under the craft', b['vis'] and 0.9 < b['under'] < 1.3 and b['off'] < 0.4, b)
                c = await J("(() => { const d = __game.drone; return [d.pos.x, d.pos.y, d.pos.z]; })()")
                await shot('civiere', [c[0] + 3.2, c[1] + 0.2, c[2] + 2.6, c[0], c[1] - 0.6, c[2]], 50)
                e0 = (await J(STATE))['etat']
                for k in range(16):                                         # thrown from side to side: the swing passes 45°
                    await page.evaluate("(() => { const d = __game.drone; d.vel.x = %f; })()" % (9 if k % 2 else -9)); await page.wait_for_timeout(350)
                e1 = (await J(STATE))['etat']; ang = await J("__game.sec.ang * 57.3")
                check('flown roughly, the victim suffers', e0 - e1 > 4, 'état %.1f → %.1f in 5.6 s (calm: about 0.3)' % (e0, e1))
                await page.evaluate("__game.drone.vel.set(0, 0, 0)"); await page.wait_for_timeout(1500)
            base = await J("[__game.SEC.BASE[0], __game.sec.relay.position.y, __game.SEC.BASE[1]]")
            await page.evaluate(PUT % (base[0], base[1] + 5, base[2])); await page.wait_for_timeout(800)
            if not await wait("__game.dist.list[__game.dist.cur].id === 'global-cal1' && __game.secSurf(__game.SEC.BASE[0], __game.SEC.BASE[1]) !== null", 60): print('  cal1 not back')
            done = await lower(base[0], base[2], base[1], 'relais' if i == 0 else None); s = await J(STATE)
            check('victim %d set down at the relay' % (i + 1), done and len(s['scores']) == i + 1 and s['scores'][i] > 0, s)
        await page.wait_for_timeout(600)
        fin = await J("({ shown: !document.getElementById('sec-fin').hidden, stars: document.getElementById('sec-fin-stars').textContent, t: document.getElementById('sec-fin-t').textContent, d: document.getElementById('sec-fin-d').textContent, r: document.getElementById('sec-fin-r').textContent, rec: JSON.parse(localStorage.getItem('tarpin-secours') || 'null'), note: document.getElementById('sec-fin-note').textContent })")
        check('result card, rating and record on the device', fin['shown'] and fin['rec'] and fin['rec'].get('relais', {}).get('score', 0) > 0 and len(fin['stars']) == 3, fin)
        await shot('resultat')
        # again, then leave from the pause
        await page.click('#sec-fin-again'); await page.wait_for_timeout(1200); s = await J(STATE)
        check('« Rejouer » starts a new run', s['on'] and s['phase'] == 'vers' and s['i'] == 0 and not s['over'], s)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(500)
        vis = await J("({ state: __game.game.state, quit: !document.getElementById('sec-quit').hidden })"); await shot('pause')
        await page.click('#sec-quit'); await page.wait_for_timeout(2500)
        back = await J("({ on: __game.sec.on, state: __game.game.state, play: __game.settings.play, near: __game.dist.near, k: __game.secK(), hud: document.getElementById('sec-hud').hidden, quit: document.getElementById('sec-quit').hidden, objs: ['vic', 'relay', 'pad', 'rope', 'litter'].filter((k) => __game.sec[k]).length, mats: __game.sec.mats.length, scene: __game.scene.children.filter((o) => o.userData && o.userData.zone).length, menu: document.getElementById('sec-go-relais').lastElementChild.textContent })")
        check('« Quitter la mission » from the pause gives everything back', vis['state'] == 'paused' and vis['quit'] and not back['on'] and back['state'] == 'menu' and back['near'] == 600 and back['k'] == 1 and back['objs'] == 0 and back['mats'] == 0 and back['hud'] and back['quit'], back)
        await page.wait_for_timeout(1500); await shot('menu')

if PART in ('all', 'hopital'):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?niveau=global&lieu=callelongue')
    await wait("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false && __game.game.state === 'menu'", 240)
    r = await J("__tarpin.missions.secours({ variante: 'hopital' })"); await page.wait_for_timeout(1000)
    await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('%s'); G.settings.cam = 'chase'; })()" % SKY)
    s = await J(STATE); check("__tarpin.missions.secours('hopital') starts with one serious case", r and s['on'] and s['n'] == 1, s)
    v = await to_victim(); t = await on_trail(v); print('  victim', v, t)
    check('victim on a trail and on the ground', v['fixed'] and t['trail_m'] < 2.5 and abs(t['vic_y'] - t['surf']) < 0.02, t)
    got = await pickup(v); s = await J(STATE); check('victim winched', got, s)
    k = await J("__game.secK()"); check('« urgence » : the craft is quicker with the victim for the hospital', k == 3, k)
    # where the pointer leads from the calanques: a point of the corridor, not the hospital through the walls
    aim = await J("(() => { const G = __game; G.secAim(); return { via: G.sec.via, aim: [G.sec.aim.x, G.sec.aim.z], label: document.getElementById('arrow-d').textContent }; })()")
    check('the pointer leads through the corridor of Montredon', aim['via'], aim)
    # the urgent leg on the keys for 8 s from high up: the speed, and what it does to the stretcher
    c = await J("(() => { const d = __game.drone; return [d.pos.x, d.pos.y, d.pos.z]; })()")
    await page.evaluate(PUT % (c[0], c[1] + 40, c[2])); await page.wait_for_timeout(1500); e0 = (await J(STATE))['etat']
    await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(8000); sp = await J("__game.drone.vel.length()"); ang = await J("__game.sec.ang * 57.3"); await page.keyboard.up('ArrowUp'); await page.wait_for_timeout(2500); e1 = (await J(STATE))['etat']
    check('urgent leg flown on the keys: about 19 units/s', 15 < sp < 21, 'speed %.1f units/s = %.0f km/h, stretcher trailing %.0f°, état %.1f → %.1f in 12 s' % (sp, sp * 4 * 3.6, ang, e0, e1))
    # carried along the corridor (the test's hops: 60 units every 0.6 s, as fast as the urgent craft flies), the districts built on the way
    way = await J("__game.SEC.WAY.concat([__game.SEC.PAD])"); pos = await J("[__game.drone.pos.x, __game.drone.pos.z]"); seen = []; walls = 0
    for w in way:
        for k in range(400):
            dx, dz = w[0] - pos[0], w[1] - pos[1]; L = (dx * dx + dz * dz) ** 0.5
            if L < 1: break
            st = min(L, 12); nx, nz = pos[0] + dx / L * st, pos[1] + dz / L * st
            built = await J("__game.secSurf(%f, %f) !== null" % (nx, nz))
            if not built: walls += 1; await page.wait_for_timeout(400); continue      # the next district is not built yet: wait (a player meets the wall here)
            pos = [nx, nz]; await page.evaluate("(() => { const G = __game, d = G.drone, y = Math.max(G.secSurf(%f, %f) || 0, 0) + 12; d.pos.set(%f, y, %f); d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; })()" % (nx, nz, nx, nz)); await page.wait_for_timeout(120)
            dn = await J("__game.dist.list[__game.dist.cur].id")
            if dn not in seen: seen.append(dn)
    print('  districts crossed', seen, 'waits for a district not built', walls)
    ok = await wait("!!__game.sec.pad && __game.sec.pad.visible", 60); pad = await J("(() => { const G = __game, P = G.sec.pad; if (!P) return null; const [x, z] = G.SEC.PAD, C = G.city.col, o = G.city.off, i = Math.floor((z - o.z + C.hg) / C.cg) * C.n + Math.floor((x - o.x + C.hg) / C.cg); return { y: P.position.y, y_m: +(P.position.y * 4).toFixed(1), roof: G.citySurf(x, z), ground: G.world.groundAt(x, z), building: C.ids[i], d: G.dist.list[G.dist.cur].id, etat: G.sec.etat }; })()")
    check('the helipad stands on the roof of Saint-Joseph (building 1211 of global-sud) at the roof\'s height', ok and pad and pad['building'] == 1211 and abs(pad['y'] - pad['roof']) < 0.02 and pad['roof'] - pad['ground'] > 2, pad)
    if pad:
        px, pz = way[-1]
        await page.evaluate(PUT % (px - 9, pad['y'] + 5, pz + 8)); await shot('helisurface', [px + 5.5, pad['y'] + 3.2, pz + 6.5, px, pad['y'] + 0.4, pz], 55)
        await shot('helisurface-loin', [px - 30, pad['y'] + 16, pz + 40, px, pad['y'], pz], 50)
        await page.evaluate(PUT % (px, pad['y'] + 4, pz)); await page.wait_for_timeout(600)
        done = await lower(px, pz, pad['y'], 'depose-toit'); s = await J(STATE)
        check('the victim set down on the helipad', done and s['over'] and len(s['scores']) == 1, s)
        fin = await J("({ shown: !document.getElementById('sec-fin').hidden, k: document.getElementById('sec-fin-k').textContent, t: document.getElementById('sec-fin-t').textContent, d: document.getElementById('sec-fin-d').textContent, rec: JSON.parse(localStorage.getItem('tarpin-secours') || 'null') })")
        check('result of the héliportage, the hospital named', fin['shown'] and 'Saint-Joseph' in fin['k'] and fin['rec'] and 'hopital' in fin['rec'], fin); await shot('resultat-hopital')
        # a landing on the pad also counts: a second run, the craft landed on the deck with the stretcher beside it
    await page.evaluate("__tarpin.missions.secoursQuitter()"); await page.wait_for_timeout(2500)
    back = await J("({ on: __game.sec.on, near: __game.dist.near, state: __game.game.state })"); check('left by the bridge', not back['on'] and back['near'] == 600, back)
print('k75', 'PASS' if res and all(res) else 'FAIL', '%d/%d' % (sum(res), len(res)))
