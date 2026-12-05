"""The built game against a real scores server (server.ts), end to end, in a browser.
   1. npm run build
   2. .venv/bin/python tools/tests/serveur-e2e.py   starts its own server (port 3199, an empty database in a temporary folder, transfer
      codes of 4 s, an admin token of its own) and stops it at the end; or, with BASE=http://127.0.0.1:3100/ and ADMIN=<token>, uses a
      server already running (the transfer code's expiry is then skipped). OUT for the pictures.
   The page is the site as the server gives it (or, with BASE pointing at another origin, the GitHub Pages build made with VITE_API_BASE).
   What it does: the home screen asks the server (not the device) for the boards; a name and a quarter are synced with the device key;
   the Défi du jour (Corniche) is started for real and flown by hand through its 24 gates at 9 game units a second (the craft posed
   frame by frame, cine.puppet, so that the engine's own gate check, race clock and replay sample run); the result form is sent; the
   server's verdict is printed, then the boards. Then the rival's ghost: the page's run on the day's course is sent with its ghost, a
   faster pilot's run and ghost are sent through the API, and the page's next run asks for it and flies with it. GL=gpu uses the machine's GPU, HEADED=1 shows the window."""
import asyncio, json, os, pathlib, secrets, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
from slot import take_slot

ROOT = pathlib.Path(__file__).resolve().parents[2]
OWN = 'BASE' not in os.environ
BASE = os.environ.get('BASE', 'http://127.0.0.1:3199/')
ADMIN = os.environ.get('ADMIN', secrets.token_hex(16))
TTL = 4
OUT = pathlib.Path(os.environ.get('OUT', pathlib.Path(__file__).resolve().parents[2] / '.test' / 'out')); OUT.mkdir(parents=True, exist_ok=True)
API = os.environ.get('API', BASE)                     # where the scores server is, when the page comes from elsewhere
SPEED = float(os.environ.get('SPEED', '9'))

FLY = """async ([speed]) => {
  const G = window.__game, { game, drone, world, cine, renderer } = G;
  const nextFrame = () => new Promise((res) => { const f0 = renderer.info.render.frame; const w = () => (renderer.info.render.frame > f0 ? res() : setTimeout(w, 4)); w(); });
  cine.puppet = true; drone.state = 'fly'; drone.landed = false; drone.grounded = false; game.running = true;
  let t = game.time, p = drone.pos.clone();
  for (let i = 0; i < world.gates.length; i++) {
    const g = world.gates[i], dir = g.pos.clone().sub(p).normalize(), target = g.pos.clone().addScaledVector(dir, 0.3);
    const legT = p.distanceTo(target) / speed, steps = Math.max(1, Math.ceil(legT / 0.25));
    const v = target.clone().sub(p).divideScalar(legT), from = p.clone();
    for (let k = 1; k <= steps; k++) {
      game.prev.copy(drone.pos);
      drone.pos.copy(from).lerp(target, k / steps); drone.vel.copy(v); drone.state = 'fly';
      game.time = t + legT * k / steps;
      G.checkGate();
      await nextFrame();
      if (game.state !== 'play') break;
    }
    t += legT; p = target.clone();
    if (game.state !== 'play') break;
  }
  cine.puppet = false;
  return { next: game.next, time: game.time, state: game.state };
}"""

def start_server():
    tmp = tempfile.mkdtemp(prefix='tarpin-e2e-')
    env = {**os.environ, 'NODE_ENV': 'production', 'PORT': '3199', 'HOST': '127.0.0.1', 'DB_PATH': tmp + '/t.sqlite', 'BACKUP_DIR': tmp + '/b',
           'ADMIN_TOKEN': ADMIN, 'TRANSFER_CODE_TTL_SEC': str(TTL), 'LEGACY_JSON': tmp + '/none.json'}
    p = subprocess.Popen(['node', '--disable-warning=ExperimentalWarning', 'server.ts'], cwd=ROOT, env=env)
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + 'api/health', timeout=1); return p, tmp
        except Exception: time.sleep(0.5)
    p.kill(); raise SystemExit('the server did not start')

CHECKS = []
def check(name, ok, extra=''):
    CHECKS.append((name, bool(ok)))
    print(('  ok  ' if ok else '  NOT OK  ') + name, extra)

async def api(page, method, path, body=None, ip=None, admin=False):
    h = {'Content-Type': 'application/json'}
    if ip: h['X-Forwarded-For'] = ip
    if admin: h['Authorization'] = 'Bearer ' + ADMIN
    r = await page.request.fetch(API + 'api/' + path, method=method, headers=h, data=json.dumps(body) if body is not None else None)
    try: j = await r.json()
    except Exception: j = None
    return r.status, j

