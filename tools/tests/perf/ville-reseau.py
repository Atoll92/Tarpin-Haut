# Time to a playable city over a real HTTP/1.1 connection (no http2: six connections a host, as on the game's server), with the
# transports' files (trams, lamps, buses, boats, islands: transPrefetch, 27-tram.js) asked for at different moments.
#   python tools/tests/perf/ville-reseau.py <folder with index.html made by ville.sh>      (run with the venv's python)
#   MBIT=16 the link's rate, shared by all connections (default 16)   LAT=50 ms before each answer (default 50)   RUNS=2
#   MODES="none start pack"  none: no prefetch; start: at the start of loadCityData; pack: where the code calls it
# It serves the folder itself (keep-alive, .json gzipped as nginx does), opens ?lieu=vieux-port in a new browser each time (empty cache)
# and prints, from the navigation: when the pack's last part had come, when the loading screen went, when the last prefetched file came.
import asyncio, gzip, http.server, json, os, pathlib, socketserver, sys, threading, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from slot import take_slot
from playwright.async_api import async_playwright
ROOT = pathlib.Path(sys.argv[1]).resolve(); RATE = float(os.environ.get('MBIT', 16)) * 125000; LAT = float(os.environ.get('LAT', 50)) / 1000
lock = threading.Lock(); bucket = {'t': time.monotonic(), 'n': 0.0}; gz = {}
def take(n):                                                                  # one rate for all connections together
    while True:
        with lock:
            now = time.monotonic(); bucket['n'] = min(RATE * 0.05, bucket['n'] + (now - bucket['t']) * RATE); bucket['t'] = now
            if bucket['n'] >= n: bucket['n'] -= n; return
        time.sleep(0.004)
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_GET(self):
        p = ROOT / self.path.split('?')[0].lstrip('/'); time.sleep(LAT)
        if not p.is_file(): self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        b = None; enc = None
        if p.suffix == '.json':
            if p not in gz: gz[p] = gzip.compress(p.read_bytes(), 6)
            b = gz[p]; enc = 'gzip'
        else: b = p.read_bytes()
        self.send_response(200); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg'}.get(p.suffix, 'application/octet-stream'))
        if enc: self.send_header('Content-Encoding', enc)
        self.end_headers()
        try:
            for i in range(0, len(b), 8192): take(min(8192, len(b) - i)); self.wfile.write(b[i:i + 8192])
        except (BrokenPipeError, ConnectionResetError): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; request_queue_size = 64
srv = S(('127.0.0.1', 0), H); port = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
async def one(pw, mode):
    b = await pw.chromium.launch(args=['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu'] + (['--use-angle=metal'] if sys.platform == 'darwin' else []), headless=True)
    page = await (await b.new_context(viewport={'width': 1280, 'height': 720})).new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    await page.goto(f'http://127.0.0.1:{port}/index.html?lieu=vieux-port&prefetch={mode}', wait_until='domcontentloaded')
    for n in range(2400):
        await page.wait_for_timeout(250)
        if await page.evaluate("!!(window.__ev && __ev('world.city && city.col && city.data && !city.building && !levelBusy')) && document.getElementById('loading').hidden !== false"): break
    await page.wait_for_timeout(6000)
    r = json.loads(await page.evaluate("""JSON.stringify((() => { const E = performance.getEntriesByType('resource'), end = (re) => Math.max(0, ...E.filter((e) => re.test(e.name)).map((e) => e.responseEnd)), st = (re) => Math.min(...E.filter((e) => re.test(e.name)).map((e) => e.startTime));
      const h = (__pv.ev.filter((e) => e[0] === 'loading.hidden=true').pop() || [0, 0])[1], T = /levels\\/global\\/(tram|bus|lampes|bateaux|iles)/;
      return { packAsked: Math.round(st(/global\\/city\\.pack\\.\\d/)), pack: Math.round(end(/global\\/city\\.pack\\.\\d/)), menu: h, transAsked: Math.round(st(T)), trans: Math.round(end(T)), n: E.filter((e) => T.test(e.name)).length,
        built: __ev('({ tram: !!tram.root, bus: !!bus.root, boats: !!boats.root, lamps: !!(lampes.root || lampes.g || lampes.key) })'), lt: __pv.lt.filter((l) => l[0] + l[1] > h && l[0] < h + 6000).reduce((s, l) => s + l[1], 0) }; })())"""))
    await b.close(); r['errors'] = errs[:3]; return r
async def main():
    slot = take_slot()
    async with async_playwright() as pw:
        res = {}
        for k in range(int(os.environ.get('RUNS', 2))):
            for mode in os.environ.get('MODES', 'none start pack').split():
                r = await one(pw, mode); res.setdefault(mode, []).append(r)
                print(f"run {k + 1} {mode:5s}: pack asked {r['packAsked']} ms, pack here {r['pack']} ms, menu {r['menu']} ms; transports ({r['n']} files) asked {r['transAsked']} ms, here {r['trans']} ms; built at menu + 6 s {r['built']}; long tasks in the 6 s after the menu {r['lt']} ms {r['errors'] or ''}", flush=True)
        print('MEDIANS (ms)', {m: {k: sorted(x[k] for x in v)[len(v) // 2] for k in ('packAsked', 'pack', 'menu', 'trans', 'lt')} for m, v in res.items()}, 'rate', RATE / 125000, 'Mbit/s, latency', LAT * 1000, 'ms')
asyncio.run(main())
