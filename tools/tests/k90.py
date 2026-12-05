"""« Livraison Tarpin Chaud » (game-src/71-arcade.js), the arcade delivery mode, end to end against a real scores server.
   1. npm run build
   2. GL=gpu .venv/bin/python tools/tests/k90.py   starts its own server (port 3199, an empty database in a temporary folder; never a
      production server), opens play.html from it, and stops it at the end. OUT for the pictures (default .test/out), SPEED the drone's
      pace in game units a second (default 7), HEADED=1 shows the window.
   What it does:
     - the drone: « Drone » of the shell's Circuits window starts the mode (Marseille global, the Vieux-Port); the 3-2-1 holds the craft;
       then the craft is posed frame by frame (cine.puppet) along straight lines to each pick-up and drop at SPEED, at 1 unit over the
       zone's ground, and the mode's own physics step (arcTick) runs at 1/60 s, so the zone check, the clock and the bonuses are the game's;
       a crash (crashDrone) before the 4th pick-up; then on until the clock runs out (a whole run: 180 s plus the bonuses).
       Checked: the multiplier along the chain (×1, ×1.25, ×1.5, ×1.75, then ×1 after the crash), each delivery adding its bonus to the
       clock, the run ending at zero, the result card (score, deliveries, best chain, tips), the device's best, the board submission
       (POST /api/arcade answered 200, ranked 1st, on the drone board with the flight mode's badge), « Rejouer » (a fresh countdown at once,
       through the instant restart), « Accueil ».
     - the scooter: started from the engine (window.__tarpin.arcade.start('car')), driven at 3.2 units a second on the ground for three
       deliveries, then left standing until the clock runs out; its run goes to the scooter board (flight 'trott').
     - the cost: arcTick and arcFrame timed over a run (ms a call)."""
import asyncio, json, os, pathlib, secrets, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.async_api import async_playwright
from slot import take_slot

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = 'http://127.0.0.1:3199/'
OUT = pathlib.Path(os.environ.get('OUT', ROOT / '.test' / 'out')); OUT.mkdir(parents=True, exist_ok=True)
SPEED = float(os.environ.get('SPEED', '7'))

def start_server():
    tmp = tempfile.mkdtemp(prefix='tarpin-k90-')
    env = {**os.environ, 'NODE_ENV': 'production', 'PORT': '3199', 'HOST': '127.0.0.1', 'DB_PATH': tmp + '/t.sqlite', 'BACKUP_DIR': tmp + '/b',
           'ADMIN_TOKEN': secrets.token_hex(16), 'LEGACY_JSON': tmp + '/none.json'}
    p = subprocess.Popen(['node', '--disable-warning=ExperimentalWarning', 'server.ts'], cwd=ROOT, env=env)
    for _ in range(60):
        try:
            urllib.request.urlopen(BASE + 'api/health', timeout=1); return p, tmp
        except Exception: time.sleep(0.5)
    p.kill(); raise SystemExit('the server did not start')

CHECKS = []
def check(name, ok, extra=''):
    CHECKS.append((name, bool(ok)))
    print(('  ok  ' if ok else '  NOT OK  ') + name, extra if extra != '' else '')

