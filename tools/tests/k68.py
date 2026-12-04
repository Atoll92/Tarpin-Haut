# The time trial of 50-chrono.js (3 December 2026): the big split at each gate and the record's ghost, on an official course.
# COURSE (default corniche-velodrome-cma). The craft is put on either side of each gate and checkGate is called, at made-up race times
# (8 s a gate), with chronoFrame stepped between gates so that the run is sampled as in play. Run 1 (nothing saved): splits against the AI,
# the finish makes the record and keeps its ghost. Run 2: splits against the record (a gate 0.84 s ahead, one 1.12 s behind), the green
# ghost flies on race time, the switch hides it; the run keeps its most assisted mode. Stills k68-*.png; prints PASS or FAIL.
import json, os
COURSE = os.environ.get('COURSE', 'corniche-velodrome-cma')
async def J(js, arg=None): return json.loads(await page.evaluate("async (a) => JSON.stringify(await (" + js + "))", arg))
fails = []
def check(ok, what):
    print('ok  ' if ok else 'FAIL', what)
    if not ok: fails.append(what)
await page.evaluate("localStorage.clear()")
async def start():
    await page.evaluate("(c) => { window.__k68 = __tarpin.startDefaultRace({ courseId: c, withRivals: 0, startNow: true }).then(() => 'ok', (e) => String(e)); }", COURSE)
    for n in range(120):
        await page.wait_for_timeout(1000)
        if await page.evaluate("__game.world.cityId === 'global' && !!__game.world.city && !__game.depart.busy && __game.game.state === 'play' && __game.world.gates.length > 5"): break
    await page.wait_for_timeout(800)
# pass gate i (0-based) at race time t, with chronoFrame stepped since the last gate
PASS = """((a) => { const G = __game, g = G.world.gates[a.i], n = g.n, d = G.drone;
  for (let t = G.game.time; t < a.t; t += 1 / 30) { G.game.time = t; d.pos.copy(g.pos).addScaledVector(n, 1.5); G.chronoFrame(1 / 30); }
  G.game.time = a.t; G.game.running = true; d.state = 'fly'; d.vel.set(0, 0, 0);
  G.game.prev.copy(g.pos).addScaledVector(n, 0.3); d.pos.copy(g.pos).addScaledVector(n, -0.3); G.checkGate();
  const el = document.getElementById('chrono-delta');
  return { next: G.game.next, txt: el.firstChild.textContent, sub: el.lastChild.textContent, cls: el.className, kind: G.chrono.kind, last: G.chrono.last, state: G.game.state }; })(a)"""
await start()
info = await J("(() => { const G = __game; return { n: G.world.gates.length, kind: G.chrono.kind, ref: G.chrono.ref && G.chrono.ref.length, pb: !!G.chrono.pb, flight: G.chrono.flight }; })()")
print('run 1', info)
check(info['kind'] == 'ia' and info['ref'] == info['n'], 'run 1 compares with the AI')
N = info['n']
await page.evaluate("__game.game.running = true; __game.game.time = 0")
r = None
for i in range(N):
    r = await J(PASS, {'i': i, 't': 8.0 * (i + 1)})
    if i == 2:
        print('gate 3', r); check(r['cls'].startswith('on') and r['txt'][:1] in '−+' and ',' in r['txt'] and r['sub'] == 'sur l’IA', 'gate 3: a delta against the AI, French comma')
        await page.wait_for_timeout(250); await page.screenshot(path='/home/claude/test/k68-ia.png')