async def devices_and_circuits(page):
    """« Jouer sur un autre appareil » and « Circuits de la communauté », from the page's own client (window.__tarpin.comm)"""
    C = 'window.__tarpin.comm'
    me = await page.evaluate("({ id: window.__tarpin.getState().pilotId })")
    # a second device with a pilot of its own and some tallies
    other = {'pilotId': 'p-e2e-autre', 'deviceKey': 'e2e-autre-appareil-0123456789'}
    st, _ = await api(page, 'POST', 'players/sync', {**other, 'pilotName': 'Téléphone', 'km': 0.4, 'eur': 12})
    check('second device synced', st == 200)
    r = await page.evaluate(C + '.transfertCode()')
    check('transfer code made by the page', r['ok'] and len(r['data']['code']) == 10, r.get('data', {}).get('code'))
    code = r['data']['code']
    check('its link opens the game', r['data']['url'].endswith('play.html?transfert=' + code.replace('-', '')))
    st, j = await api(page, 'POST', 'me/transfert/voir', {'code': code})
    check('the code names the pilot', st == 200 and j['pilotName'] == 'Testeur Serveur', j)
    st, j = await api(page, 'POST', 'me/lier', {**other, 'code': code})
    check('linking merges the second device’s pilot', st == 200 and j['pilotId'] == me['id'] and j['merged'] and abs(j['merged']['km'] - 0.4) < 1e-6, j)
    st, _ = await api(page, 'POST', 'me/lier', {**other, 'code': code}, ip='10.9.0.1')
    check('a code works once', st == 404)
    st, j = await api(page, 'POST', 'players/sync', {**other, 'km': 0.05})
    check('the second device now speaks for the first pilot', st == 200 and j.get('pilotId') == me['id'], j and j.get('pilotId'))
    if OWN:
        r = await page.evaluate(C + '.transfertCode()')
        await asyncio.sleep(TTL + 1)
        st, _ = await api(page, 'POST', 'me/lier', {'deviceKey': 'e2e-troisieme-0123456789', 'code': r['data']['code']}, ip='10.9.0.2')
        check('a code expires', st == 404)
    ids = await page.evaluate(C + '.identites()')
    check('two devices on the pilot', ids['ok'] and len(ids['data']['identites']) == 2, ids)
    o = [x for x in ids['data']['identites'] if not x['current']][0]
    r = await page.evaluate(f'{C}.retirerIdentite({o["id"]})')
    check('the other device removed', r['ok'] and r['data']['removed'])
    mine = [x for x in ids['data']['identites'] if x['current']][0]
    r = await page.evaluate(f'{C}.retirerIdentite({mine["id"]})')
    check('the last device stays', not r['ok'] and r['status'] == 409, r)
    good = (await page.evaluate(C + '.transfertCode()'))['data']['code']
    for i in range(5):
        await api(page, 'POST', 'me/lier', {'deviceKey': 'e2e-pirate-0123456789', 'code': 'ZZZZZZZ' + '23456'[i]}, ip='10.9.9.9')
    st, _ = await api(page, 'POST', 'me/lier', {'deviceKey': 'e2e-pirate-0123456789', 'code': good}, ip='10.9.9.9')
    check('five wrong codes lock the address out, even with the right one', st == 429)

    # community circuits
    gates = [[-60, 12, 20, 0, 'Départ'], [-60, 14, -30, 0], [-20, 16, -60, 1.57], [30, 14, -40, 3.14, 'Arrivée']]
    r = await page.evaluate("(g) => window.__tarpin.comm.publish({ nom: 'Tour test e2e', gates: g })", gates)
    check('circuit published, waiting for approval', r['ok'] and r['data']['statut'] == 'en-attente', r)
    cid = r['data']['id']
    r = await page.evaluate("(g) => window.__tarpin.comm.publish({ nom: 'Connard13', gates: g })", gates)
    check('a rude name is refused with its reason', not r['ok'] and r['reason'] == 'refus' and r['status'] == 422, r.get('message'))
    r = await page.evaluate(C + ".list({ niveau: 'global', tri: 'recent' })")
    check('not listed before approval', r['ok'] and len(r['data']['circuits']) == 0)
    st, _ = await api(page, 'POST', f'admin/circuits/{cid}', {'action': 'approuver'}, admin=True)
    st2, _ = await api(page, 'GET', 'admin/circuits')
    check('the admin approves (and the desk wants its token)', st == 200 and st2 == 401)
    r = await page.evaluate(C + ".list({ niveau: 'global', tri: 'recent' })")
    check('listed once approved', r['ok'] and r['data']['circuits'][0]['id'] == cid)
    r = await page.evaluate(f'{C}.get({cid})')
    check('fetched with its gates', r['ok'] and r['data']['gates'][0][4] == 'Départ')
    ok = await page.evaluate(f"(async () => {{ const r = await {C}.get({cid}); return {C}.race(r.data); }})()")
    await page.evaluate("window.__game.startGame()")
    await page.wait_for_function("window.__game.game.state === 'play' && window.__game.world.gates.length === 4", timeout=30000)
    check('raced in the page, its course is c:' + str(cid), ok and await page.evaluate(C + '.courseId()') == f'c:{cid}')
    async with page.expect_response(lambda x: x.url.endswith('/api/runs') and x.request.method == 'POST', timeout=240000) as resp:   # the flight is inside: minutes on the software renderer
        fl = await page.evaluate(FLY, [SPEED])
    rr = await resp.value
    print('circuit flight:', fl)
    body = await rr.json()
    check('its run is checked against its own gates and ranked', rr.status == 200 and body['status'] == 'ok' and body['rank'] == 1, {k: body.get(k) for k in ('status', 'rank', 'reasons')})
    r = await page.evaluate(f'{C}.get({cid})')
    check('the circuit’s record', r['ok'] and r['data']['bestSec'] and len(r['data']['runs']) == 1, r['data'].get('bestSec'))
    r = await page.evaluate(f'{C}.like({cid})')
    check('its author may not like it', not r['ok'] and r['status'] == 403)
    r = await page.evaluate(f"{C}.report({cid}, 'vie-privee')")
    check('nor report it', not r['ok'] and r['status'] == 403)
    r = await page.evaluate(f'{C}.get({cid})')
    check('its author reads its moderation', r['ok'] and r['data'].get('moderation') == {'statut': 'visible', 'motif': None}, r['data'].get('moderation'))

    # the editor's way: big hoops, raced outside commRace, its finish told by tarpin:circuit-fini only
    r = await page.evaluate("(g) => window.__tarpin.comm.publish({ nom: 'Grands cerceaux e2e', gates: g, sizes: [1.2, 1.2, 1.2, 1.2], iaSec: 25 })", gates)
    check('published with sizes, an absolute link', r['ok'] and r['data']['lien'].startswith(BASE) and 'parcours=' + r['data']['slug'] in r['data']['lien'], r.get('data'))
    c2 = r['data']['id']
    await page.evaluate("window.__game.game.state = 'menu'")
    await page.evaluate("(g) => { window.__game.circRun ? window.__game.circRun({ sol: false, gates: g.map((x) => x.slice(0, 4)) }) : null; }", gates)
    ran = await page.evaluate("typeof window.__game.circRun === 'function'")
    if not ran:   # the harness exposes no circRun: commRace, then forget the id, as an editor that raced it on its own would
        await page.evaluate(f"(async () => {{ const r = await {C}.get({c2}); {C}.race(r.data); }})()")
    await page.evaluate("window.__game.startGame()")
    await page.wait_for_function("window.__game.game.state === 'play' && window.__game.world.gates.length === 4", timeout=30000)
    async with page.expect_response(lambda x: x.url.endswith('/api/runs') and x.request.method == 'POST', timeout=240000) as resp:   # the flight is inside: minutes on the software renderer
        await page.evaluate(FLY, [SPEED])
        await page.evaluate(f"window.dispatchEvent(new CustomEvent('tarpin:circuit-fini', {{ detail: {{ courseId: 'c:{c2}', id: {c2}, sec: window.__game.game.time, splits: [], crashes: 0, gates: 4, record: true }} }}))")
    rr = await resp.value
    body = await rr.json()
    req = json.loads(rr.request.post_data)
    check('tarpin:circuit-fini sends its run once, with its sample', rr.status == 200 and req['courseId'] == f'c:{c2}' and req['proof']['course'] == f'c:{c2}' and len(req['proof']['gates']) == 4,
          {k: body.get(k) for k in ('status', 'rank', 'reasons')})
    await page.wait_for_timeout(1500)
    n = (await api(page, 'GET', f'circuits/{c2}'))[1]
    check('one run on its board', len(n['runs']) == 1 and n['sizes'] == [1.2, 1.2, 1.2, 1.2] and n['iaSec'] == 25, len(n['runs']))
    r = await page.evaluate(f"{C}.publish({{ nom: 'Grands cerceaux e2e v2', gates: {json.dumps(gates[:3])}, remplace: {c2} }})")
    check('replaced by its author: same id, board started again', r['ok'] and r['data']['id'] == c2 and len((await api(page, 'GET', f'circuits/{c2}'))[1]['runs']) == 0, r.get('data'))

    r = await page.evaluate(f'{C}.delete({cid})')
    check('its author removes it', r['ok'] and r['data']['deleted'])

