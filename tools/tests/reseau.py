# Network trace of the React page (dist/): what is asked for, and how many times.
#   tools/tests/prepare.sh dist; ROOT=$PWD/dist GL=gpu .venv/bin/python tools/tests/run.py tools/tests/reseau.py
# Checks: tarpin-engine.css is asked for once, with the build's ?v=; tarpin-engine.js once, with the same ?v=; no address is asked
# for twice (a modulepreload whose address differs from what the import map resolves would show as a second download of three.js);
# every modulepreload link of the page is a module the page really imports: the page is opened a second time with those links taken
# out of play.html (the state before they existed), and each link's address must be among the requests of that second trace (a link
# to a module the engine no longer imports is asked for once all the same, by the link itself: a wasted download the first trace
# alone cannot tell). The harness answers every request itself (no HTTP cache), so a second request for one address always shows.
# URL=... another page; WAIT=ms after the engine is up (default 4000).
import os, json, collections, re
seen = collections.Counter(); order = []
def on_req(r):
    if r.url.startswith('http://game.test/') and not r.url.startswith('http://game.test/api/'):
        seen[r.url] += 1; order.append(r.url)
page.on('request', on_req)
await page.goto(os.environ.get('URL', 'http://game.test/play.html?lieu=vieux-port'), wait_until='domcontentloaded', timeout=240000)
await page.wait_for_function("typeof window.__tarpin === 'object' && !!window.__tarpin", timeout=240000)
await page.wait_for_timeout(int(os.environ.get('WAIT', '4000')))
ver = json.load(open(os.path.join(os.environ['ROOT'], 'version.json')))['id']
def by(name): return {u: n for u, n in seen.items() if u.split('?')[0].endswith('/' + name)}
css, js = by('tarpin-engine.css'), by('tarpin-engine.js')
twice = {u: n for u, n in seen.items() if n > 1}
pre = await page.evaluate("[...document.querySelectorAll('link[rel=modulepreload]')].map((l) => l.href)")
repeated = [u for u in pre if seen[u] != 1]
# second trace, without the links: what the page asks for by its own imports
first = seen; seen = collections.Counter(); bare = seen
async def no_links(route):
    html = open(os.path.join(os.environ['ROOT'], 'play.html'), encoding='utf-8').read()
    html, n = re.subn(r'<link\b[^>]*\brel="modulepreload"[^>]*>\s*', '', html)
    print('LINKS REMOVED FOR THE SECOND TRACE', n)
    await route.fulfill(body=html, content_type='text/html')
await page.route(re.compile(r'^http://game\.test/play\.html'), no_links)
await page.goto('about:blank')
await page.goto(os.environ.get('URL', 'http://game.test/play.html?lieu=vieux-port'), wait_until='domcontentloaded', timeout=240000)
await page.wait_for_function("typeof window.__tarpin === 'object' && !!window.__tarpin", timeout=240000)
await page.wait_for_timeout(int(os.environ.get('WAIT', '4000')))
left = await page.evaluate("document.querySelectorAll('link[rel=modulepreload]').length")
seen = first
unused = [u for u in pre if not bare[u]]
missing = sorted(u for u in bare if (u.split('?')[0].endswith('.js') and ('/vendor/' in u or '/tarpin-engine.js' in u)) and u not in pre)
print('VERSION', ver)
print('CSS', css); print('JS', js)
print('THREE', {u: n for u, n in seen.items() if '/vendor/three/build/' in u})
print('MODULEPRELOAD', len(pre), 'asked for more or less than once:', repeated)
print('SECOND TRACE (no links):', sum(bare.values()), 'requests; links left in the page:', left)
print('PRELOADED BUT NEVER IMPORTED:', unused)
print('IMPORTED AT STARTUP BUT NOT PRELOADED (to read, not a failure):', [u.replace('http://game.test/', '') for u in missing])
print('TWICE', twice)
print('REQUESTS', sum(seen.values()), 'addresses', len(seen))
print('FIRST', [u.replace('http://game.test/', '') for u in order[:14]])
ok = (list(css.items()) == [('http://game.test/tarpin-engine.css?v=' + ver, 1)] and list(js.items()) == [('http://game.test/tarpin-engine.js?v=' + ver, 1)]
      and not twice and not repeated and not unused and len(pre) > 0 and left == 0)
print('RESEAU', 'PASS' if ok else 'FAIL')
