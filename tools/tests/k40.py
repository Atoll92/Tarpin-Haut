# The replay written to a film (Pilote Pro, proExport in src/38-pro.js), in the office: a short flight is recorded, its replay exported
# at a small size (the software renderer could not draw 4K frames in reasonable time), and the file checked: an MP4 with the frames asked for.
import json
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?pro=1'); await page.wait_for_timeout(3000)
print('encoder', await J("({ VideoEncoder: !!window.VideoEncoder, button: !!document.getElementById('rp-4k') })"))
await page.evaluate("""(() => { const G = __game, d = G.drone; G.setCraft('quad'); G.setMode('assist'); G.startGame(); d.state = 'fly'; d.landed = false; for (let i = 0; i < 360; i++) { d.pos.x += 0.004; d.pos.y = 1.2 + 0.2 * Math.sin(i / 40); G.recTick(1 / 120); } G.openMenu('pause'); G.startReplay(); })()""")
print('replay', await J("({ state: __game.game.state, dur: +__game.rp.dur.toFixed(2), button: !document.getElementById('rp-4k').hidden, canvas: [__game.canvas.width, __game.canvas.height] })"))
r = json.loads(await page.evaluate("__game.proExport({ w: 320, h: 180, fps: 30, sec: 1.5, memory: true, keep: true }).then(async (x) => { if (!x) return 'null'; const b = new Uint8Array(await x.blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); x.b64 = btoa(s); delete x.blob; return JSON.stringify(x); })"))
if r:
    import base64; open('/home/claude/test/k40.mp4', 'wb').write(base64.b64decode(r.pop('b64')))
print('film', r)
print('after', await J("({ state: __game.game.state, exporting: !!__game.pro.exp, canvas: [__game.canvas.width, __game.canvas.height], label: document.getElementById('rp-4k').textContent })"))
await page.wait_for_timeout(1500)
print('the game goes on', await J("(() => { const t = __game.rp.t; return { rpT: +t.toFixed(2) }; })()"))
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