async def official_run(page, course, n_gates):
    """the day's course raced again from the launcher, outside the daily challenge: its run goes to POST /api/runs once, with its ghost"""
    runs, resps = [], []
    page.on('request', lambda q: runs.append(q) if q.url.endswith('/api/runs') and q.method == 'POST' else None)
    page.on('response', lambda r: resps.append(r) if r.url.endswith('/api/runs') and r.request.method == 'POST' else None)
    await page.evaluate("window.__game.game.state = 'menu'")
    await page.evaluate('(c) => window.__tarpin.startDefaultRace({ courseId: c, withRivals: 0 })', course)
    await page.wait_for_function("(n) => window.__game.world.gates.length === n && window.__game.game.state === 'play'", arg=n_gates, timeout=240000)
    await page.wait_for_timeout(1500)
    fl = await page.evaluate(FLY, [SPEED])
    print('official flight:', fl)
    await page.wait_for_timeout(8000)
    body = json.loads(runs[0].post_data) if runs else {}
    check('an official course’s run is sent once', len(runs) == 1 and body.get('courseId') == course, (len(runs), body.get('courseId')))
    pb = body.get('pbGhost') or {}
    check('a first time on the course carries its ghost (quarter-second rows)', pb.get('v') == 2 and len(pb.get('d', [])) >= 8 * 20, len(pb.get('d', [])) // 8)
    ans = await resps[0].json() if resps else {}
    check('the server keeps it', ans.get('fantome') == 'garde', {k: ans.get(k) for k in ('status', 'fantome', 'reasons')})

async def rival_ghost(page, course, n_gates):
    """a second pilot flies the same course faster (sent through the API, with its proof and ghost); the page's pilot, slower, gets that
       ghost before the next run and sees it fly, coral, with the other pilot's name and time"""
    g = await page.evaluate("(() => { const W = window.__game.world; return { spawn: [W.spawn.pos.x, W.spawn.pos.y, W.spawn.pos.z], gates: W.gates.map((x) => [x.pos.x, x.pos.y, x.pos.z]) }; })()")
    speed = SPEED * 1.25
    pts = [g['spawn']] + g['gates']
    gates, frames, d = [], [], []
    t, n5, n25 = 0.0, 0.5, 0.25
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]
        dur = sum((b[k] - a[k]) ** 2 for k in range(3)) ** 0.5 / speed
        while n25 <= t + dur:
            u = (n25 - t) / dur
            p = [a[k] + (b[k] - a[k]) * u for k in range(3)]
            d += [round(n25 * 100)] + [round(v * 100) for v in p] + [0, 0, 0, 1000]
            if abs(n25 - n5) < 1e-6:
                frames.append([round(n5, 3)] + [round(v, 3) for v in p])
                n5 += 0.5
            n25 += 0.25
        t += dur
        gates.append([round(t, 3)] + [round(v, 3) for v in b])
    T = round(t, 2)
    d += [round(T * 100)] + [round(v * 100) for v in pts[-1]] + [0, 0, 0, 1000]
    fast = {'pilotId': 'p-e2e-rapide', 'deviceKey': 'e2e-rapide-appareil-0123456789', 'pilotName': 'Rapide e2e'}
    await api(page, 'POST', 'players/sync', {**fast, 'km': 0.1}, ip='10.7.7.7')
    st, j = await api(page, 'POST', 'runs', {**fast, 'courseId': course, 'craft': 'quad', 'flight': 'acro', 'timeSec': T, 'maxKmh': 150,
                                              'proof': {'v': 1, 'course': course, 'gates': gates, 'frames': frames}, 'pbGhost': {'v': 2, 'd': d}}, ip='10.7.7.7')
    check('a faster pilot’s run and ghost are taken', st == 200 and j.get('status') == 'ok' and j.get('fantome') == 'garde', {k: (j or {}).get(k) for k in ('status', 'fantome', 'reasons', 'rank')})
    asked = []
    page.on('response', lambda r: asked.append(r) if '/api/ghost/next' in r.url else None)
    await page.evaluate("window.__game.game.state = 'menu'")
    await page.evaluate('(c) => window.__tarpin.startDefaultRace({ courseId: c, withRivals: 0 })', course)
    await page.wait_for_function("(n) => window.__game.world.gates.length === n && window.__game.game.state === 'play'", arg=n_gates, timeout=240000)
    try:
        await page.wait_for_function("!!(window.__game.rivg && window.__game.rivg.info)", timeout=20000)
    except Exception:
        pass
    info = await page.evaluate("window.__game.rivg.info")
    check('the slower pilot asked the server for the rival’s ghost', len(asked) >= 1 and asked[0].status == 200, [a.url.split('/api/')[1] for a in asked])
    check('…and got the faster pilot’s, ranked 1st', bool(info) and info['name'] == 'Rapide e2e' and info['rank'] == 1 and abs(info['t'] - T) < 0.01, info)
    # half the course on the race clock: the coral ghost flies ahead, on its own path
    seen = await page.evaluate("""async ([speed]) => {
      const G = window.__game, { game, drone, world, cine, renderer, rivg } = G;
      const nextFrame = () => new Promise((res) => { const f0 = renderer.info.render.frame; const w = () => (renderer.info.render.frame > f0 ? res() : setTimeout(w, 4)); w(); });
      cine.puppet = true; drone.state = 'fly'; drone.landed = false; drone.grounded = false; game.running = true;
      const out = []; let t = game.time, p = drone.pos.clone();
      const half = Math.max(2, Math.floor(world.gates.length / 2));
      for (let i = 0; i < half; i++) {
        const g = world.gates[i], dir = g.pos.clone().sub(p).normalize(), target = g.pos.clone().addScaledVector(dir, 0.3);
        const legT = p.distanceTo(target) / speed, steps = Math.max(1, Math.ceil(legT / 0.25)), from = p.clone();
        for (let k = 1; k <= steps; k++) {
          game.prev.copy(drone.pos); drone.pos.copy(from).lerp(target, k / steps); drone.state = 'fly'; game.time = t + legT * k / steps; G.checkGate();
          await nextFrame();
          if (rivg.mesh) out.push({ t: game.time, vis: rivg.mesh.visible, x: rivg.mesh.position.x, y: rivg.mesh.position.y, z: rivg.mesh.position.z, me: [drone.pos.x, drone.pos.y, drone.pos.z] });
        }
        t += legT; p = target.clone();
      }
      return { out, label: rivg.label };
    }""", [SPEED])
    o = seen['out']
    vis = [x for x in o if x['vis']]
    moved = max((abs(a['x'] - b['x']) + abs(a['z'] - b['z']) for a, b in zip(vis, vis[1:])), default=0)
    rows = [d[i:i + 8] for i in range(0, len(d), 8)]

    def at(tt):          # the rival's place on its own rows at race time tt
        k = next((i for i in range(len(rows) - 1) if rows[i + 1][0] / 100 >= tt), len(rows) - 2)
        a, b = rows[k], rows[k + 1]
        u = max(0, min(1, (tt - a[0] / 100) / max(1e-3, (b[0] - a[0]) / 100)))
        return [(a[j] + (b[j] - a[j]) * u) / 100 for j in (1, 2, 3)]
    err = max((sum((x[k] - y) ** 2 for k, y in zip('xyz', at(x['t']))) ** 0.5 for x in vis), default=99)
    check('the coral ghost flies with the run, on the race clock, where the rival flew', len(vis) > 10 and moved > 0 and err < 0.6,
          {'frames': len(o), 'shown': len(vis), 'max error (u)': round(err, 3)})
    check('its label names the rival and the time', seen['label'].startswith('RAPIDE E2E · '), seen['label'])
    if vis:
        e = vis[-1]
        print('rival ahead by', round(sum((e[k] - e['me'][i]) ** 2 for i, k in enumerate('xyz')) ** 0.5, 2), 'units at t =', round(e['t'], 2))
    await page.screenshot(path=str(OUT / 'serveur-5-fantome-rival.png'))
    await page.evaluate("window.__game.rivgSet(false)")
    await page.wait_for_timeout(300)
    check('the switch hides it', not await page.evaluate("window.__game.rivg.mesh.visible") and await page.evaluate("localStorage.getItem('tarpin-fantome-rival')") == '0')
    await page.evaluate("window.__game.rivgSet(true)")

