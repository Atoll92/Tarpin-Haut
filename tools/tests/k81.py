# « Secours en calanques » (4 December 2026, game-src/55-secours.js).
#  PART=relais (default with all): ?mission=secours opens Marseille global at Callelongue and starts the mission by itself; the three victims
#     are each on a trail of their district (distance to the nearest trail of sentiers.json) and on the ground; the speed of the mission's
#     craft is flown on the keys; the pick-up by hovering (the craft is placed by the test in the column and held there), the carry (the
#     stretcher under the craft, the gauge that melts when it is shaken), the drop in the circle of the relay, the result and the record;
#     « Quitter la mission » from the pause gives the settings back and removes every object.
#  PART=hopital: __tarpin.missions.secours('hopital'): one victim, carried by the test along the corridor to the Prado (the districts are
#     built on the way), the helipad set on the roof of the hôpital Saint-Joseph at the roof's own height, the drop on it, the result.
#     Real flight: the corridor is flown in real time at the urgent speed by an autopilot in the page (the yaw turned towards the pointer,
#     ArrowUp held, the height kept over the roofs): walls met, crashes, what the leg costs the gauge, long tasks.
#     The autopilot flies as a pilot would: ArrowUp held for the speed, the height held with the throttle keys (KeyW / KeyS, the assisted
#     mode's climb and descent rate, 3 units/s) from the highest ground it sees ahead (up to 260 units; it comes down only when 25 units over what it needs), forward let go only when a slope
#     ahead is higher than the craft (the stretcher then pays for the stop); the heading is turned gently towards the pointer. The test
#     never moves the craft during the leg, so the swing points lost are the game's own at that frame rate. If the leg does not arrive, the
#     craft is carried to the hospital in hops (as to_victim) so that the end is still checked: the helipad on the roof, the drop on it,
#     the result card, the SEC.HOPITAUX table.
#  PART=phone: a phone (844 × 390, touch, LITE): ?mission=secours&variante=hopital gives the relay after the heavy-city card; Marseille global
#     opens straight on Callelongue (not the centre), the saved start of free roam is given back, a failure says why (toast and console).
#  PART=all (default): the three parts in one go, then a summary per part (each check, PASS or FAIL).
#  The rough carry and the replay are stepped by the test (G.tick at 1/120 s), not timed on the wall clock.
#  Stills into /home/claude/test/k81-*.jpg (STILLS=0 none). SKY (default jour).
# Run: GL=gpu .venv/bin/python tools/tests/run.py tools/tests/k81.py
import json, os
PART = os.environ.get('PART', 'all'); SKY = os.environ.get('SKY', 'jour'); STILLS = os.environ.get('STILLS', '1') != '0'
res = []; by_part = {}; cur = ['']
def check(name, ok, info=''):
    res.append(bool(ok)); by_part.setdefault(cur[0], []).append((bool(ok), name)); print('PASS' if ok else 'FAIL', name, info)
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
    await page.wait_for_timeout(700); await page.screenshot(path='/home/claude/test/k81-%s.jpg' % name, type='jpeg', quality=88)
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

