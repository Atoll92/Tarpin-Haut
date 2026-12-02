# The split of 2 December 2026: the flight settings and the acro mode are free; the « Passe Pilote Pro » (`pro.on`, ?pro=1) holds the
# tools only (PRO_PASS in 38-pro.js): the 4K export of a replay, circuits of more than 12 gates, the library of circuits.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
probe = """(() => { const G = __game, h = (id) => document.getElementById(id).hidden; G.proOpen(); const page = !h('proset'), cards = document.querySelectorAll('#pro-body .pro-card').length; G.proClose(); G.setCraft('quad'); G.setMode('acro');
  return { pass: G.pro.on, tools: Object.fromEntries(Object.keys(G.PRO_PASS).map((k) => [k, G.proHas(k)])), settingsButton: !h('btn-pro'), settingsLabel: document.getElementById('btn-pro').textContent, settingsPageOpens: page, cards,
    acroButton: !h('mode-acro'), acroMode: G.settings.mode, export4kButton: !h('rp-4k'), circuitLibrary: !h('circ-lib') }; })()"""
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html'); await page.wait_for_timeout(2500)
print('no pass', await J(probe))
print('no pass, 4K export refused', await page.evaluate("__game.proExport().then((r) => r === null)"))
await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(2500)
print('with the pass', await J(probe))
await page.goto('http://game.test/index.html?pro=0'); await page.wait_for_timeout(2500)
print('pass taken back', await J("({ pass: __game.pro.on, kept: localStorage.getItem('drone-bureau-pro') })"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
