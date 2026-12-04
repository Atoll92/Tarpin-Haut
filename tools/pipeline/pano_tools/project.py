# Project registered panoramas on the building walls: one texture per wall chunk, taken from the best placed panorama.
import sys, os, json, pickle, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geo, sky, city
PPM = float(sys.argv[3]) if len(sys.argv) > 3 else 20.0; CHUNK = 8.0
PIN = os.environ.get('PANO_IN', '/home/claude/pano_in'); head, part, B, _ = city.load(os.environ['PACK']) if os.environ.get('PACK') else city.load(); MNS, MNT = geo.rasters(); S1 = np.load(os.environ.get('STAGE', '/home/claude/geo_out2/stage1.npz')); IDS = S1['ids']
if IDS.shape[0] != geo.N: IDS = cv2.resize(IDS.astype(np.int32), (geo.N, geo.N), interpolation=cv2.INTER_NEAREST)
reg = json.load(open(sys.argv[1])); out = sys.argv[2]
QW = {'imajbox 360 HD': 1.25, 'imajbox 360': 1.0, 'Qoocam 3 Ultra': 0.8, 'Max': 0.6}
from PIL import Image
WIDE = {pid: Image.open(PIN + '/%s.jpg' % pid).size[0] for pid in reg}
cams = []
for pid, r in reg.items():
    if not r.get('ok', True): continue
    rr, cc = int(np.clip((geo.HALF - r['y']) / geo.CS, 0, geo.N - 1)), int(np.clip((r['x'] + geo.HALF) / geo.CS, 0, geo.N - 1))
    if IDS[rr, cc]: continue                                               # ended up inside a footprint: not to be trusted
    cams.append(dict(id=pid, x=r['x'], y=r['y'], z=float(geo.bil(MNT, r['x'], r['y'])) + r['h'], head=r['head'], tilt=r.get('tilt_use', [0, 0]), q=QW.get(r['model'], 0.6) * (1.0 if r['cost'] < 3.5 else 0.75), model=r['model'], wide=WIDE[pid]))
PLAN = os.environ.get('PLAN'); CW = np.array([4096.0 if PLAN else float(c['wide']) for c in cams]); CX = np.array([c['x'] for c in cams]); CY = np.array([c['y'] for c in cams]); print('cameras', len(cams))
COV = {i: cv2.imread(PIN + '/%s.cov.png' % c['id'], cv2.IMREAD_GRAYSCALE) for i, c in enumerate(cams) if os.path.exists(PIN + '/%s.cov.png' % c['id'])}      # flat photographs (mapillary/flat.py): what they see, 1 degree a pixel
def covered(ci, x0, y0, x1, y1, z0, z1):
    """A camera without a coverage picture sees all round; a flat photograph must see the stretch of wall from its foot to its top."""
    m = COV.get(ci)
    if m is None: return True
    c = cams[ci]
    for tt in (0.1, 0.5, 0.9):
        px, py = x0 + (x1 - x0) * tt, y0 + (y1 - y0) * tt; dxy = np.hypot(px - c['x'], py - c['y']); az = (np.degrees(np.arctan2(px - c['x'], py - c['y'])) - c['head'] + 180) % 360
        for pz in (z0, z1):
            el = np.degrees(np.arctan2(pz - c['z'], dxy))
            if m[int(np.clip(90 - el, 0, 179)), int(az) % 360] < 128: return False
    return True
def visible(c, px, py, pz):
    d = np.hypot(px - c['x'], py - c['y']); n = max(2, int(d / 0.5)); t = np.linspace(0, 1, n)[2:]; t = t[t * d < d - 1.2]
    if not len(t): return True
    return not np.any(geo.bil(MNS, c['x'] + (px - c['x']) * t, c['y'] + (py - c['y']) * t) > c['z'] + (pz - c['z']) * t + 0.7)
