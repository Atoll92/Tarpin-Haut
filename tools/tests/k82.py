# The Steam release's three linked pieces (4 December 2026): the calanques sprint, the instant restart, the hidden Tarpin Fort medal.
#   PART=all (default) | sprint | relance | fort | daily | stills
#   sprint:  the course is official (getState().courses, OFFICIAL_COURSES), seven gates, medals in order (Tarpin Fort < gold < silver < bronze),
#            started as the home screen starts it, in global-cal1, with three rivals.
#   relance: in that race, flown on the keys, gate 1 passed; R (a real key press) puts the craft back before gate 1: gate 0, time 0, timer not
#            running, craft landed at the start, rivals back at the start, no split shown; the timer waits for the first throttle; Backspace
#            in a race is the old R (back to the last gate); R in free roam keeps the old meaning. Latency from the key event to the end of
#            the first frame drawn after it (relance.last.frame, measured in the page) over RUNS restarts (default 10): PASS under 150 ms.
#            Then from the result screen (a run finished by putting the craft on either side of each gate), and the record's ghost back at t 0.
#   daily:   the daily challenge on the sprint with a made-up ghost: R puts its clock and ghost back to the start.
#   fort:    nothing saved: no Tarpin Fort anywhere; a silver run, then a gold run reveals it (result screen's next medal, the medal bar,
#            getState().courses), then a run under it wins it (medal, `tarpin-fort` kept, achievement `tarpin-fort` fired).
#   stills:  SKY (default doree) pictures of the sprint, k82-*.jpg, from the start and before gates 2, 3, 5, 6, 7.
import json, os, statistics
PART = os.environ.get('PART', 'all'); RUNS = int(os.environ.get('RUNS', '10')); SKY = os.environ.get('SKY', 'doree')
CID = 'sprint-goudes-callelongue'
async def J(js, arg=None): return json.loads(await page.evaluate("async (a) => JSON.stringify(await (" + js + "))", arg))
fails = []
def check(ok, what):
    print('ok  ' if ok else 'FAIL', what)
    if not ok: fails.append(what)
await page.evaluate("localStorage.clear()")
async def start(rivals=0):
    await page.evaluate("(a) => { window.__k82 = __tarpin.startDefaultRace({ courseId: a[0], withRivals: a[1], startNow: true }).then(() => 'ok', (e) => String(e)); }", [CID, rivals])
    for n in range(150):
        await page.wait_for_timeout(1000)
        if await page.evaluate("__game.world.cityId === 'global' && !!__game.world.city && !__game.depart.busy && __game.game.state === 'play' && __game.world.gates.length === 7 && __game.dist.list[__game.dist.cur].id === 'global-cal1'"): break
    await page.wait_for_timeout(1500)
# pass gate i (0-based) at race time t (the craft put on either side of it)
PASS = """((a) => { const G = __game, g = G.world.gates[a.i], n = g.n, d = G.drone;
  G.game.time = a.t; G.game.running = true; d.state = 'fly'; d.landed = false; d.vel.set(0, 0, 0);
  G.game.prev.copy(g.pos).addScaledVector(n, 0.3); d.pos.copy(g.pos).addScaledVector(n, -0.3); G.checkGate();
  return { next: G.game.next, state: G.game.state }; })(a)"""
FINISH = """(async (a) => { const G = __game; for (let i = G.game.next; i < G.world.gates.length; i++) { const g = G.world.gates[i], n = g.n, d = G.drone, t1 = a.t * (i + 1) / G.world.gates.length;
  G.game.running = true; for (let t = G.game.time; t < t1; t += 0.25) { G.game.time = t; d.pos.copy(g.pos).addScaledVector(n, 1.5); G.chronoFrame(0.25); }      // sampled as in play, so that a record keeps its ghost
  G.game.time = t1; G.game.running = true; d.state = 'fly'; d.landed = false; d.vel.set(0, 0, 0);
  G.game.prev.copy(g.pos).addScaledVector(n, 0.3); d.pos.copy(g.pos).addScaledVector(n, -0.3); G.checkGate(); }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const res = document.getElementById('result');
  return { state: G.game.state, time: G.game.time, medal: document.getElementById('res-medal').textContent, cls: res.className, detail: document.getElementById('res-detail').textContent,
    bar: document.getElementById('medals').textContent, fortBar: !!document.querySelector('#medals .m-fort') }; })(a)"""
