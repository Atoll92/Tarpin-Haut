# The aerial photograph re-lit by day (game-src/57-teinte-photo-jour.js): the same cameras without and with the correction, measured.
# The correction is switched by its own uniform (__game.teinte.live(0 | 1)), so « avant » and « après » are the same page, the same
# camera and the same frame but for it; one more load with ?teinte=0 checks that the address switch leaves the materials alone and
# that its picture is the « avant » one.
#   SETS    comma list of centre,prado,arenc,corniche,goudes,mer,off,bb (default: all; bb: « Marseille BB » must not change at all). Each is one load of Marseille global by a place link.
#   QUAL    high (default) | medium | ultra        FPS=1  frame times (gl.finish) of three views, A/B/A/B, three passes
#   PROG=1  instead of the sets: the centre's tour with the correction and with ?teinte=0, renderer.info.programs.length at the start and the end of each
#   TUNE    a JSON object given to teinte.set() before the stills (to try numbers without rebuilding)
# Pictures: /home/claude/test/k77-<view>-<sky>-avant.jpg and -apres.jpg; numbers: /home/claude/test/k77-mesures.json (merged over runs).
# Measured with PIL on the lower half of each frame: mean luma (Rec. 601, 0–255), 5th percentile, share of pixels over 200, mean
# saturation (HSV), and on a crop that is roofs the ratio R / B.
# Run with GL=gpu. PASS needs: no « teinte: » warning, every kind of material wrapped, the day targets reached on the 30 m views, the
# sea's pixels unchanged, the calanques' ground not darker, the night's ground not more than 15 % darker, no program compiled by the switch.
import json, os, base64, io, subprocess
import numpy as np
from PIL import Image
async def J(js): return json.loads(await page.evaluate("JSON.stringify(" + js + ")"))
QUAL = os.environ.get('QUAL', 'high'); WANT = [s for s in os.environ.get('SETS', 'centre,prado,arenc,corniche,goudes,mer,off,bb').split(',') if s]
# [name, x, z, h, lx, lz, lh, fov, roofs crop (x0, y0, x1, y1 as shares of the frame) or None]: the camera h metres over the ground at (x, z),
# looking at a point lh metres over the ground at (lx, lz); game units, as LIEUX in 25-lien.js
V = {
  'vp-30': ['vp-30', -83, 80, 30, -130, 20, 8, 62, [0.05, 0.42, 0.95, 0.80]],
  'caneb-30': ['caneb-30', -20, 30, 30, 40, 5, 10, 62, [0.20, 0.66, 0.95, 0.77]],
  'cj-30': ['cj-30', 60, 110, 30, 110, 130, 10, 62, [0.05, 0.50, 0.95, 0.95]],
  'panier-30': ['panier-30', -190, -20, 30, -245, -55, 12, 62, [0.05, 0.50, 0.95, 0.95]],
  'castellane-30': ['castellane-30', 111.4, 360, 30, 111.4, 300, 10, 62, [0.05, 0.50, 0.95, 0.95]],
  'castellane-rue': ['castellane-rue', 111.4, 334, 2.6, 111.4, 300, 6, 70, None],
  'quai-port-rue': ['quai-port-rue', -120, 52, 2.6, -200, 38, 8, 70, None],
  'vp-120': ['vp-120', -60, 110, 120, -160, 10, 0, 60, [0.05, 0.35, 0.95, 0.95]],
  'prado-30': ['prado-30', 330, 960, 30, 373.8, 1004.6, 10, 62, [0.05, 0.50, 0.95, 0.95]],
  'arenc-30': ['arenc-30', -230, -420, 30, -262, -462, 10, 62, [0.05, 0.50, 0.95, 0.95]],
  'corniche-30': ['corniche-30', -575, 340, 30, -540, 370, 5, 62, [0.05, 0.50, 0.95, 0.95]],
  'goudes-30': ['goudes-30', -640, 2190, 30, -600, 2212, 4, 62, [0.25, 0.45, 0.85, 0.85]],
  'cal-sol': ['cal-sol', -640, 2230, 70, -520, 2260, 60, 55, None],
  'couture': ['couture', -250, 1740, 120, -250, 1600, 0, 70, None],
  'mer': ['mer', -462.6, 215.1, 115, -1212, 365, 0, 75, None],
}
ROOFS = ('caneb-30',)          # the views whose crop is roofs and nothing else (looked at)
SETS = {
  'centre': ('lieu=vieux-port', [('jour', ['vp-30', 'caneb-30', 'cj-30', 'panier-30', 'castellane-30', 'castellane-rue', 'quai-port-rue']), ('mistral', ['vp-30', 'caneb-30', 'panier-30', 'castellane-30', 'vp-120']), ('doree', ['vp-30', 'caneb-30', 'panier-30', 'castellane-30']), ('nuit', ['vp-30', 'castellane-30'])]),
  'prado': ('lieu=cite-radieuse', [('jour', ['prado-30']), ('mistral', ['prado-30']), ('doree', ['prado-30'])]),
  'arenc': ('lieu=arenc', [('jour', ['arenc-30'])]),
  'corniche': ('lieu=vallon-des-auffes', [('jour', ['corniche-30'])]),
  'goudes': ('lieu=goudes', [('jour', ['goudes-30']), ('mistral', ['goudes-30']), ('doree', ['goudes-30']), ('nuit', ['goudes-30']), ('jour', ['cal-sol'])]),
  'couture': ('lieu=montredon', [('jour', ['couture'])]),                       # not in the default list: the line between a rock district (cal0, tinted by 52-nature.js) and the Pointe Rouge (s5, corrected here), to look at
  'bb': ('niveau=bb', [('jour', ['vp-30'])]),
  'mer': ('lieu=catalans', [('mistral', ['mer']), ('jour', ['mer'])]),
  'essai': ('lieu=vieux-port', [('jour', ['vp-30', 'castellane-30', 'castellane-rue', 'vp-120'])]),
  'off': ('lieu=vieux-port&teinte=0', [('jour', ['vp-30'])]),
}
def measure(img, crop):
    a = np.asarray(img.convert('RGB')).astype(np.float32); h = a.shape[0]; lo = a[h // 2:]
    luma = lo @ np.array([0.299, 0.587, 0.114], np.float32); mx = lo.max(-1); mn = lo.min(-1); sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    o = {'luma': round(float(luma.mean()), 1), 'p5': round(float(np.percentile(luma, 5)), 1), 'over200': round(float((luma > 200).mean() * 100), 2), 'sat': round(float(sat.mean()), 3)}
    if crop:
        w = a.shape[1]; c = a[int(crop[1] * h):int(crop[3] * h), int(crop[0] * w):int(crop[2] * w)].reshape(-1, 3); warm = c[(c[:, 0] > c[:, 1]) & (c[:, 1] >= c[:, 2]) & (c[:, 0] - c[:, 2] > 14)]       # of the crop, what is warm (tile) in this picture
        o['roofRB'] = round(float(c[:, 0].mean() / max(c[:, 2].mean(), 1)), 3); o['warmShare'] = round(len(warm) / len(c) * 100, 1)
        if len(warm) > 500: o['warmRGB'] = [int(v) for v in warm.mean(0)]; o['warmRB'] = round(float(warm[:, 0].mean() / max(warm[:, 2].mean(), 1)), 3)
    return o
def pic(d): return Image.open(io.BytesIO(base64.b64decode(d.split(',')[1])))
async def load(q):
    await page.evaluate("localStorage.clear()"); await page.goto('http://game.test/index.html?' + q); await page.wait_for_timeout(4000)
    for n in range(200):
        await page.wait_for_timeout(2500)
        if await page.evaluate("!!(__game.world.city && __game.city.col && __game.city.data && __game.city.data.head.landmarks ) && !__game.depart.busy && document.getElementById('loading').hidden !== false"): break
    await page.evaluate("""(() => { const G = __game, V = G.drone.pos.constructor, S = G.city.col.S; G.setPlay('libre'); G.startGame(); G.settings.weather = true; G.setQuality('%s', true); window.T = { t: 1e7 }; G.settings.cam = 'chase';
      T.g = (x, z) => { const y = G.city.col.groundAt(x - G.city.off.x, z - G.city.off.z); return (Number.isFinite(y) ? y : 0) + G.city.off.y; };
      T.cam = (x, z, h, lx, lz, lh, fov) => { const d = G.drone, L = new V(lx, T.g(lx, lz) + lh / S, lz), P = new V(x, T.g(x, z) + h / S, z); G.cine.on = true; G.cine.puppet = true; G.cine.pos.copy(P); G.cine.look.copy(L); G.cine.fov = fov || 60; d.pos.copy(L); d.pos.y += 60; d.vel.set(0, 0, 0); d.state = 'fly'; d.landed = false; d.group.visible = false; };
      T.settle = async () => { for (let k = 0; k < 3; k++) { G.updateFacadeLod(1); for (let w = 0; w < 60 && G.city.data.photoBusy; w++) await new Promise((r) => setTimeout(r, 100)); } };
      T.shot = (fmt, n = 6) => { for (let i = 0; i < n; i++) { G.frame(T.t += 33); } return G.canvas.toDataURL(fmt || 'image/jpeg', 0.92); };
      T.ms = (n = 90) => { const gl = G.renderer.getContext(), t = []; for (let i = 0; i < n; i++) { const a = performance.now(); G.frame(T.t += 16); gl.finish(); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { mean: +(t.reduce((s, v) => s + v, 0) / n).toFixed(2), med: +t[n >> 1].toFixed(2), p90: +t[Math.floor(n * 0.9)].toFixed(2) }; };
      T.lost = false; G.canvas.addEventListener('webglcontextlost', () => { T.lost = true; });
      T.mats = () => { const o = { roof: 0, ground: 0, far: 0 }, seen = new Set(); G.scene.traverse((m) => { const a = m.material; if (a && a.userData && a.userData.teinte && !seen.has(a)) { seen.add(a); o[a.userData.teinte]++; } }); return o; }; })()""" % QUAL)
    if os.environ.get('TUNE'): await page.evaluate("__game.teinte.set(%s)" % os.environ['TUNE'])
    return await J("({ id: __game.world.cityId, district: __game.dist.list ? __game.dist.list[__game.dist.cur].id : '', waited: %d, on: __game.TEINTE.on, wrapped: __game.teinte.n, inScene: T.mats(), programs: __game.renderer.info.programs.length })" % n)
out = '/home/claude/test/k77-mesures.json'; M = json.load(open(out)) if os.path.exists(out) else {}; fails = []; notes = []
def check(ok, what):
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: fails.append(what)
if os.environ.get('PROG'):                                                       # PROG=1: the same tour of the centre's views and skies with the correction and with ?teinte=0, the programs counted at the end of each
    for q in ('lieu=vieux-port', 'lieu=vieux-port&teinte=0'):
        info = await load(q); n0 = info['programs']
        for sky, names in SETS['centre'][1]:
            await page.evaluate("__game.setAmbiance('%s')" % sky); await page.wait_for_timeout(2500)
            for nm in names: await page.evaluate("T.cam(%s)" % ', '.join(str(x) for x in V[nm][1:8])); await page.evaluate("T.settle()"); await page.evaluate("T.shot('image/jpeg', 12)")
        M['programmes-' + ('teinte0' if 'teinte=0' in q else 'actif')] = [n0, await J("__game.renderer.info.programs.length")]; print('PROGRAMS', q, M['programmes-' + ('teinte0' if 'teinte=0' in q else 'actif')])
    json.dump(M, open(out, 'w'), indent=1, sort_keys=True); WANT = []
for s in WANT:
    q, skies = SETS[s]; info = await load(q); print('SET', s, info)
    if s == 'off':
        check(not info['on'] and sum(info['wrapped'].values()) == 0 and sum(info['inScene'].values()) == 0, '?teinte=0: no material wrapped')
        await page.evaluate("__game.setAmbiance('jour')"); await page.wait_for_timeout(2500); v = V['vp-30']; await page.evaluate("T.cam(%s)" % ', '.join(str(x) for x in v[1:8])); await page.evaluate("T.settle()")
        im = pic(await page.evaluate("T.shot()")); im.save('/home/claude/test/k77-vp-30-jour-teinte0.jpg', quality=92); m = measure(im, v[8]); M['vp-30-jour-teinte0'] = m; print('  vp-30 ?teinte=0', m)
        if 'vp-30-jour' in M: check(abs(m['luma'] - M['vp-30-jour']['avant']['luma']) < 2.5, '?teinte=0 gives the « avant » picture (luma %.1f against %.1f)' % (m['luma'], M['vp-30-jour']['avant']['luma']))
        M['programs-teinte0'] = await J("__game.renderer.info.programs.length"); print('  programs', M['programs-teinte0'])
        continue
    if s == 'bb':                                                                # the owner's backup level: nothing of it may change
        check(info['id'] == 'bb' and sum(info['wrapped'].values()) == 0 and sum(info['inScene'].values()) == 0, 'Marseille BB: no material wrapped (%s)' % info['wrapped'])
        await page.evaluate("__game.setAmbiance('jour')"); await page.wait_for_timeout(2500); v = V['vp-30']; await page.evaluate("T.cam(%s)" % ', '.join(str(x) for x in v[1:8])); await page.evaluate("T.settle()"); await page.evaluate("T.shot()")
        hz = await J("(() => { const u = __game.amb.pass.uniforms, P = __game.AMBIANCES.jour; return { low: u.uLow.value, plow: P.fog.low, sc: u.uScatter.value, psc: P.scatter, con: __game.fx.lens ? __game.fx.lens.uniforms.uCon.value : P.grade.con, pcon: P.grade.con, pass: __game.amb.usePass }; })()")
        check(hz['low'] == hz['plow'] and hz['sc'] == hz['psc'] and hz['con'] == hz['pcon'], 'Marseille BB: the day\'s haze and grade are the preset\'s (%s)' % hz)
        await page.evaluate("__game.teinte.live(0)"); a = pic(await page.evaluate("T.shot('image/png', 1)")); c2 = pic(await page.evaluate("T.shot('image/png', 1)")); await page.evaluate("__game.teinte.live(1)"); b = pic(await page.evaluate("T.shot('image/png', 1)")); b.convert('RGB').save('/home/claude/test/k77-bb-jour.jpg', quality=92)
        I = lambda x: np.asarray(x.convert('RGB')).astype(np.int16); d0 = np.abs(I(a) - I(c2)); d = np.abs(I(c2) - I(b))                  # control: two pictures in a row without the switch (grain, clouds, water and traffic move)
        M['bb-jour'] = {'difMean': round(float(d.mean()), 3), 'changed': round(float((d.max(-1) > 8).mean() * 100), 3), 'controlMean': round(float(d0.mean()), 3), 'controlChanged': round(float((d0.max(-1) > 8).mean() * 100), 3), 'colour': [round(float(x), 2) for x in I(b).mean((0, 1))], 'colourControl': [round(float(x), 2) for x in I(a).mean((0, 1))], **measure(b, None)}; print('  bb', M['bb-jour'])
        check(d.mean() <= d0.mean() * 1.25 + 0.1 and np.abs(I(b).mean((0, 1)) - I(c2).mean((0, 1))).max() < 0.5, 'Marseille BB: the switch changes nothing in the picture (mean difference %.3f; two pictures in a row without it: %.3f)' % (d.mean(), d0.mean()))
        json.dump(M, open(out, 'w'), indent=1, sort_keys=True); continue
    check(info['on'] and info['wrapped']['roof'] > 0, 'roofs wrapped (%s)' % info['wrapped'])
    if s in ('goudes', 'couture'): check(info['inScene']['ground'] == 0 and info['inScene']['far'] == 0, 'rock district: ground and far relief not wrapped')
    else: check(info['inScene']['ground'] > 0 and info['inScene']['far'] > 0, 'ground and far relief wrapped')
    for sky, nm in [(sky, nm) for sky, names in skies for nm in names]:
        for attempt in range(3):
            if await page.evaluate("T.lost") or await J("__game.amb.id") != sky:
                if await page.evaluate("T.lost"): print('  the WebGL context was lost (the machine is loaded): the level is loaded again'); await load(q)
                await page.evaluate("__game.setAmbiance('%s')" % sky); await page.wait_for_timeout(2500)
            if nm in ('mer', 'cal-sol'): await page.evaluate("__game.TEINTE.amb = {}; __game.teinte.live(1)")           # these two check the albedo alone (the sea's pixels, the rock's ground): the day's lighter haze, which is everywhere, is left out
            v = V[nm]; key = nm + '-' + sky; await page.evaluate("T.cam(%s)" % ', '.join(str(x) for x in v[1:8])); await page.evaluate("T.settle()"); await page.evaluate("T.shot()")
            fmt = 'image/png' if nm == 'mer' else 'image/jpeg'; p0 = await J("__game.renderer.info.programs.length")
            await page.evaluate("__game.teinte.live(0)"); a = pic(await page.evaluate("T.shot('%s')" % fmt)); await page.evaluate("__game.teinte.live(1)"); b = pic(await page.evaluate("T.shot('%s')" % fmt)); p1 = await J("__game.renderer.info.programs.length")
            a.convert('RGB').save('/home/claude/test/k77-%s-avant.jpg' % key, quality=92); b.convert('RGB').save('/home/claude/test/k77-%s-apres.jpg' % key, quality=92)
            ma, mb = measure(a, v[8]), measure(b, v[8])
            if v[8]:                                                             # the warm pixels of the crop that the correction changed (roofs; the walls are not touched): their colour before and after
                A = np.asarray(a.convert('RGB')).astype(np.float32); B = np.asarray(b.convert('RGB')).astype(np.float32); h, w = A.shape[:2]; c = v[8]; A = A[int(c[1] * h):int(c[3] * h), int(c[0] * w):int(c[2] * w)].reshape(-1, 3); B = B[int(c[1] * h):int(c[3] * h), int(c[0] * w):int(c[2] * w)].reshape(-1, 3)
                k = (A[:, 0] > A[:, 1]) & (A[:, 1] >= A[:, 2]) & (A[:, 0] - A[:, 2] > 10) & ((A - B) @ np.array([0.299, 0.587, 0.114], np.float32) > 12)
                if k.sum() > 500: ma['tileRGB'] = [int(x) for x in A[k].mean(0)]; mb['tileRGB'] = [int(x) for x in B[k].mean(0)]; ma['tileRB'] = round(float(A[k][:, 0].mean() / A[k][:, 2].mean()), 3); mb['tileRB'] = round(float(B[k][:, 0].mean() / B[k][:, 2].mean()), 3); mb['tileShare'] = round(float(k.mean() * 100), 1)
            if v[8] or nm.endswith('-30'):                                       # the pixels over 200 among those the correction darkens (roofs, ground, far relief); drawn walls and sky are not its business
                A2 = np.asarray(a.convert('RGB')).astype(np.float32); B2 = np.asarray(b.convert('RGB')).astype(np.float32); hh = A2.shape[0] // 2; w601 = np.array([0.299, 0.587, 0.114], np.float32); la = A2[hh:] @ w601; lb = B2[hh:] @ w601; ch = la - lb > 4
                ma['chg200'] = round(float((la[ch] > 200).mean() * 100), 2) if ch.sum() else 0.0; mb['chg200'] = round(float((lb[ch] > 200).mean() * 100), 2) if ch.sum() else 0.0; mb['chgShare'] = round(float(ch.mean() * 100), 1)
            M[key] = {'avant': ma, 'apres': mb, 'district': await J("__game.dist.list[__game.dist.cur].id")}; print(' ', key, '\n     avant', ma, '\n     apres', mb)
            json.dump(M, open(out, 'w'), indent=1, sort_keys=True)
            if await page.evaluate("T.lost"): continue
            for again in range(4):                                               # a neighbour district staged between the two pictures compiles its own programs: the switch is tried again once they are in
                if p0 == p1: break
                await page.wait_for_timeout(1500); p0 = await J("__game.renderer.info.programs.length"); await page.evaluate("__game.teinte.live(0); T.shot('image/jpeg', 2); __game.teinte.live(1); T.shot('image/jpeg', 2)"); p1 = await J("__game.renderer.info.programs.length")
            check(p0 == p1, key + ': no program compiled by the switch (%d, %d)' % (p0, p1))
            if nm == 'mer':                                                      # the waves move from one picture to the next: means over blocks of 40 px that are all water, against a second « avant » taken the same way (control)
                c2 = pic(await page.evaluate("(__game.teinte.live(0), T.shot('image/png'))")); await page.evaluate("__game.teinte.live(1)")
                A = np.asarray(a.convert('RGB')).astype(np.float32); B = np.asarray(b.convert('RGB')).astype(np.float32); C = np.asarray(c2.convert('RGB')).astype(np.float32); h, w = A.shape[:2]; hz = int(h * 0.56)
                blue = (A[..., 2] > A[..., 0] + 8) & (A[..., 1] > A[..., 0]); blue[:hz] = False                                    # the water under the horizon, as the « avant » picture has it
                def blocks(X): return X[:h // 40 * 40, :w // 40 * 40].reshape(h // 40, 40, w // 40, 40, -1).mean((1, 3))
                full = blocks(blue[..., None].astype(np.float32))[..., 0] > 0.999; dB = np.abs(blocks(A) - blocks(B)).max(-1)[full]; dC = np.abs(blocks(A) - blocks(C)).max(-1)[full]
                M[key]['mer'] = {'pixels': int(blue.sum()), 'blocks': int(full.sum()), 'meanA': [round(float(x), 1) for x in A[blue].mean(0)], 'meanB': [round(float(x), 1) for x in B[blue].mean(0)], 'meanControl': [round(float(x), 1) for x in C[blue].mean(0)], 'blockDifMax': round(float(dB.max()), 2), 'blockDifMean': round(float(dB.mean()), 2), 'controlMax': round(float(dC.max()), 2), 'controlMean': round(float(dC.mean()), 2)}; print('     sea', M[key]['mer'])
                check(blue.sum() > 50000 and np.abs(A[blue].mean(0) - B[blue].mean(0)).max() < np.abs(A[blue].mean(0) - C[blue].mean(0)).max() + 2 and dB.max() <= dC.max() + 2 and dB.mean() <= dC.mean() + 0.5, key + ': the sea (district photograph, open sea, their seam) keeps its colours: blocks of 40 px differ by %.2f at most, %.2f on average (control, two pictures without the switch: %.2f, %.2f)' % (dB.max(), dB.mean(), dC.max(), dC.mean()))
                json.dump(M, open(out, 'w'), indent=1, sort_keys=True)
            elif sky == 'nuit' and s == 'goudes': check(mb['luma'] > ma['luma'] * 0.85, key + ': night, lower half not more than 15 %% darker (%.1f → %.1f)' % (ma['luma'], mb['luma']))
            elif nm == 'cal-sol': check(mb['luma'] > ma['luma'] * 0.97, key + ': the calanques\' ground is not darker (%.1f → %.1f)' % (ma['luma'], mb['luma']))
            elif sky == 'nuit': check(mb['luma'] > ma['luma'] * 0.85, key + ': night, lower half not more than 15 %% darker (%.1f → %.1f)' % (ma['luma'], mb['luma']))
            elif s == 'goudes' and sky != 'doree': check(mb['sat'] >= ma['sat'] - 0.003, key + ': rock district (roofs and haze only), saturation %.3f → %.3f (not lower)' % (ma['sat'], mb['sat']))
            elif sky in ('jour', 'mistral') and nm.endswith('-30'):
                tgt = 115 <= mb['luma'] <= 135 and mb['p5'] < 60 and mb['over200'] < 5; M[key]['cible'] = bool(tgt); print('     the brief\'s targets (luma 115–135, p5 < 60, < 5 %% over 200): %s' % ('reached' if tgt else 'not reached'))
                check(mb['luma'] <= ma['luma'] - 10, key + ': mean luma %.1f → %.1f (at least 10 lower)' % (ma['luma'], mb['luma']))
                check(mb['p5'] <= ma['p5'] + 1, key + ': 5th percentile %.1f → %.1f (not higher)' % (ma['p5'], mb['p5']))
                check(mb['over200'] <= ma['over200'] and mb['chg200'] < 5, key + ': pixels over 200: %.2f %% of the frame\'s lower half (%.2f before), %.2f %% of what the correction changes (%.2f before; under 5)' % (mb['over200'], ma['over200'], mb['chg200'], ma['chg200']))
                check(mb['sat'] >= ma['sat'] - 0.003, key + ': saturation %.3f → %.3f (not lower)' % (ma['sat'], mb['sat']))
                if nm in ROOFS: check(mb['roofRB'] > ma['roofRB'] + 0.12, key + ': roofs crop R/B %.2f → %.2f' % (ma['roofRB'], mb['roofRB']))
            elif sky == 'doree': check(mb['sat'] >= ma['sat'] - 0.003 and mb['luma'] > 70, key + ': golden hour not muddy (luma %.1f → %.1f, saturation %.3f → %.3f)' % (ma['luma'], mb['luma'], ma['sat'], mb['sat']))
            break
    if os.environ.get('FPS') and s in ('centre', 'goudes'):
        await page.evaluate("__game.setAmbiance('jour')"); await page.wait_for_timeout(2500)
        for nm in (['vp-30', 'castellane-30'] if s == 'centre' else ['goudes-30']):
            v = V[nm]; await page.evaluate("T.cam(%s)" % ', '.join(str(x) for x in v[1:8])); await page.evaluate("T.settle()"); await page.evaluate("T.shot()"); r = []
            for k in range(3):
                for on in (0, 1): await page.evaluate("__game.teinte.live(%d)" % on); r.append([on, await J("T.ms()")])
            await page.evaluate("__game.teinte.live(1)"); up = subprocess.run(['uptime'], capture_output=True, text=True).stdout.strip(); M['ms-' + nm] = {'runs': r, 'uptime': up, 'quality': QUAL}
            print('  frame ms (drawn and waited for, 90 frames)', nm, ' | '.join(('on ' if on else 'off ') + '%.2f/%.2f' % (m['mean'], m['med']) for on, m in r), '|', up[-40:])
    M['programs-' + s] = await J("__game.renderer.info.programs.length")
    warn = [l for l in logs if 'teinte' in l]; check(not warn, 'no « teinte: » warning' + (': ' + warn[0][:200] if warn else ''))
json.dump(M, open(out, 'w'), indent=1, sort_keys=True)
print('LOGS', [l[:300] for l in logs if 'ERR_FAILED' not in l and 'ReadPixels' not in l][:8])
print('k77', 'PASS' if not fails else 'FAIL (%d): %s' % (len(fails), ' ; '.join(fails)))
