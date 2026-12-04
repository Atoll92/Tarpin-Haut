import sys, asyncio, pathlib, mimetypes, json, os
from playwright.async_api import async_playwright
from slot import take_slot
# Paths: everything is relative to the repository, so the tests run the same on a Mac and on Linux.
#   TARPIN_TEST  the test folder (default <repo>/.test, ignored by git; `tools/tests/prepare.sh` fills it)
#   ROOT         what is served as http://game.test/ (default $TARPIN_TEST/drone; ROOT=<repo>/dist to test the React shell)
#   OUT          where the scripts' pictures and files go (default $TARPIN_TEST/out); the scripts still say
#                /home/claude/test (the old sandbox): that text is replaced by OUT before a script runs
#   LIBS         node_modules that answer cdn.jsdelivr.net/npm/... (default <repo>/node_modules)
#   CHROME       unset: Playwright's own Chromium; `chrome`: the Google Chrome installed; or a path to a browser
#   GL           unset or `soft`: software renderer (SwiftShader, as the game's IS_SOFTWARE_GL guard expects);
#                `gpu`: the machine's own GPU (Metal on a Mac), faster and closer to what a player sees
#   HEADED=1     show the browser window
#   CHROME_ARGS  more flags, e.g. --auto-accept-this-tab-capture for k48
#   TARPIN_JOBS  how many runs at the same time on this machine (default 2, see slot.py); the others wait
REPO = pathlib.Path(__file__).resolve().parents[2]
TEST = pathlib.Path(os.environ.get('TARPIN_TEST', REPO / '.test'))
ROOT = pathlib.Path(os.environ.get('ROOT', TEST / 'drone'))
OUT = pathlib.Path(os.environ.get('OUT', TEST / 'out')); OUT.mkdir(parents=True, exist_ok=True)
LIBS = pathlib.Path(os.environ.get('LIBS', REPO / 'node_modules'))
async def handler(route):
    url = route.request.url
    if url.startswith('http://game.test/'):
        p = ROOT / (url.split('game.test/')[1].split('?')[0] or 'index.html')
        if not p.exists(): return await route.fulfill(status=404, body='')     # no server: /api/* answers 404, as on GitHub Pages
        ct = mimetypes.guess_type(str(p))[0] or ('text/html' if p.suffix in ('', '.htm') else 'application/octet-stream')      # a .pack served as text/html was decoded as text by the inspector the harness attaches: 180 ms a pack on the page's thread, never seen by a player
        return await route.fulfill(path=str(p), content_type=ct)
    if 'cdn.jsdelivr.net/npm/' in url:
        rest = url.split('/npm/')[1]
        if rest.startswith('@'):
            scope, name_ver, *tail = rest.split('/'); pkg = scope + '/' + name_ver.split('@')[0]
        else:
            name_ver, *tail = rest.split('/'); pkg = name_ver.split('@')[0]
        p = LIBS / pkg / '/'.join(tail)
        if p.exists(): return await route.fulfill(path=str(p), content_type='text/javascript')
        print('MISSING', url); return await route.abort()
    return await route.abort()
def launch_opts():
    gl = os.environ.get('GL', 'soft')
    args = ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl', '--unsafely-treat-insecure-origin-as-secure=http://game.test']
    if gl == 'gpu': args += ['--enable-gpu'] + (['--use-angle=metal'] if sys.platform == 'darwin' else [])
    else: args += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    o = {'args': args + os.environ.get('CHROME_ARGS', '').split(), 'headless': not os.environ.get('HEADED')}
    c = os.environ.get('CHROME')
    if c == 'chrome': o['channel'] = 'chrome'
    elif c: o['executable_path'] = c
    return o
async def main(script):
    if not (ROOT / 'index.html').exists() and not (ROOT / 'play.html').exists():
        sys.exit(f'nothing to serve in {ROOT}: run tools/tests/prepare.sh first')
    slot = take_slot()                 # held until the process ends
    async with async_playwright() as pw:
        b = await pw.chromium.launch(**launch_opts())
        ctx = await b.new_context(viewport={'width':1280,'height':720})
        page = await ctx.new_page()
        logs = []
        page.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
        await page.route('**/*', handler)
        await page.goto('http://game.test/index.html')
        await page.wait_for_timeout(2500)
        ns = {'page': page, 'logs': logs, 'asyncio': asyncio, 'OUT': str(OUT)}
        exec('async def _s(page, logs):\n' + '\n'.join('    ' + l for l in script.splitlines()), ns)
        await ns['_s'](page, logs)
        print('--- logs'); [print(l[:400]) for l in logs[:30]]
        await b.close()
asyncio.run(main(open(sys.argv[1]).read().replace('/home/claude/test', str(OUT))))