print('finish', r)
saved = await J("(() => { const k = Object.keys(localStorage).filter((k) => k.endsWith('-fantome')); return { keys: k, len: k.length ? (((f) => f && f.v === 2 ? f.d.length / 8 : f.length)(JSON.parse(localStorage.getItem(k[0])))) : 0 }; })()")
print('saved', saved)
check(saved['len'] > 50, 'the record keeps its ghost')
# run 2: against the record
await page.evaluate("__game.openMenu('menu')"); await page.wait_for_timeout(300)
await start()
info = await J("(() => { const G = __game; return { kind: G.chrono.kind, pb: G.chrono.pb ? G.chrono.pb.length : 0 }; })()")
print('run 2', info)
check(info['kind'] == 'record' and info['pb'] > 50, 'run 2 compares with the record and has its ghost')
await page.evaluate("__game.game.running = true; __game.game.time = 0")
r = await J(PASS, {'i': 0, 't': 8.0 - 0.84}); print('gate 1', r)
check(r['txt'] == '−0,84 s' and (('good' in r['cls'] and r['sub'] == 'sur votre record') or ('best-sec' in r['cls'] and r['sub'] == 'meilleur secteur !')), 'gate 1: −0,84 s green (or purple: a best sector, 50-chrono.js)')
await page.wait_for_timeout(250); await page.screenshot(path='/home/claude/test/k68-avance.png')
r = await J(PASS, {'i': 1, 't': 16.0 + 1.12}); print('gate 2', r)
check(r['txt'] == '+1,12 s' and 'bad' in r['cls'], 'gate 2: +1,12 s red')
await page.wait_for_timeout(250); await page.screenshot(path='/home/claude/test/k68-retard.png')
g = await J("(() => { const G = __game; G.game.time = 20; G.chronoFrame(1 / 60); const m = G.chrono.mesh; return { vis: !!(m && m.visible), at: m ? [m.position.x, m.position.y, m.position.z].map((v) => +v.toFixed(1)) : null, g3: G.world.gates[2].pos.toArray().map((v) => +v.toFixed(1)) }; })()")
print('ghost', g); check(g['vis'], 'the green ghost flies on race time')
await page.evaluate("__game.chronoSetPb(false)")
g = await J("(() => { const G = __game; G.chronoFrame(1 / 60); return { on: G.chrono.pbOn, vis: !!(G.chrono.mesh && G.chrono.mesh.visible), saved: localStorage.getItem('tarpin-fantome-record'), btn: document.getElementById('ch-fantome').textContent }; })()")
print('switch', g); check(not g['on'] and not g['vis'] and g['saved'] == '0', 'the switch hides the ghost and is remembered')
await page.evaluate("__game.chronoSetPb(true)")
fl = await J("(() => { const G = __game; G.setMode('acro'); G.chronoFrame(1 / 60); const a = G.chrono.flight; G.setMode('assist'); G.chronoFrame(1 / 60); const b = G.chrono.flight; G.setMode('acro'); G.chronoFrame(1 / 60); return [a, b, G.chrono.flight, __tarpin.apiExtras('./api/runs').flight]; })()")
print('flight', fl); check(fl[1] == 'assist' and fl[2] == 'assist' and fl[3] == 'assist', 'the run keeps its most assisted mode, sent with the run')
await page.evaluate("__game.setMode('assist')")
# achievements (51-succes.js): those of run 1, then a backflip in acro put together on the attitude
got = await J("(() => JSON.parse(localStorage.getItem('tarpin-succes') || '[]'))()")
print('achievements after run 1', got)
check(all(k in got for k in ['premier-parcours', 'porte-orient', 'sommet-cma']), 'run 1: premier-parcours, porte-orient, sommet-cma')
flip = await J("""(() => { const G = __game, d = G.drone, Q = G.THREE.Quaternion, V = G.THREE.Vector3; G.setMode('acro'); d.state = 'fly'; const got = []; const on = (e) => got.push(e.detail.id); window.addEventListener('tarpin:succes', on);
  for (let k = 0; k <= 60; k++) { d.quat.setFromAxisAngle(new V(1, 0, 0), (k / 60) * 2 * Math.PI); G.succFrame(1 / 60); }
  const back = got.includes('acro-backflip'); G.succ_.sent.delete('acro-backflip');
  got.length = 0; for (let k = 0; k <= 60; k++) { d.quat.setFromAxisAngle(new V(1, 0, 0), -(k / 60) * 2 * Math.PI); G.succFrame(1 / 60); }
  const front = got.includes('acro-backflip'); window.removeEventListener('tarpin:succes', on); d.quat.set(0, 0, 0, 1); G.setMode('assist'); return { back, front }; })()""")
print('flip', flip); check(flip['back'] and not flip['front'], 'a backflip (nose up first) counts, a front flip does not')
errs = [l for l in logs if 'pageerror' in l]
check(not errs, 'no page error ' + str(errs[:3]))
print('FAIL' if fails else 'PASS', fails)