REGION = [float(v) for v in os.environ['REGION'].split(',')] if os.environ.get('REGION') else None      # only the walls whose middle falls in this rectangle (x0,y0,x1,y1): for adding to an existing set
chunks = []
for bi, b in enumerate(B):
    for ri, ring in enumerate(b['rings']):
        for j in range(len(ring)):
            ax, ay, fl = ring[j]; bx, by, _ = ring[(j + 1) % len(ring)]; ex, ey = bx - ax, by - ay; L = np.hypot(ex, ey)
            if L < 1.7 or (fl & 3): continue
            nx, ny = ey / L, -ex / L; ga, gb = float(geo.bil(MNT, ax, ay)), float(geo.bil(MNT, bx, by)); Hm = b['eave'] - max(ga, gb)
            if Hm < 2.6: continue
            k = max(1, int(np.ceil(L / CHUNK)))
            for q in range(k):
                t0, t1 = q / k, (q + 1) / k; x0, y0, x1, y1 = ax + ex * t0, ay + ey * t0, ax + ex * t1, ay + ey * t1; mx, my = (x0 + x1) / 2, (y0 + y1) / 2
                if REGION and not (REGION[0] < mx < REGION[2] and REGION[1] < my < REGION[3]): continue
                g0, g1 = float(geo.bil(MNT, x0, y0)), float(geo.bil(MNT, x1, y1)); gm = max(g0, g1); ybot = min(g0, g1) - 0.3; ytop = b['eave']
                dx, dy = CX - mx, CY - my; dist = np.hypot(dx, dy); cs = (dx * nx + dy * ny) / np.maximum(dist, 1e-6)
                foot = dist * (2 * np.pi / CW) / np.maximum(cs, 0.05) ** 2                # what one pixel of the picture covers on the wall, metres
                cand = np.where((dist < 45) & (cs > 0.56) & (dist * cs > 1.5) & (foot < 0.07))[0]; best = None
                top3 = []
                for ci in sorted(cand, key=lambda ci: -cams[ci]['q'] / max(foot[ci], 0.02)):
                    c = cams[ci]; sc = c['q'] / max(foot[ci], 0.02)
                    if COV and not covered(ci, x0, y0, x1, y1, gm + 0.5, ytop - 0.3): continue
                    vis = sum(visible(c, x0 + (x1 - x0) * tt, y0 + (y1 - y0) * tt, gm + hh) for tt in (0.2, 0.5, 0.8) for hh in (3.0, max(3.5, Hm * 0.7)))
                    if vis >= 5: top3.append((sc, int(ci)))
                    if len(top3) == 3: break
                if top3:
                    best = top3[0]; chunks.append(dict(b=bi, r=ri, e=j, t0=t0, t1=t1, x0=x0, y0=y0, x1=x1, y1=y1, ybot=ybot, ytop=ytop, cam=best[1], L=L / k, sc=best[0], cos=float(cs[best[1]]), d=float(dist[best[1]]),
                                                    alts=[(sc_, ci_, float(cs[ci_]), float(dist[ci_])) for sc_, ci_ in top3]))
print('chunks', len(chunks), 'area m2', round(sum(c['L'] * (c['ytop'] - c['ybot']) for c in chunks)), 'length m', round(sum(c['L'] for c in chunks)))
if PLAN:
    used = sorted({cams[c['cam']]['id'] for c in chunks if cams[c['cam']]['wide'] < 4096}); json.dump(used, open(PLAN, 'w')); print('to fetch', len(used), 'of', len({c['cam'] for c in chunks}), 'used'); sys.exit()