# the drive: the craft posed along straight lines, arcTick stepped by hand (tick() returns at once under cine.puppet)
DRIVE = """async ([speed, ground, maxN, crashBefore, shots]) => {
  const G = window.__game, { arc, drone, cine, renderer, ARC_PLACES } = G, H = 1 / 60;
  const nextFrame = () => new Promise((res) => { const f0 = renderer.info.render.frame; const w = () => (renderer.info.render.frame > f0 ? res() : setTimeout(w, 4)); w(); });
  cine.puppet = true; drone.state = 'fly'; drone.landed = false; drone.grounded = !!ground;
  const log = { clock: [], mult: [], crash: null, tick: [0, 0], frame: [0, 0], snaps: [] };
  const T = () => { const t0 = performance.now(); G.arcTick(H); log.tick[0] += performance.now() - t0; log.tick[1]++; };
  const F = () => { const t0 = performance.now(); G.arcFrame(H); log.frame[0] += performance.now() - t0; log.frame[1]++; };
  let k = 0;
  while (arc.phase === 'cd') { T(); if (++k % 6 === 0) await nextFrame(); }
  log.after_cd = { phase: arc.phase, order: !!arc.order, t: arc.t };
  let crashed = false, steps = 0;
  while (!arc.over && arc.on) {
    const o = arc.order; if (!o) break;
    if (!crashed && crashBefore && arc.list.length === crashBefore - 1 && arc.phase === 'pick') {
      const before = arc.chain; G.crashDrone(); crashed = true;
      drone.state = 'fly'; drone.landed = false; drone.vel.set(0, 0, 0);
      log.crash = { chainBefore: before, chainAfter: arc.chain, crashes: arc.crashes };
      await nextFrame();
    }
    const phase = arc.phase, n = arc.list.length, p = ARC_PLACES[phase === 'drop' ? o.to : o.from];
    const zy = () => (arc.zy ?? p[4]) + (ground ? 0.15 : 1);
    const from = drone.pos.clone(), dx = p[2] - from.x, dz = p[3] - from.z, L = Math.hypot(dx, dz), legT = L / speed, m = Math.max(1, Math.ceil(legT / H));
    for (let i = 1; i <= m && arc.phase === phase && arc.list.length === n && !arc.over; i++) {
      const u = i / m; drone.pos.set(from.x + dx * u, from.y + (zy() - from.y) * Math.min(1, u * 3), from.z + dz * u); drone.vel.set(dx / legT, 0, dz / legT); drone.state = 'fly';
      const c0 = G.arcClock(); T(); steps++;
      if (arc.list.length > n) log.clock.push([+c0.toFixed(3), +G.arcClock().toFixed(3), arc.calc.legs[n][5]]);
      if (steps % 15 === 0) { F(); await nextFrame(); }
    }
    let hold = 0;
    while (arc.phase === phase && arc.list.length === n && !arc.over && hold < 600) {
      drone.pos.set(p[2], zy(), p[3]); drone.vel.set(0, 0, 0); const c0 = G.arcClock(); T(); hold++; steps++;
      if (arc.list.length > n) log.clock.push([+c0.toFixed(3), +G.arcClock().toFixed(3), arc.calc.legs[n][5]]);
    }
    if (hold >= 600) { log.stuck = { phase, n, p: p[0], zy: zy(), pos: drone.pos.toArray() }; break; }
    if (arc.list.length > n) log.mult.push(arc.calc.legs[n][3]);
    for (const s of shots) if (s[0] === arc.list.length && s[1] === arc.phase && !log.snaps.includes(s[2])) { log.snaps.push(s[2]); cine.puppet = false; return { pause: s[2], log }; }
    if (maxN && arc.list.length >= maxN) break;
  }
  // then stand still until the clock runs out
  while (!arc.over && arc.on) { T(); if (++steps % 60 === 0) { F(); await nextFrame(); } }
  cine.puppet = false;
  return { log, over: arc.over, list: arc.list.length, t: arc.t, calc: arc.calc && { score: arc.calc.score, best: arc.calc.best, tips: arc.calc.tips, bonus: arc.calc.bonus } };
}"""

async def drive(page, speed, ground, maxN, crashBefore, shots, tag):
    """the drive, paused at each still asked for ([deliveries done, phase, name])"""
    logs = {'clock': [], 'mult': [], 'crash': None, 'tick': [0, 0], 'frame': [0, 0]}
    done = []
    while True:
        r = await page.evaluate(DRIVE, [speed, ground, maxN, crashBefore if not logs['crash'] else 0, [s for s in shots if s[2] not in done]])
        L = r['log']
        logs['clock'] += L['clock']; logs['mult'] += L['mult']; logs['crash'] = logs['crash'] or L['crash']
        for k in ('tick', 'frame'): logs[k] = [logs[k][0] + L[k][0], logs[k][1] + L[k][1]]
        if L.get('stuck'): print('stuck:', L['stuck']); return r, logs
        if r.get('pause'):
            done.append(r['pause'])
            await page.wait_for_timeout(700)
            await page.screenshot(path=str(OUT / f'k90-{tag}-{r["pause"]}.jpg'), quality=85)
            continue
        return r, logs