async def part_relais():
    ok = await boot('mission=secours'); s = await J(STATE) if ok else None
    check('?mission=secours starts the mission at Callelongue', ok and s['d'] == 'global-cal1' and s['n'] == 3 and s['phase'] == 'vers', s)
    if ok:
        info = await J("({ url: location.search, play: __game.settings.play, near: __game.dist.near, k: __game.sec.kWant, osd: document.getElementById('osd-gates').textContent, style: getComputedStyle(document.getElementById('style')).display, gate: getComputedStyle(document.getElementById('btn-gate')).display, hud: !document.getElementById('sec-hud').hidden, arrow: document.getElementById('arrow').className + '|' + document.getElementById('arrow-d').textContent, missions: !!document.getElementById('sec-go-relais'), bridge: typeof __tarpin !== 'undefined' && typeof ((__tarpin.missions || {}).secours), sites: __game.sec.data.sites.length, list: __game.sec.list.map((v) => [v.site, v.n, v.cas]) })")
        print('  start', info)
        check('address cleaned, free play, pointer and display on, the flight screen is the mission one (no style counter, no « Porte »)', info['url'] == '' and info['play'] == 'libre' and info['hud'] and 'to-pick' in info['arrow'] and info['k'] == 1.8 and 'randonneur' in info['osd'] and info['style'] == 'none' and info['gate'] == 'none', info)
        await page.wait_for_timeout(2500); await shot('depart')
        # the craft of the mission on the keys: forward for 7 s from 12 units up
        p0 = await J("(() => { const d = __game.drone; return [d.pos.x, d.pos.y, d.pos.z]; })()")
        await page.evaluate(PUT % (p0[0] - 30, p0[1] + 25, p0[2] + 6)); await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(7000)
        sp = await J("__game.drone.vel.length()"); await page.keyboard.up('ArrowUp'); await page.wait_for_timeout(300)
        check('the mission craft is quicker (10 to 12 units/s for 5.6)', 9 < sp < 12.5, 'speed %.2f units/s = %.0f km/h' % (sp, sp * 4 * 3.6))
        mats = []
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
            check('victim %d winched by hovering' % (i + 1), got, s); print('  materials kept', await J('[__game.sec.mats.length, __game.sec.vmats.length, __game.renderer.info.programs.length, __game.renderer.info.render.calls]')); mats.append(await J('__game.sec.mats.length + __game.sec.vmats.length'))
            if i == 0:
                # the carry: the stretcher hangs under the craft; shaken, the gauge melts
                await page.evaluate(PUT % (v['x'], v['y'] + 6, v['z'])); await page.wait_for_timeout(2500)
                b = await J("(() => { const G = __game, d = G.drone, b = G.sec.bob; return { under: +(d.pos.y - b.y).toFixed(2), off: +Math.hypot(d.pos.x - b.x, d.pos.z - b.z).toFixed(2), line: G.sec.line, vis: G.sec.litter.visible, etat: G.sec.etat, k: G.secK() }; })()")
                check('the stretcher hangs under the craft', b['vis'] and 0.9 < b['under'] < 1.3 and b['off'] < 0.4, b)
                c = await J("(() => { const d = __game.drone; return [d.pos.x, d.pos.y, d.pos.z]; })()")
                await shot('civiere', [c[0] + 3.2, c[1] + 0.2, c[2] + 2.6, c[0], c[1] - 0.6, c[2]], 50)
                # stepped by the test at the physics' own step (no wall clock), the stick set by the test: hover, a gentle flight, one launch and stop, a rough flight
                r = await J("""(() => { const G = __game, d = G.drone, S = G.sec, h = 1 / 120, out = {}; const p = [d.pos.x, d.pos.y, d.pos.z];
                  const fly = (n, f) => { const e = S.etat, t = S.t; let mx = 0; for (let i = 0; i < n; i++) { G.input.pitch = f(i / 120); G.tick(h); mx = Math.max(mx, S.ang * 57.3); } G.input.pitch = 0; return [+(e - S.etat - S.rate * (S.t - t)).toFixed(2), +mx.toFixed(0)]; };
                  const up = () => { d.pos.set(p[0], p[1] + 20, p[2]); d.vel.set(0, 0, 0); fly(360, () => 0); };
                  let e = S.etat; fly(672, () => 0); out.calm = +(e - S.etat).toFixed(2);
                  up(); out.gentle = fly(960, (t) => t < 2 ? 0.6 * t / 2 : t < 4 ? 0.6 : t < 6 ? 0.6 * (6 - t) / 2 : 0);      // half stick, eased in and out over 2 s
                  up(); out.launch = fly(480, () => 1); out.vmax = +d.vel.length().toFixed(1); out.stop = fly(480, () => 0);      // the stick pushed full at once, then let go at once
                  up(); out.rough = fly(960, (t) => Math.floor(t / 2) % 2 ? -1 : 1); fly(360, () => 0);                      // the stick thrown from end to end every 2 s (a line of 4.6 m swings in 4.3 s: quicker wiggles hardly move it)
                  d.pos.set(p[0], p[1], p[2]); d.vel.set(0, 0, 0); return out; })()""")
                print('  carry (points lost to the swing, peak angle):', r)
                check('held still, the gauge only melts with time (under 1 point in 5.6 s)', r['calm'] < 1, r['calm'])
                check('flown gently (half stick eased over 2 s), the swing costs under 2 points', r['gentle'][0] < 2, r['gentle'])
                check('flown roughly (stick end to end every 2 s for 8 s), the hiker loses over 20 points', r['rough'][0] > 20, 'rough %s; one full-stick launch %s, one full stop %s (top %.1f units/s)' % (r['rough'], r['launch'], r['stop'], r['vmax']))
                hit = await J("(() => { const G = __game; G.drone.vel.x = 9; for (let i = 0; i < 30; i++) G.tick(1 / 120); return new Promise((res) => setTimeout(() => res({ hit: document.getElementById('sec-hud').classList.contains('hit'), tip: document.getElementById('sec-tip').textContent }), 250)); })()")
                check('the display flashes and says so when the swing costs', hit['hit'] and 'Secousses' in hit['tip'], hit)
                # the replay while a hiker is carried: the stretcher hangs under the replayed craft, the rope is not stretched across the scene
                rp = await J("""(async () => { const G = __game, S = G.sec, w = (ms) => new Promise((r) => setTimeout(r, ms)); G.drone.vel.set(0, 0, 0); for (let i = 0; i < 240; i++) G.tick(1 / 120);
                  if (!G.hasReplay || !G.startReplay) return { skip: 'no replay on __game' }; const e = S.etat; G.openMenu('pause'); G.startReplay(); await w(600); const out = { state: G.game.state, n: S.carry.length, far: [] };
                  for (const f of [0.2, 0.6, 0.97]) { G.seekReplay(G.rp.dur * f); await w(350); const d = G.drone.pos, L = S.litter; out.far.push([+G.rp.t.toFixed(1), L.visible, L.visible ? +Math.hypot(L.position.x - d.x, L.position.y - d.y, L.position.z - d.z).toFixed(2) : 0, S.rope.visible ? +S.rope.scale.y.toFixed(2) : 0]); }
                  out.fin = document.getElementById('sec-fin').hidden; G.stopReplay(); await w(400); out.after = G.game.state; if (G.game.state === 'paused') G.resumeGame(); await w(300); out.back = G.game.state; out.etat = [e, S.etat]; return out; })()""")
                print('  replay', rp)
                if 'skip' not in rp: check('replay during a carry: the stretcher under the replayed craft (rope under 1.3 units), none before the pick-up', rp['state'] == 'replay' and all(f[2] < 1.3 and f[3] < 1.3 for f in rp['far']) and rp['far'][-1][1] and rp['back'] == 'play', rp)
                await page.evaluate("__game.drone.vel.set(0, 0, 0)"); await page.wait_for_timeout(1500)
            base = await J("[__game.SEC.BASE[0], __game.sec.relay.position.y, __game.SEC.BASE[1]]")
            await page.evaluate(PUT % (base[0], base[1] + 5, base[2])); await page.wait_for_timeout(800)
            if not await wait("__game.dist.list[__game.dist.cur].id === 'global-cal1' && __game.secSurf(__game.SEC.BASE[0], __game.SEC.BASE[1]) !== null", 60): print('  cal1 not back')
            done = await lower(base[0], base[2], base[1], 'relais' if i == 0 else None); s = await J(STATE)
            check('victim %d set down at the relay' % (i + 1), done and len(s['scores']) == i + 1 and s['scores'][i] > 0, s)
        check('materials do not pile up from one hiker to the next', len(set(mats)) == 1 and mats[0] < 30, mats)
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