STATE = """(() => { const G = __game, d = G.drone, s = G.world.spawn.pos, el = document.getElementById('chrono-delta');
  return { next: G.game.next, time: +G.game.time.toFixed(3), running: G.game.running, state: G.game.state, landed: d.landed, dstate: d.state,
    off: +Math.hypot(d.pos.x - s.x, d.pos.z - s.z).toFixed(3), vel: +d.vel.length().toFixed(3), chronoLast: G.chrono.last, delta: el ? el.className : '',
    bots: G.ia.bots.map((b) => ({ next: b.next, t: +b.t.toFixed(2), off: +Math.hypot(b.pos.x - s.x, b.pos.z - s.z).toFixed(2) })), recN: G.rec.n, menu: document.getElementById('menu').hidden,
    last: G.relance.last, n: G.relance.n, cur: G.dist.list[G.dist.cur].id }; })()"""
async def frames(n=2): await page.evaluate("(n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })", n)
async def fly(sec):
    await page.keyboard.down('KeyW'); await page.wait_for_timeout(int(sec * 1000)); await page.keyboard.up('KeyW')

if PART in ('all', 'sprint'):
    info = await J("""((cid) => { const c = __game.officialCourseById(cid); const st = __tarpin.getState(); const row = (st.courses || []).find((x) => x.id === cid);
      return { id: c.id, gates: c.gates.length, km: c.km, m: c.medals.quad, ai: c.aiBestSec, row, list: __game.OFFICIAL_COURSES.map((k) => k.id), allM: __game.OFFICIAL_COURSES.map((k) => [k.id, k.medals.quad]) }; })(a)""", CID)
    print('sprint', info['id'], info['gates'], info['km'], info['m'], info['ai'], info['row'])
    check(info['id'] == CID and CID in info['list'] and info['gates'] == 7, 'the calanques sprint is an official course of seven gates')
    check(bool(info['row']) and info['row']['sprint'] and info['row']['fort'] is None, 'getState().courses has it, a sprint, its Tarpin Fort hidden')
    for cid, m in info['allM']:
        check(0 < m.get('fort', 0) < m['or'] < m['argent'] < m['bronze'], f'{cid}: Tarpin Fort {m.get("fort")} < gold {m["or"]} < silver < bronze')
    await start(3)
    st = await J(STATE); print('started', st)
    check(st['cur'] == 'global-cal1' and len(st['bots']) == 3 and st['next'] == 0, 'started in global-cal1 with three rivals')