async def run():
    gl = os.environ.get('GL', 'soft')
    args = ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl'] + (['--enable-gpu', '--use-angle=metal'] if gl == 'gpu' else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=args, headless=not os.environ.get('HEADED'))
        page = await (await b.new_context(viewport={'width': 1280, 'height': 720})).new_page()
        errs = []
        page.on('pageerror', lambda e: (errs.append(str(e)), print('[pageerror]', e)))
        posts = []
        page.on('response', lambda r: posts.append(r) if '/api/arcade' in r.url and r.request.method == 'POST' else None)
        await page.goto(BASE + 'play.html')
        await page.wait_for_function('window.__tarpin && window.__game && window.__tarpin.arcade', timeout=90000)
        await page.wait_for_timeout(2500)
        await page.evaluate("window.__tarpin.setPilotName('Livreur k90')")

        # --- the shell: the Circuits window shows the mode and its two boards
        btn = page.locator('button', has_text='Circuits').first
        try:
            await btn.click(timeout=8000); await page.wait_for_selector('#arcade-shell', timeout=8000)
            await page.wait_for_timeout(1200)
            await page.locator('#arcade-shell').scroll_into_view_if_needed()
            await page.screenshot(path=str(OUT / 'k90-shell-circuits.jpg'), quality=85)
            check('the Circuits window offers the arcade mode and its two boards', await page.locator('#arcade-shell [data-arc]').count() == 2)
            await page.click('#arcade-shell [data-arc="quad"]')
        except Exception as e:
            check('the Circuits window offers the arcade mode and its two boards', False, str(e)[:200])
            await page.evaluate("window.__tarpin.arcade.start('quad')")
        await page.wait_for_function("window.__game.arc.on && window.__game.game.state === 'play' && window.__game.arc.phase === 'cd'", timeout=300000)
        await page.wait_for_timeout(400)
        await page.screenshot(path=str(OUT / 'k90-drone-1-decompte.jpg'), quality=85)
        st = await page.evaluate("(() => { const G = window.__game; return { city: G.world.cityId, district: G.dist.list ? G.dist.list[G.dist.cur].id : null, craft: G.settings.craft, gates: G.world.gates.length, hud: !document.getElementById('arc-hud').hidden, cd: !document.getElementById('arc-cd').hidden }; })()")
        check('the run opens on Marseille global, the centre, with the drone, no gates, the HUD and the 3-2-1', st['city'] == 'global' and st['district'] == 'global' and st['craft'] == 'quad' and st['gates'] == 0 and st['hud'] and st['cd'], st)

        t0 = time.time()
        shots = [[1, 'pick', '2-commande'], [3, 'pick', '3-chaine'], [4, 'pick', '4-apres-crash']]
        r, L = await drive(page, SPEED, False, 0, 4, shots, 'drone')
        print('drone run:', {k: v for k, v in r.items() if k != 'log'}, 'in', round(time.time() - t0, 1), 's')
        print('multipliers:', L['mult'])
        print('crash:', L['crash'])
        print('clock jumps (before, after, bonus):', L['clock'][:6], '…')
        m = L['mult']
        check('the multiplier grows along the chain: ×1, ×1.25, ×1.5', m[:3] == [1, 1.25, 1.5], m[:5])
        check('a crash drops the chain: the 4th delivery pays ×1 again, then ×1.25', len(m) >= 5 and m[3] == 1 and m[4] == 1.25, m[:6])
        check('the crash is counted and the chain is lost on the spot', bool(L['crash']) and L['crash']['chainBefore'] == 3 and L['crash']['chainAfter'] == 0 and L['crash']['crashes'] == 1, L['crash'])
        jumps = L['clock']
        check('each delivery adds its bonus to the clock', len(jumps) == r['list'] and all(abs((a1 - a0) - (b - 1 / 60)) < 0.02 for a0, a1, b in jumps), [round(a1 - a0, 3) for a0, a1, _ in jumps][:8])
        check('the bonuses shrink along the run', len(jumps) >= 6 and jumps[-1][2] <= max(j[2] for j in jumps[:3]), [j[2] for j in jumps])
        check('the run ends when the clock is out (180 s plus the bonuses)', r['over'] and abs(r['t'] - (180 + r['calc']['bonus'])) < 0.05, {'t': r['t'], 'bonus': r['calc']['bonus']})
        check(f'a whole run at {SPEED} u/s: several deliveries, a best chain over the crash', r['list'] >= 8 and r['calc']['best'] >= 4, {'deliveries': r['list'], 'best': r['calc']['best'], 'score €': r['calc']['score'] / 100})
        await page.wait_for_selector('#arc-fin:not([hidden])', timeout=10000)
        await page.wait_for_function("window.__game.arc.sent && window.__game.arc.sent !== 'envoi'", timeout=20000)
        await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / 'k90-drone-5-resultat.jpg'), quality=85)
        card = await page.evaluate("({ k: document.getElementById('arc-fin-k').textContent, t: document.getElementById('arc-fin-t').textContent, d: document.getElementById('arc-fin-d').textContent, r: document.getElementById('arc-fin-r').textContent, s: document.getElementById('arc-fin-s').textContent, state: window.__game.game.state })")
        print('card:', card)
        eur = f"{r['calc']['score'] / 100:.2f}".replace('.', ',')
        check('the result card: score, deliveries, best chain, tips', card['state'] == 'finished' and eur in card['t'] and str(r['list']) in card['d'] and 'série' in card['d'].lower() and 'pourboire' in card['d'].lower(), card)
        best = await page.evaluate("window.__tarpin.arcade.best('quad')")
        check('the best score is kept on the device', bool(best) and best['s'] == r['calc']['score'] and best['n'] == r['list'], best)
        sent = await page.evaluate("window.__game.arc.sent")
        resp = posts[-1] if posts else None
        check('the run is sent to the server, taken and ranked 1st', bool(resp) and resp.status == 200 and sent['ok'] and sent['data']['status'] == 'ok' and sent['data']['rank'] == 1, sent if not sent.get('ok') else {k: sent['data'][k] for k in ('status', 'rank', 'score')})
        board = json.loads(await (await page.request.get(BASE + 'api/arcade?craft=drone')).text())
        print('drone board:', [(x['pilotName'], x['score'], x['deliveries'], x['bestChain'], x.get('flight')) for x in board['runs']])
        check('the drone board shows it, with the flight mode', len(board['runs']) == 1 and abs(board['runs'][0]['score'] - r['calc']['score'] / 100) < 1e-6 and board['runs'][0]['flight'] in ('assist', 'mouse', 'manual', 'acro'), board['runs'])

        # --- Rejouer: a fresh countdown at once
        tr = time.time()
        await page.click('#arc-fin-again')
        await page.wait_for_function("window.__game.arc.phase === 'cd' && window.__game.game.state === 'play' && document.getElementById('arc-fin').hidden", timeout=15000)
        again = await page.evaluate("({ n: window.__game.arc.list.length, t: window.__game.arc.t, clock: window.__game.arcClock() })")
        check('« Rejouer » starts a fresh run at once', again['n'] == 0 and again['t'] == 0 and abs(again['clock'] - 180) < 1e-6, {**again, 'ms': round((time.time() - tr) * 1000)})
        # --- Accueil (from a finished run): end the replayed run quickly, then the card's second button
        await page.evaluate("(() => { const G = window.__game; G.cine.puppet = true; while (G.arc.phase === 'cd') G.arcTick(1/60); while (!G.arc.over) G.arcTick(0.5); G.cine.puppet = false; })()")
        await page.wait_for_selector('#arc-fin:not([hidden])', timeout=10000)
        await page.click('#arc-fin-quit')
        await page.wait_for_function("!window.__game.arc.on && window.__game.game.state === 'menu'", timeout=15000)
        check('« Accueil » ends the mode and gives the home screen back', await page.evaluate("!document.body.classList.contains('arc-on') && document.getElementById('arc-hud').hidden"))
        n_after = len(posts)

        # --- the scooter
        ok = await page.evaluate("window.__tarpin.arcade.start('car')")
        await page.wait_for_function("window.__game.arc.on && window.__game.game.state === 'play' && window.__game.arc.phase === 'cd'", timeout=120000)
        check('the scooter run starts', ok and await page.evaluate("window.__game.settings.craft === 'car' && window.__game.arc.craft === 'car'"))
        r2, L2 = await drive(page, 3.2, True, 3, 0, [[1, 'drop', '2-livraison']], 'trott')
        print('scooter run:', {k: v for k, v in r2.items() if k != 'log'})
        check('three scooter deliveries, then the clock runs out', r2['over'] and r2['list'] == 3, r2['list'])
        await page.wait_for_function("window.__game.arc.sent && window.__game.arc.sent !== 'envoi'", timeout=20000)
        await page.wait_for_timeout(600)
        await page.screenshot(path=str(OUT / 'k90-trott-3-resultat.jpg'), quality=85)
        s2 = await page.evaluate("window.__game.arc.sent")
        check('the scooter run is taken on its own board', len(posts) > n_after and s2['ok'] and s2['data']['status'] == 'ok' and s2['data']['rank'] == 1, s2 if not s2.get('ok') else s2['data']['status'])
        bt = json.loads(await (await page.request.get(BASE + 'api/arcade?craft=trott')).text())
        bd = json.loads(await (await page.request.get(BASE + 'api/arcade?craft=drone')).text())
        check('scooter board: the run, flight « trott »; the drone board unchanged', len(bt['runs']) == 1 and bt['runs'][0]['flight'] == 'trott' and len(bd['runs']) == 1, [bt['runs'], len(bd['runs'])])
        await page.click('#arc-fin-quit')
        await page.wait_for_timeout(800)

        ms = lambda x: round(x[0] / max(1, x[1]), 4)
        print('cost: arcTick', ms(L['tick']), 'ms a call over', L['tick'][1], '; arcFrame', ms(L['frame']), 'ms a call over', L['frame'][1])
        off = await page.evaluate("(() => { const G = window.__game, t0 = performance.now(); for (let i = 0; i < 100000; i++) { G.arcTick(1/60); G.arcFrame(1/60); } return (performance.now() - t0) / 100000; })()")
        print('cost with the mode off: arcTick + arcFrame', round(off * 1000, 3), 'µs a frame')
        check('no page error', not errs, errs[:3])
        await b.close()

async def main():
    slot = take_slot()
    srv = start_server()
    try:
        await run()
    finally:
        srv[0].terminate(); srv[0].wait(10); shutil.rmtree(srv[1], ignore_errors=True)
    bad = [n for n, ok in CHECKS if not ok]
    print('K90', 'OK' if not bad else 'NOT OK: ' + ', '.join(bad))
    sys.exit(0 if not bad else 1)

asyncio.run(main())