async def part_hopital():
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?niveau=global&lieu=callelongue')
    await wait("!!(window.__game && __game.world.city && __game.city.col) && !__game.depart.busy && document.getElementById('loading').hidden !== false && __game.game.state === 'menu'", 240)
    r = await J("__tarpin.missions.secours({ variante: 'hopital' })"); await page.wait_for_timeout(1000)
    await page.evaluate("(() => { const G = __game; G.setQuality('high', true); G.setAmbiance('%s'); G.settings.cam = 'chase'; })()" % SKY)
    s = await J(STATE); check("__tarpin.missions.secours('hopital') starts with one hiker", r and s['on'] and s['n'] == 1, [r, s, await J("document.getElementById('toast').textContent")])
    if not (r and s['on']): print('  console', logs[-6:])
    if not (r and s['on']): r = await J("__tarpin.missions.secours({ variante: 'hopital' })"); await page.wait_for_timeout(1000); print('  second try', r)
    # nobody brought back: no record, the card says the rescue team takes over; Échap on the card gives the pause sheet alone, and back
    await page.evaluate(PUT % (-439.75, 30, 2383.35)); await page.wait_for_timeout(600); await page.evaluate("__game.sec.etat = 0"); await page.wait_for_timeout(900)
    lost = await J("({ over: __game.sec.over, t: document.getElementById('sec-fin-t').textContent, r: document.getElementById('sec-fin-r').hidden, rec: localStorage.getItem('tarpin-secours'), shown: !document.getElementById('sec-fin').hidden })")
    check('a run where nobody is brought back is no record', lost['over'] and lost['shown'] and lost['r'] and not lost['rec'] and 'relais' in lost['t'], lost)
    await page.keyboard.press('Escape'); await page.wait_for_timeout(600); a = await J("({ state: __game.game.state, card: document.getElementById('sec-fin').hidden, quit: !document.getElementById('sec-quit').hidden })")
    await page.keyboard.press('Escape'); await page.wait_for_timeout(600); b = await J("({ state: __game.game.state, card: document.getElementById('sec-fin').hidden })")
    check('Échap on the result card: the pause sheet alone, then the card again', a['state'] == 'paused' and a['card'] and a['quit'] and b['state'] == 'play' and not b['card'], [a, b])
    await page.click('#sec-fin-again'); await page.wait_for_timeout(1200)
    v = await to_victim(); t = await on_trail(v); print('  victim', v, t)
    check('victim on a trail and on the ground', v['fixed'] and t['trail_m'] < 2.5 and abs(t['vic_y'] - t['surf']) < 0.02, t)
    got = await pickup(v); s = await J(STATE); check('victim winched', got, s)
    KURG = await J("__game.SEC.KURG"); k = await J("__game.sec.kWant"); check('« urgence » : the craft is quicker with the hiker for the hospital', k == KURG, k)
    # where the pointer leads from the calanques: a point of the corridor, not the hospital through the walls
    aim = await J("(() => { const G = __game; G.secAim(); return { via: G.sec.via, aim: [G.sec.aim.x, G.sec.aim.z], label: document.getElementById('arrow-d').textContent }; })()")
    check('the pointer leads through the corridor of Montredon', aim['via'], aim)
    # the urgent leg on the keys for 8 s from high up: the speed, and what it does to the stretcher
    c = await J("(() => { const d = __game.drone; return [d.pos.x, d.pos.y, d.pos.z]; })()")
    await page.evaluate(PUT % (c[0], c[1] + 40, c[2])); await page.wait_for_timeout(1500); e0 = (await J(STATE))['etat']
    await page.keyboard.down('ArrowUp'); await page.wait_for_timeout(8000); sp = await J("__game.drone.vel.length()"); ang = await J("__game.sec.ang * 57.3"); await page.keyboard.up('ArrowUp'); await page.wait_for_timeout(2500); e1 = (await J(STATE))['etat']
    check('urgent leg flown on the keys: about 19 units/s', 15 < sp < 21, 'speed %.1f units/s = %.0f km/h, stretcher trailing %.0f°, état %.1f → %.1f in 12 s' % (sp, sp * 4 * 3.6, ang, e0, e1))
    # the corridor flown in real time at the urgent speed by an autopilot in the page, on the keys as a pilot would: ArrowUp held, the height
    # held with KeyW / KeyS from the highest ground seen ahead, the heading turned towards the pointer (0.28 rad/s at most). The craft is
    # never moved by the test during the leg. The districts must be built before the craft reaches them (secAhead), or it slows (sec.cap)
    await page.evaluate("""(() => { const G = __game, K = G.keys; window.__ap = { on: true, slow: 0, n: 0, minK: 9, lt: [], c0: G.game.crashes, t0: performance.now(), sh0: G.sec.shake, shL: G.sec.shake, shStart: 0, shTurn: 0, shStraight: 0, shBrake: 0, lost: 0, eL: 100, seen: [], unb: 0, brakes: 0, up: 0, down: 0, minClear: 1e9, fps: [] };
      try { new PerformanceObserver((l) => { for (const e of l.getEntries()) __ap.lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
      G.sec.etat = 100; __ap.last = performance.now(); let fwd = false, brakeT = 0;
      const key = (k, on) => { if (on) K.add(k); else K.delete(k); };
      const step = () => { const d = G.drone, S = G.sec, A = __ap; if (!A.on) { for (const k of ['ArrowUp', 'KeyW', 'KeyS']) K.delete(k); return; } requestAnimationFrame(step); const now = performance.now(), dt = Math.min(0.1, (now - A.last) / 1000); A.last = now; if (dt > 0) A.fps.push(dt);
        if (d.state === 'crash' && !A.hitAt) A.hitAt = [+d.pos.x.toFixed(1), +d.pos.y.toFixed(1), +d.pos.z.toFixed(1), G.dist.list[G.dist.cur].id, +(G.secSurf(d.pos.x, d.pos.z) || 0).toFixed(1)];
        if (G.game.state !== 'play' || d.state !== 'fly') { for (const k of ['ArrowUp', 'KeyW', 'KeyS']) K.delete(k); fwd = false; return; }
        const ax = S.aim.x - d.pos.x, az = S.aim.z - d.pos.z; let e = Math.atan2(-ax, -az) - d.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); d.yaw += Math.max(-0.28 * dt, Math.min(0.28 * dt, e));
        const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw); let far = -1e9, near = -1e9;
        for (let m = 0; m <= 260; m += 10) for (const o of [-10, 0, 10]) { const s = G.secSurf(d.pos.x + fx * m - fz * o, d.pos.z + fz * m + fx * o); if (s === null) { if (m === 10 && o === 0 && G.secDistAt(d.pos.x + fx * m, d.pos.z + fz * m) >= 0) A.unb++; continue; } far = Math.max(far, s); if (m <= 40) near = Math.max(near, s); }
        const under = G.secSurf(d.pos.x, d.pos.z); if (under !== null) A.minClear = Math.min(A.minClear, d.pos.y - under);
        const want = far > -1e8 ? far + 14 : d.pos.y, up = d.pos.y < want - 1, down = d.pos.y > want + 25;          // within that band the assisted mode holds the height by itself (no throttle)
        key('KeyW', up); key('KeyS', down && !up); if (up) A.up += dt; if (down && !up) A.down += dt;
        const wall = near > -1e8 && near > d.pos.y - 5;                     // a slope close ahead higher than the craft: forward is let go while it climbs
        if (wall) brakeT = 0.8; else brakeT = Math.max(0, brakeT - dt);
        const go = brakeT <= 0; if (go !== fwd) { fwd = go; key('ArrowUp', go); if (!go) A.brakes++; }
        const sh = S.shake - A.shL; A.shL = S.shake; if (now - A.t0 < 4000) A.shStart += sh; else if (!fwd || brakeT > 0) A.shBrake += sh; else if (Math.abs(e) > 0.02) A.shTurn += sh; else A.shStraight += sh; A.lost += Math.max(0, A.eL - S.etat); if (S.etat < 60) S.etat = 100; A.eL = S.etat;
        A.n++; if (S.kNow < S.kWant - 0.05) A.slow++; A.minK = Math.min(A.minK, S.kNow); const id = G.dist.list[G.dist.cur].id; if (!A.seen.includes(id)) A.seen.push(id);
      }; requestAnimationFrame(step); })()""")
    arrived = False
    for k in range(360):
        await page.wait_for_timeout(1000)
        st = await J("(() => { const G = __game, d = G.drone, p = G.secHosp().pad; return { far: Math.hypot(d.pos.x - p[0], d.pos.z - p[1]), sp: G.drone.vel.length(), state: G.game.state, over: G.sec.over, phase: G.sec.phase }; })()")
        if st['over'] or st['phase'] != 'porte': break
        if st['far'] < 14: arrived = True; break
    ap = await J("(() => { const A = __ap, G = __game; A.on = false; for (const k of ['ArrowUp', 'KeyW', 'KeyS']) G.keys.delete(k); const lt = A.lt.filter((x) => x > 50), f = A.fps.slice().sort((a, b) => a - b); return { s: +((performance.now() - A.t0) / 1000).toFixed(1), mission_s: +G.sec.t.toFixed(1), crashes: G.game.crashes - A.c0, slowed_ticks: A.slow, ticks: A.n, fps_median: f.length ? +(1 / f[f.length >> 1]).toFixed(1) : 0, fps_p10: f.length ? +(1 / f[Math.floor(f.length * 0.9)]).toFixed(1) : 0, minK: +A.minK.toFixed(2), unbuilt_10_ahead: A.unb, crash_at: A.hitAt || null, long_tasks_over_50: lt.length, worst_ms: Math.max(0, ...lt), climb_s: +A.up.toFixed(1), descend_s: +A.down.toFixed(1), forward_let_go: A.brakes, min_clearance: +A.minClear.toFixed(1), shake: +(G.sec.shake - A.sh0).toFixed(1), shake_first_4s: +A.shStart.toFixed(1), shake_braking: +A.shBrake.toFixed(1), shake_turning: +A.shTurn.toFixed(1), shake_straight: +A.shStraight.toFixed(1), gauge_lost_in_all: +A.lost.toFixed(1), seen: A.seen }; })()")
    print('  corridor flown on the keys (the gauge is put back to 100 whenever it falls under 60, so that the leg is flown to its end)', ap)
    check('the corridor flown in real time at the urgent speed, height on the throttle keys: arrives over the hospital, no crash, never against a district not built', arrived and ap['crashes'] == 0 and ap['unbuilt_10_ahead'] == 0, ap)
    print('  swing points lost on the leg: %s in all, %s flying straight, %s turning, %s braking for a slope, %s in the first 4 s (SEC.SWING and SEC.SWING_RATE unchanged: for the owner to judge)' % (ap['shake'], ap['shake_straight'], ap['shake_turning'], ap['shake_braking'], ap['shake_first_4s']))
    if not arrived:                                            # the end of the part is still checked: the craft carried to the hospital in hops, the districts built on the way
        st = await J("({ over: __game.sec.over, phase: __game.sec.phase })")
        if not st['over'] and st['phase'] == 'porte':
            hops = await J("(() => { const G = __game, d = G.drone, p = G.secHosp().pad, far = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]), me = far([d.pos.x, d.pos.z]); return G.SEC.WAY.filter((w) => far(w) < me).concat([p]); })()")      # along the corridor (the districts only touch through Montredon)
            for x, z in hops:
                for k in range(60):
                    g = await J("__game.secSurf(%f, %f)" % (x, z)); await page.evaluate("__game.sec.etat = Math.max(__game.sec.etat, 60)")
                    await page.evaluate(PUT % (x, (g if g is not None else 30) + 15, z)); await page.wait_for_timeout(500)
                    if g is not None: break
            print('  carried to the hospital by the test after the leg', await J("({ d: __game.dist.list[__game.dist.cur].id, phase: __game.sec.phase })"))
    await page.evaluate("__game.drone.vel.set(0, 0, 0)"); await page.wait_for_timeout(1500)
    ok = await wait("!!__game.sec.pad && __game.sec.pad.visible", 60); pad = await J("(() => { const G = __game, P = G.sec.pad; if (!P) return null; const [x, z] = G.secHosp().pad, C = G.city.col, o = G.city.off, i = Math.floor((z - o.z + C.hg) / C.cg) * C.n + Math.floor((x - o.x + C.hg) / C.cg); return { y: P.position.y, y_m: +(P.position.y * 4).toFixed(1), roof: G.citySurf(x, z), ground: G.world.groundAt(x, z), building: C.ids[i], d: G.dist.list[G.dist.cur].id, etat: G.sec.etat }; })()")
    check('the helipad stands on the roof of Saint-Joseph (building 1211 of global-sud) at the roof\'s height', ok and pad and pad['building'] == 1211 and abs(pad['y'] - pad['roof']) < 0.02 and pad['roof'] - pad['ground'] > 2, pad)
    if pad:
        px, pz = await J("__game.secHosp().pad")
        await page.evaluate(PUT % (px - 9, pad['y'] + 5, pz + 8)); await shot('helisurface', [px + 5.5, pad['y'] + 3.2, pz + 6.5, px, pad['y'] + 0.4, pz], 55)
        await shot('helisurface-loin', [px - 30, pad['y'] + 16, pz + 40, px, pad['y'], pz], 50)
        await page.evaluate(PUT % (px, pad['y'] + 4, pz)); await page.wait_for_timeout(600)
        done = await lower(px, pz, pad['y'], 'depose-toit'); s = await J(STATE)
        check('the victim set down on the helipad', done and s['over'] and len(s['scores']) == 1, s)
        fin = await J("({ shown: !document.getElementById('sec-fin').hidden, k: document.getElementById('sec-fin-k').textContent, t: document.getElementById('sec-fin-t').textContent, d: document.getElementById('sec-fin-d').textContent, rec: JSON.parse(localStorage.getItem('tarpin-secours') || 'null') })")
        check('result of the héliportage, the hospital named', fin['shown'] and 'Saint-Joseph' in fin['k'] and fin['rec'] and 'hopital' in fin['rec'], fin)
        tx = await J("({ menu: document.getElementById('sec-go-hopital').lastElementChild.textContent, sign: __game.secHosp(), timone: __game.SEC.HOPITAUX[0] })"); check('the interface says the helipad is made up and the Timone off the map; a Timone pad waits in the table', 'fictive' in tx['menu'] and 'Timone' in tx['menu'] and tx['sign']['id'] == 'saint-joseph' and tx['timone']['id'] == 'timone', tx); await shot('resultat-hopital')
    else:
        check('the victim set down on the helipad', False, 'no helipad'); check('result of the héliportage, the hospital named', False, 'no helipad')
        tx = await J("({ sign: __game.secHosp(), timone: __game.SEC.HOPITAUX[0] })"); check('SEC.HOPITAUX: Saint-Joseph used, a Timone pad waits in the table', tx['sign']['id'] == 'saint-joseph' and tx['timone']['id'] == 'timone', tx)
    await page.evaluate("__tarpin.missions.secoursQuitter()"); await page.wait_for_timeout(2500)
    back = await J("({ on: __game.sec.on, near: __game.dist.near, state: __game.game.state })"); check('left by the bridge', not back['on'] and back['near'] == 600, back)
