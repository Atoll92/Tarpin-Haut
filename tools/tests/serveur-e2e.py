"""The built game against a real scores server (server.ts), end to end, in a browser.
   1. npm run build, then start the server:  NODE_ENV=production PORT=3100 DB_PATH=/tmp/t.sqlite node server.ts
   2. .venv/bin/python tools/tests/serveur-e2e.py            (BASE=http://127.0.0.1:3100/ by default; OUT for the pictures)
   The page is the site as the server gives it (or, with BASE pointing at another origin, the GitHub Pages build made with VITE_API_BASE).
   What it does: the home screen asks the server (not the device) for the boards; a name and a quarter are synced with the device key;
   the Défi du jour (Corniche) is started for real and flown by hand through its 24 gates at 9 game units a second (the craft posed
   frame by frame, cine.puppet, so that the engine's own gate check, race clock and replay sample run); the result form is sent; the
   server's verdict is printed, then the boards. GL=gpu uses the machine's GPU, HEADED=1 shows the window."""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('BASE', 'http://127.0.0.1:3100/')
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

async def main():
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
        await page.wait_for_function("window.__game.world.cityId === 'global' && window.__game.world.gates.length === 24 && window.__game.game.state === 'play'", timeout=240000)
        await page.wait_for_timeout(1500)
        r = await page.evaluate(FLY, [SPEED])
        print('flight:', r)
        await page.wait_for_selector('input[placeholder="Ex: Minot_13"]', timeout=30000)
        await page.screenshot(path=str(OUT / 'serveur-2-arrivee.png'))
        await page.fill('input[placeholder="Ex: Minot_13"]', 'Testeur Serveur')
        async with page.expect_response(lambda x: '/api/daily/submit' in x.url) as resp:
            await page.click('form button[type="submit"]')
        res = await resp.value
        body = await res.json()
        print('submit:', res.status, {k: body.get(k) for k in ('status', 'score', 'isNewRecord', 'reasons', 'runId')})
        await page.wait_for_timeout(2000)
        await page.screenshot(path=str(OUT / 'serveur-3-resultat.png'))
        board = json.loads(await (await page.request.get(API + 'api/daily')).text())
        print('daily board:', [(x['pilotName'], x['score'], x.get('timeSec')) for x in board['leaderboard']], 'ghost frames:', len(board['ghost'] or []))
        quart = json.loads(await (await page.request.get(API + 'api/quartiers')).text())
        print('quarters:', [(q['id'], q['km'], q['pilots']) for q in quart['quartiers'][:3]])
        await b.close()
        ok = res.status == 200 and body.get('status') == 'ok'
        print('E2E', 'OK' if ok else 'NOT OK')
        sys.exit(0 if ok else 1)

asyncio.run(main())