def load(c):
    img = cv2.imread(PIN + '/%s.jpg' % c['id']); _, sk, _ = sky.skyline(img)
    pyr = [img]
    while pyr[-1].shape[1] > 512: pyr.append(cv2.resize(pyr[-1], (pyr[-1].shape[1] // 2, pyr[-1].shape[0] // 2), interpolation=cv2.INTER_AREA))
    return [np.concatenate([p[:, -2:], p, p[:, :2]], 1) for p in pyr], np.concatenate([sk[:, -2:], sk, sk[:, :2]], 1).astype(np.uint8)
def render(ch, c, pyr, skm, ppm, tilt, want_sky=True):
    w, h = max(8, int(round(ch['L'] * ppm))), max(8, int(round((ch['ytop'] - ch['ybot']) * ppm)))
    uu = (np.arange(w) + 0.5) / w; vv = ch['ytop'] - (np.arange(h) + 0.5) / h * (ch['ytop'] - ch['ybot'])        # row 0 = top of the wall
    px = ch['x0'] + (ch['x1'] - ch['x0']) * uu; py = ch['y0'] + (ch['y1'] - ch['y0']) * uu
    dx, dy = (px - c['x'])[None, :].repeat(h, 0), (py - c['y'])[None, :].repeat(h, 0); dz = (vv - c['z'])[:, None].repeat(w, 1)
    hd = np.radians(c['head']); fx = dx * np.cos(hd) - dy * np.sin(hd); fy = dx * np.sin(hd) + dy * np.cos(hd)                    # picture frame: x right, y ahead, z up
    a, bb = np.radians(tilt[0]), np.radians(tilt[1])
    fy, dz = fy * np.cos(a) - dz * np.sin(a), fy * np.sin(a) + dz * np.cos(a)                                                    # camera tilt: what is ahead shows a degrees higher
    fx, dz = fx * np.cos(bb) - dz * np.sin(bb), fx * np.sin(bb) + dz * np.cos(bb)
    az = np.degrees(np.arctan2(fx, fy)); el = np.degrees(np.arctan2(dz, np.hypot(fx, fy)))
    texel = (1 / ppm) * ch['cos'] / ch['d']; lvl = 0
    while lvl + 1 < len(pyr) and texel > 2.3 * (2 * np.pi / (pyr[lvl].shape[1] - 4)): lvl += 1
    P = pyr[lvl]; W, H = P.shape[1] - 4, P.shape[0]
    tex = cv2.remap(P, (((az + 180) % 360) / 360 * W + 2 - 0.5).astype(np.float32), ((90 - el) / 180 * H - 0.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    if not want_sky: return tex, None
    sW, sH = skm.shape[1] - 4, skm.shape[0]; sm = cv2.remap(skm, (((az + 180) % 360) / 360 * sW + 2).astype(np.float32), ((90 - el) / 180 * sH).astype(np.float32), cv2.INTER_NEAREST) > 0
    return tex, sm
def skew(tex):
    """Lean of the vertical edges of a rectified facade, degrees (0 when the camera pose is right), and how much evidence."""
    g = cv2.cvtColor(tex, cv2.COLOR_BGR2GRAY).astype(np.float32); gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    m = np.hypot(gx, gy); d = np.degrees(np.arctan2(gy, gx)); d = (d + 90) % 180 - 90; sel = (np.abs(d) < 26) & (m > 40)
    if sel.sum() < 150: return 0.0, 0.0
    hist, edges = np.histogram(d[sel], bins=104, range=(-26, 26), weights=m[sel]); hist = np.convolve(hist, [1, 2, 3, 2, 1], 'same'); k = int(hist.argmax())
    return float((edges[k] + edges[k + 1]) / 2), float(hist[k] / (hist.sum() + 1e-6))
# ---- trees: among the three best placed cameras, the one that sees the least foliage in front of the wall
small = {}
def veg(tex):
    b, g, r = [tex[..., i].astype(np.float32) for i in range(3)]; return float(((g > r * 1.06) & (g > b * 1.18) & (g > 40)).mean())
nsw = 0
for ch in chunks:
    if len(ch['alts']) < 2: continue
    res = []
    for sc_, ci_, cos_, d_ in ch['alts']:
        if ci_ not in small:
            im = cv2.imread(PIN + '/%s.jpg' % cams[ci_]['id']); im = cv2.resize(im, (768, 384), interpolation=cv2.INTER_AREA); small[ci_] = [np.concatenate([im[:, -2:], im, im[:, :2]], 1)]
        q = dict(ch); q['cos'] = cos_; q['d'] = d_; tex, _ = render(q, cams[ci_], small[ci_], None, 5.0, cams[ci_]['tilt'], False); res.append((sc_ * (1 - min(0.9, 2.2 * veg(tex))), ci_, cos_, d_))
    b_ = max(res)
    if b_[1] != ch['cam']: nsw += 1; ch['cam'] = b_[1]; ch['cos'] = b_[2]; ch['d'] = b_[3]
print('switched away from trees', nsw); del small
chunks.sort(key=lambda c: c['cam'])
# ---- the tilt of each camera, refined so that walls come out upright
bycam = {}
for ch in chunks: bycam.setdefault(ch['cam'], []).append(ch)
ntilt = 0
for ci, lst in bycam.items():
    c = cams[ci]; pyr, skm = load(c); c['_pyr'] = None; t0 = np.array(c['tilt'], float); best = (1e9, t0); rng = 2.0 if c['model'].startswith('imajbox') else 5.0
    use = sorted(lst, key=lambda q: -q['L'] * (q['ytop'] - q['ybot']))[:4]
    for da in np.arange(-rng, rng + 0.01, 0.5):
        for db in np.arange(-rng, rng + 0.01, 0.5):
            t = t0 + [da, db]; tot = 0; wsum = 0
            for ch in use:
                tex, _ = render(ch, c, pyr, skm, 8.0, t, False); sk_, w_ = skew(tex); tot += abs(sk_) * w_; wsum += w_
            sc = tot / (wsum + 1e-6) + 0.08 * np.hypot(da, db) if wsum > 0 else 1e9
            if sc < best[0]: best = (sc, t)
    if np.abs(best[1] - t0).max() > 0.01: ntilt += 1
    c['tilt'] = [float(best[1][0]), float(best[1][1])]
    # final textures for this camera
    for ch in lst:
        tex, sm = render(ch, c, pyr, skm, PPM, c['tilt']); h, w = tex.shape[:2]
        first = np.argmax(~sm, axis=0); first[sm.all(0)] = 0; first = np.minimum(first, h // 3)
        if first.max() > 0:                                                 # one level per stretch of wall, not a ragged edge
            k = max(3, int(2.0 * PPM)) | 1; first = cv2.dilate(cv2.medianBlur(first.astype(np.uint8)[None] if h // 3 < 256 else np.minimum(first, 255).astype(np.uint8)[None], 5), np.ones((1, k), np.uint8))[0].astype(int)
        if first.max() > 0:                                                 # sky above the real top of the wall: a plain band in the colour of the wall just below
            mask = np.arange(h)[:, None] < first[None, :]; bgr = tex.astype(np.float32); lum_ = bgr.sum(2); green = (bgr[..., 1] > bgr[..., 2] * 1.04) & (bgr[..., 1] > bgr[..., 0] * 1.1); blue = bgr[..., 0] > bgr[..., 2] * 1.12
            okp = ~mask & ~sm & ~green & ~blue; wall = bgr[okp]
            if len(wall) > 200: l_ = wall.sum(1); wall = wall[(l_ > np.percentile(l_, 50)) & (l_ < np.percentile(l_, 92))]
            plain = np.median(wall, 0) if len(wall) > 20 else np.array([200.0, 205.0, 210.0])
            soft = cv2.blur(mask.astype(np.float32), (5, 5))[..., None]; tex = (tex * (1 - soft) + plain[None, None] * soft).astype(np.uint8)   # the plaster of this wall
        lum = cv2.cvtColor(tex, cv2.COLOR_BGR2GRAY); gain = float(np.clip(172.0 / max(np.percentile(lum, 85), 1), 0.85, 1.75))         # walls in deep shade or burnt by the sun: brought to a common level, the game does its own lighting
        tex = np.clip(tex.astype(np.float32) * gain, 0, 255).astype(np.uint8)
        ch['tex'] = tex; ch['skyrows'] = int(first.max()); ch['skew'] = skew(tex); ch['sharp'] = float(cv2.Laplacian(cv2.cvtColor(tex[h // 2:], cv2.COLOR_BGR2GRAY), cv2.CV_32F).var())
    if len(bycam) and (list(bycam).index(ci) % 40 == 0): print('cam', list(bycam).index(ci), len(bycam), flush=True)
print('tilt refined for', ntilt, 'cameras')
keep = [ch for ch in chunks if not (abs(ch['skew'][0]) > 2.5 and ch['skew'][1] > 0.06)]
print('dropped for lean', len(chunks) - len(keep)); chunks = keep
for c in cams: c.pop('_pyr', None)
for c in chunks: c.pop("alts", None)
pickle.dump(dict(chunks=chunks, cams=cams, ppm=PPM), open(out, 'wb'), protocol=4)
print('pixels', sum(c['tex'].shape[0] * c['tex'].shape[1] for c in chunks))
