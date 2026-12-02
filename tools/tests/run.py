import sys, asyncio, pathlib, mimetypes, json
from playwright.async_api import async_playwright
import os; ROOT = pathlib.Path(os.environ.get('ROOT', '/home/claude/drone'));      # ROOT=/path/to/dist to test the React shell LIBS = pathlib.Path('/home/claude/libs/node_modules')
async def handler(route):
    url = route.request.url
    if url.startswith('http://game.test/'):
        p = ROOT / (url.split('game.test/')[1].split('?')[0] or 'index.html')
        if not p.exists(): return await route.fulfill(status=404, body='')     # no server: /api/* answers 404, as on GitHub Pages
        return await route.fulfill(path=str(p), content_type=mimetypes.guess_type(str(p))[0] or 'text/html')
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
async def main(script):
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=(['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--unsafely-treat-insecure-origin-as-secure=http://game.test'] + os.environ.get('CHROME_ARGS', '').split()))      # CHROME_ARGS: more flags, e.g. --auto-accept-this-tab-capture for k48
        ctx = await b.new_context(viewport={'width':1280,'height':720})
        page = await ctx.new_page()
        logs = []
        page.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        page.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
        await page.route('**/*', handler)
        await page.goto('http://game.test/index.html')
        await page.wait_for_timeout(2500)
        ns = {'page': page, 'logs': logs, 'asyncio': asyncio}
        exec('async def _s(page, logs):\n' + '\n'.join('    ' + l for l in script.splitlines()), ns)
        await ns['_s'](page, logs)
        print('--- logs'); [print(l[:400]) for l in logs[:30]]
        await b.close()
asyncio.run(main(open(sys.argv[1]).read()))