async def main():
    slot = take_slot()                 # the queue shared with run.py (slot.py), before the server takes its port
    srv = start_server() if OWN else None
    try:
        await run()
    finally:
        if srv:
            srv[0].terminate(); srv[0].wait(10); shutil.rmtree(srv[1], ignore_errors=True)
    bad = [n for n, ok in CHECKS if not ok]
    print('E2E', 'OK' if not bad else 'NOT OK: ' + ', '.join(bad))
    sys.exit(0 if not bad else 1)

async def run():
    gl = os.environ.get('GL', 'soft')
    args = ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl'] + (['--enable-gpu', '--use-angle=metal'] if gl == 'gpu' else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=args, headless=not os.environ.get('HEADED'))
        page = await (await b.new_context(viewport={'width': 1280, 'height': 720})).new_page()
        api = []
        page.on('response', lambda r: api.append((r.request.method, r.url.split('?')[0], r.status)) if '/api/' in r.url else None)
        page.on('pageerror', lambda e: print('[pageerror]', e))
        await page.goto(BASE + 'play.html')
        await page.wait_for_function('window.__tarpin && window.__game', timeout=60000)
        await page.wait_for_timeout(2500)
        await page.screenshot(path=str(OUT / 'serveur-1-accueil.png'))
        print('home screen API calls:', api)
        assert any(u.endswith('/api/daily') and s == 200 for _, u, s in api), 'the home screen did not get /api/daily from the server'

        extras = await page.evaluate("window.__tarpin.apiExtras('./api/daily/submit')")
        print('apiExtras:', {k: (v if k != 'deviceKey' else v[:6] + '…') for k, v in extras.items()})
        await page.evaluate("window.__game.quartier.id = 'la-plaine'; window.__tarpin.setPilotName('Testeur Serveur')")
        await page.wait_for_timeout(1500)
        print('after sync:', api[-1])

        daily = json.loads(await (await page.request.get(API + 'api/daily')).text())
        print('daily challenge:', daily['challenge']['id'], daily['challenge']['courseId'])
        await page.evaluate('(d) => window.__tarpin.startDailyChallenge(d)', daily)
        n_gates = daily['challenge'].get('gatesCount') or 24                    # the day's course: a sprint on weekdays, the Corniche or the Grand Tour at weekends
        await page.wait_for_function("(n) => window.__game.world.cityId === 'global' && window.__game.world.gates.length === n && window.__game.game.state === 'play'", arg=n_gates, timeout=240000)
        await page.wait_for_timeout(1500)
        r = await page.evaluate(FLY, [SPEED])
        print('flight:', r)
        try:
            await page.wait_for_selector('input[placeholder="Ex: Minot_13"]', timeout=30000)
        except Exception:
            await page.screenshot(path=str(OUT / 'serveur-2-sans-formulaire.png'))
            print('state:', await page.evaluate("({ s: window.__game.game.state, d: window.__game.viral ? window.__game.viral.daily.active : null })"))
            raise
        await page.screenshot(path=str(OUT / 'serveur-2-arrivee.png'))
        await page.fill('input[placeholder="Ex: Minot_13"]', 'Testeur Serveur')
        async with page.expect_response(lambda x: '/api/daily/submit' in x.url) as resp:
            await page.click('form button[type="submit"]')
        res = await resp.value
        body = await res.json()
        print('submit:', res.status, {k: body.get(k) for k in ('status', 'score', 'isNewRecord', 'reasons', 'runId', 'fantome')})
        await page.wait_for_timeout(2000)
        await page.screenshot(path=str(OUT / 'serveur-3-resultat.png'))
        board = json.loads(await (await page.request.get(API + 'api/daily')).text())
        print('daily board:', [(x['pilotName'], x['score'], x.get('timeSec')) for x in board['leaderboard']], 'ghost frames:', len(board['ghost'] or []))
        quart = json.loads(await (await page.request.get(API + 'api/quartiers')).text())
        print('quarters:', [(q['id'], q['km'], q['pilots']) for q in quart['quartiers'][:3]])
        check('the daily run is taken', res.status == 200 and body.get('status') == 'ok', body.get('reasons'))
        check('the daily run’s ghost is kept for the rivals', body.get('fantome') == 'garde', body.get('fantome'))
        await devices_and_circuits(page)
        await page.screenshot(path=str(OUT / 'serveur-4-circuit.png'))
        await official_run(page, daily['challenge']['courseId'], n_gates)
        await rival_ghost(page, daily['challenge']['courseId'], n_gates)
        await b.close()

asyncio.run(main())
