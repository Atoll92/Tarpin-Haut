import json
await page.goto('http://game.test/play.html')                 # the game; index.html is the landing page
# The React shell (dist/ after `npm run build`, with levels, vendor, data, landing linked into it), served as GitHub Pages would (no /api):
# the engine boots, the plane is gone, the Grand Tour starts by drone with two rivals, Marseille global comes in its four parts, a picture
# (shell-race.png), then each level of rival flies the whole tour with its base settings (expect 24 gates, no crash). About 8 minutes.
# Run: ROOT=/home/claude/tarpin-haut/dist python3 tools/tests/run.py tools/tests/k47.py
await page.wait_for_timeout(4000)
print('shell', await page.evaluate("JSON.stringify({ tarpin: !!window.__tarpin, keys: window.__tarpin ? Object.keys(window.__tarpin).slice(0, 30) : null, root: document.getElementById('root').children.length, craftBtns: [...document.querySelectorAll('#craft-quad,#craft-car,#craft-plane')].map((b) => b.id) })"))
txt = await page.evaluate("document.getElementById('root').innerText.slice(0, 600)")
print('root text', txt.replace('\n', ' | ')[:600])
await page.evaluate("window.__fetched = []; const f0 = window.fetch; window.fetch = (u, o) => { window.__fetched.push(String(u)); return f0(u, o); }")
await page.evaluate("window.__tarpin.startDefaultRace({ craft: 'quad', withRivals: 2, ambiance: 'doree', startNow: true })")
for n in range(80):
    await page.wait_for_timeout(3000)
    st = json.loads(await page.evaluate("JSON.stringify(window.__tarpin.getState())"))
    if st.get('city') and n > 3: break
print('state', json.dumps(st)[:500])
print('parts', await page.evaluate("JSON.stringify(window.__fetched.filter((u) => /city\\.pack/.test(u)))"))
await page.wait_for_timeout(8000)
await page.screenshot(path='shell-race.png')
print('ia grand tour', await page.evaluate("""JSON.stringify((() => { const G = window.__game, R = G.ia.route; const out = { n: R.n, total: +R.total.toFixed(0), laps: [] };
  for (const lv of ['facile', 'moyen', 'fort']) { const { b, limit } = G.iaLap(R, G.IA.DEF, G.IA.LVL[lv]); const ev = []; let c = 0; while (b.state !== 'done' && b.t < limit) { G.iaStep(b, R, G.STEP); if (b.crashes !== c && ev.length < 8) { ev.push([b.why, b.next, +b.t.toFixed(0)]); c = b.crashes; } } out.laps.push({ lv, done: b.state === 'done', t: +b.t.toFixed(1), gates: b.next, crashes: b.crashes, ev }); }
  return out; })())"""))
