# Network trace of the React page (dist/): what is asked for, and how many times.
#   tools/tests/prepare.sh dist; ROOT=$PWD/dist GL=gpu .venv/bin/python tools/tests/run.py tools/tests/reseau.py
# Checks: tarpin-engine.css is asked for once, with the build's ?v=; tarpin-engine.js once, with the same ?v=; no address is asked
# for twice (a modulepreload whose address differs from what the import map resolves would show as a second download of three.js);
# the page's modulepreload links are all used by the engine. The harness answers every request itself (no HTTP cache), so a second
# request for one address always shows. URL=... another page; WAIT=ms after the engine is up (default 4000).
import os, json, collections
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
unused = [u for u in pre if seen[u] != 1]
print('VERSION', ver)
print('CSS', css); print('JS', js)
print('THREE', {u: n for u, n in seen.items() if '/vendor/three/build/' in u})
print('MODULEPRELOAD', len(pre), 'unused or repeated:', unused)
print('TWICE', twice)
print('REQUESTS', sum(seen.values()), 'addresses', len(seen))
print('FIRST', [u.replace('http://game.test/', '') for u in order[:14]])
ok = (list(css.items()) == [('http://game.test/tarpin-engine.css?v=' + ver, 1)] and list(js.items()) == [('http://game.test/tarpin-engine.js?v=' + ver, 1)]
      and not twice and not unused)
print('RESEAU', 'PASS' if ok else 'FAIL')