if PART in ('all', 'relance'):
    if PART == 'relance': await start(3)
    await page.evaluate("document.querySelector('canvas')?.focus?.()")
    lat, ms = [], []
    for k in range(RUNS):
        await fly(0.9)
        if k == 0:
            st = await J(STATE); print('flying', {x: st[x] for x in ('time', 'running', 'landed')})
            check(st['running'] and st['time'] > 0.3, 'the throttle took off and the timer runs')
            r = await J(PASS, {'i': 0, 't': max(st['time'], 1.0)}); print('gate 1', r)
            await page.wait_for_timeout(600)
            await page.keyboard.press('Backspace'); await frames(2)
            b = await J("(() => { const G = __game, g = G.world.gates[0].pos, d = G.drone.pos; return { next: G.game.next, off: +Math.hypot(d.x - g.x, d.z - g.z).toFixed(2), n: G.relance.n }; })()")
            print('backspace', b); check(b['next'] == 1 and b['off'] < 0.5 and b['n'] == 0, 'Backspace in a race: back to the last gate, not a restart')
            await fly(0.6)
        await page.keyboard.press('KeyR'); await frames(3)
        st = await J(STATE)
        if k == 0:
            print('restart', st)
            check(st['next'] == 0 and st['time'] == 0 and not st['running'] and st['landed'] and st['dstate'] == 'fly' and st['off'] < 0.1 and st['vel'] < 0.1, 'R: gate 0, time 0, timer stopped, landed at the start')
            check(all(b['next'] == 0 and b['t'] == 0 and b['off'] < 3 for b in st['bots']), 'R: the rivals back at the start')
            check(st['chronoLast'] is None and 'on' not in st['delta'].split(), 'R: no split left on screen')
            check(st['recN'] <= 8, f'R: the recorder started again ({st["recN"]} samples)')
            await page.wait_for_timeout(1200)
            w = await J(STATE); check(w['time'] == 0 and not w['running'], 'the timer waits for the first throttle')
        if st['last'] and st['last']['frame'] is not None: lat.append(st['last']['frame']); ms.append(st['last']['ms'])
    print('latency key -> first frame (ms)', lat, 'handler', ms)
    if lat: print(f'   median {statistics.median(lat):.1f}  max {max(lat):.1f}  handler median {statistics.median(ms):.2f} max {max(ms):.2f}')
    check(len(lat) == RUNS and max(lat) < 150, f'every restart drawn within 150 ms of the key ({len(lat)} of {RUNS})')
    # from the result screen, and the record's ghost
    r = await J(FINISH, {'t': 120}); print('finished', r)
    check(r['state'] == 'finished', 'a run finished (the result screen)')
    await page.keyboard.press('KeyR'); await frames(3)
    st = await J(STATE); print('restart from the result', {x: st[x] for x in ('state', 'menu', 'next', 'time', 'last')})
    check(st['state'] == 'play' and st['menu'] and st['next'] == 0 and st['last']['frame'] is not None and st['last']['frame'] < 150, 'R on the result screen: back at the start at once')
    g = await J("(() => { const G = __game, m = G.chrono.mesh, f = G.chrono.pb && G.chrono.pb[0]; return { pb: G.chrono.pb ? G.chrono.pb.length : 0, kind: G.chrono.kind, vis: !!(m && m.visible), t: G.game.time, off: m && f ? +Math.hypot(m.position.x - f[1], m.position.z - f[3]).toFixed(2) : null }; })()")
    print('record ghost', g); check(g['pb'] > 3 and g['kind'] == 'record' and g['vis'] and g['off'] < 0.5, 'the record ghost waits at its first frame, on race time 0')
    # free roam keeps the old R
    n0 = await page.evaluate("__game.relance.n")
    await page.evaluate("__game.setPlay('free', true)"); await page.wait_for_timeout(300)
    if await page.evaluate("__game.game.state !== 'play'"): await page.evaluate("__game.startGame()"); await page.wait_for_timeout(500)
    await fly(0.5); await page.keyboard.press('KeyR'); await frames(2)
    n1 = await page.evaluate("__game.relance.n"); check(n1 == n0, 'free roam: R keeps its old meaning (no race restart)')
    await page.evaluate("__game.setPlay('course', true)")

if PART in ('all', 'daily'):
    await page.evaluate("__game.openMenu('menu')"); await page.wait_for_timeout(300)
    await page.evaluate("""() => { const s = [-613, -3.2, 2288]; const gh = []; for (let i = 0; i <= 40; i++) gh.push([i * 0.5, s[0] + i * 1.2, s[1] + 1 + i * 0.05, s[2] + i * 0.7, 0, 0, 0, 1]);
      window.__k82d = __tarpin.startDailyChallenge({ challenge: { date: '2026-12-04', number: 4, mode: 'race', courseId: 'sprint-goudes-callelongue', level: 'global', durationSec: 74, title: 'test', rivals: 0 }, ghost: gh, ghostPilot: 'Fantôme test' }, { rivals: 0 }).then(() => 'ok', (e) => String(e)); }""")
    for n in range(120):
        await page.wait_for_timeout(1000)
        if await page.evaluate("__game.game.state === 'play' && __game.viral.daily.active && __game.world.gates.length === 7 && !__game.depart.busy"): break
    await page.wait_for_timeout(1500)
    await fly(2.0)
    a = await J("(() => { const D = __game.viral.daily, m = D.ghostMesh; return { el: +D.elapsed.toFixed(2), left: +D.timeLeft.toFixed(2), target: D.targetSec, gx: m ? +m.position.x.toFixed(2) : null }; })()"); print('daily flying', a)
    await page.keyboard.press('KeyR'); await frames(3)
    b = await J("(() => { const D = __game.viral.daily, m = D.ghostMesh; return { el: +D.elapsed.toFixed(2), left: +D.timeLeft.toFixed(2), target: D.targetSec, fin: D.finished, gx: m ? +m.position.x.toFixed(2) : null, n: __game.relance.n, active: D.active }; })()"); print('daily restart', b)
    check(a['el'] > 0.5 and b['el'] == 0 and b['left'] == b['target'] and not b['fin'] and b['active'], 'daily challenge: R puts its clock back to the start')
    check(b['gx'] is not None and abs(b['gx'] - (-613)) < 0.2 and (a['gx'] or 0) > b['gx'], 'daily challenge: its ghost back at its first frame')
    await page.evaluate("__tarpin.stopDailyChallenge && __tarpin.stopDailyChallenge()")