async def part_phone():
    import pathlib, mimetypes
    ROOTP = pathlib.Path(os.environ.get('ROOT', str(pathlib.Path(os.environ.get('TARPIN_TEST', str(pathlib.Path(OUT).parent))) / 'drone')))
    async def serve(route):
        url = route.request.url
        if url.startswith('http://game.test/'):
            f = ROOTP / (url.split('game.test/')[1].split('?')[0] or 'index.html')
            if not f.exists(): return await route.fulfill(status=404, body='')
            return await route.fulfill(path=str(f), content_type=mimetypes.guess_type(str(f))[0] or ('text/html' if f.suffix in ('', '.htm', '.html') else 'application/octet-stream'))
        return await route.abort()
    ctx = await page.context.browser.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
    pg = await ctx.new_page(); await pg.route('**/*', serve); plog = []
    pg.on('console', lambda m: plog.append('[%s] %s' % (m.type, m.text)) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: plog.append('[pageerror] %s' % e))
    await pg.goto('http://game.test/index.html?mission=secours&variante=hopital', wait_until='commit', timeout=120000)
    card = False
    for k in range(240):
        await pg.wait_for_timeout(500)
        if await pg.evaluate("!!window.__game && !document.getElementById('tuto-lourd').hidden"): card = True; break
    lite = await pg.evaluate("({ lite: __game.LITE, level: __game.world.cityId, toasts: [...document.querySelectorAll('.toast, #toast')].map((e) => e.textContent).join(' | ').slice(0, 200) })") if card else None
    check('phone: the heavy-city card is asked before the mission', card, lite)
    if card:
        if STILLS: await pg.screenshot(path='/home/claude/test/k81-tel-carte.jpg', type='jpeg', quality=85)
        await pg.locator('#tl-yes').tap(); on = False
        for k in range(720):
            await pg.wait_for_timeout(500)
            st = await pg.evaluate("({ on: __game.sec.on, busy: __game.sec.busy, state: __game.game.state, level: __game.world.cityId, d: __game.dist.list ? __game.dist.list[__game.dist.cur].id : '', centre_built: !!(__game.dist.list && (__game.dist.cur === 0 || __game.dist.list[0].state)), variant: __game.sec.variant, n: __game.sec.list.length, toast: document.getElementById('toast').textContent, status: document.getElementById('scan-status').textContent, saved: localStorage.getItem('drone-bureau-depart-global') })")
            if st['on'] and st['state'] == 'play': on = True; break
            if not st['busy'] and k > 6: break
        check('phone: the mission starts at Callelongue as the relay (the héliportage is not offered)', on and st['d'] == 'global-cal1' and st['variant'] == 'relais' and st['n'] == 3, st)
        if not on: print('  phone: why (console.warn secours: …)', [l for l in plog if 'secours' in l][:4])
        check('phone: Marseille global opened straight on Callelongue (the centre never built), the saved start of free roam given back', on and not st['centre_built'] and not st['saved'], st)
        if on:
            await pg.wait_for_timeout(2500); hud = await pg.evaluate("({ hud: !document.getElementById('sec-hud').hidden, near: __game.dist.near, hop: document.getElementById('sec-go-hopital').hidden, w: document.getElementById('sec-hud').getBoundingClientRect().width })")
            check('phone: the display is on, the reach of the districts unchanged', hud['hud'] and hud['near'] == 600 and hud['hop'], hud)
            if STILLS: await pg.screenshot(path='/home/claude/test/k81-tel-mission.jpg', type='jpeg', quality=85)
    if plog: print('  phone logs', plog[:8])
    await ctx.close()
for name, part in (('relais', part_relais), ('hopital', part_hopital), ('phone', part_phone)):
    if PART not in ('all', name): continue
    cur[0] = name; print('== part', name)
    try: await part()
    except Exception as e: check('part %s ran to its end' % name, False, repr(e)[:400]); print('  console', logs[-6:])
print('== summary')
for name, rs in by_part.items():
    print('%s %s %d/%d' % ('PASS' if all(ok for ok, _ in rs) else 'FAIL', name, sum(ok for ok, _ in rs), len(rs)))
    for ok, n in rs: print('   %s %s' % ('ok  ' if ok else 'FAIL', n))
print('k81', 'PASS' if res and all(res) else 'FAIL', '%d/%d' % (sum(res), len(res)))