if PART in ('all', 'fort'):
    await page.evaluate("__game.openMenu('menu')"); await page.wait_for_timeout(300)
    await page.evaluate("() => { for (const k of Object.keys(localStorage)) if (k.includes('sprint-goudes-callelongue') || k === 'tarpin-fort' || k === 'tarpin-succes') localStorage.removeItem(k); }")
    m = await J("(() => __game.officialCourseById('" + CID + "').medals.quad)()"); print('medals', m)
    ev = await page.evaluate("() => { window.__k82ev = []; window.addEventListener('tarpin:succes', (e) => window.__k82ev.push(e.detail.id)); window.addEventListener('tarpin:tarpin-fort', (e) => window.__k82ev.push('fort:' + e.detail.time)); return 1; }")
    async def run(t):
        await page.evaluate("__game.openMenu('menu')"); await page.wait_for_timeout(300)
        await start(0); return await J(FINISH, {'t': t})
    r = await run(m['argent'] - 0.5); print('silver run', r)
    check('argent' in r['medal'].lower() and 'or' in r['detail'].lower() and not r['fortBar'] and 'Tarpin' not in r['detail'], 'silver: next medal gold, no Tarpin Fort anywhere')
    row = await J("(() => (__tarpin.getState().courses || []).find((x) => x.id === '" + CID + "'))()"); check(row['fort'] is None, 'getState: still hidden after silver')
    r = await run(m['or'] - 0.5); print('gold run', r)
    check(r['cls'] == 'medal-or' and 'Tarpin Fort' in r['detail'] and r['fortBar'], 'gold: the result gives Tarpin Fort as the next medal and the bar shows it')
    row = await J("(() => (__tarpin.getState().courses || []).find((x) => x.id === '" + CID + "'))()"); print('row', row)
    check(row['fort'] == m['fort'] and not row['fortHeld'], 'getState: Tarpin Fort revealed, not yet won')
    await page.screenshot(path='/home/claude/test/k82-or.png')
    r = await run(m['fort'] - 0.4); print('fort run', r)
    kept = await page.evaluate("localStorage.getItem('tarpin-fort')"); evs = await page.evaluate("window.__k82ev")
    print('kept', kept, 'events', evs)
    check(r['cls'] == 'medal-fort' and 'Tarpin Fort' in r['medal'], 'under it: the Tarpin Fort medal')
    check(kept and CID in kept and 'tarpin-fort' in evs, 'kept on the device and the achievement fired')
    row = await J("(() => (__tarpin.getState().courses || []).find((x) => x.id === '" + CID + "'))()"); check(row['fortHeld'] and row['fortHeld'] < m['fort'], 'getState: Tarpin Fort won')
    await page.screenshot(path='/home/claude/test/k82-fort.png')

if PART == 'stills':
    await start(0)
    await page.evaluate("(sky) => { const G = __game; G.setAmbiance(sky); G.settings.cam = 'chase'; }", SKY); await page.wait_for_timeout(2500)
    await page.screenshot(path='/home/claude/test/k82-start.jpg', type='jpeg', quality=88)
    for k in [2, 3, 5, 6, 7]:
        await page.evaluate("""(k) => { const G = __game, g = G.world.gates[k - 1], p = k > 1 ? G.world.gates[k - 2].pos : G.world.spawn.pos, dir = g.pos.clone().sub(p).normalize();
          G.drone.pos.copy(g.pos).addScaledVector(dir, -4); G.drone.vel.set(0, 0, 0); G.drone.landed = false; G.drone.yaw = Math.atan2(-dir.x, -dir.z); G.game.prev.copy(G.drone.pos); G.game.next = k - 1; G.paintGates(k - 1); }""", k)
        await page.wait_for_timeout(2200)
        await page.screenshot(path=f'/home/claude/test/k82-g{k}.jpg', type='jpeg', quality=88)
print('FAIL' if fails else 'PASS', fails)
