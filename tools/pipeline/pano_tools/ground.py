# Ground layers from OpenStreetMap: a mask of carriageways (R), road paint (G) and paved public space (B) over the level, and the tree list.
import sys, os, json, gzip, struct, io, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geo, city
from scipy import ndimage as ndi
pack_path = sys.argv[1]; osm = json.load(open(sys.argv[2] if len(sys.argv) > 2 else '/home/claude/osm_in/osm-marseille.json'))['elements']; STAGE = sys.argv[3] if len(sys.argv) > 3 else '/home/claude/geo_out2/stage1.npz'; PAINT = int(sys.argv[4]) if len(sys.argv) > 4 else 0
head, part, B, _ = city.load(pack_path); MNS, MNT = geo.rasters(); st = np.load(STAGE); IDS = st['ids']; OLD = st['trees']; HF = float(geo.HALF); NG = geo.N; CSG = geo.CS
P = 4096; s = P / (2 * HF); SH = 4; F = 1 << SH
PP = PAINT or P; sp = PP / (2 * HF)                                        # the paint may have its own, finer picture
def pxs(img, x, y): k = img.shape[0] / (2 * HF) * F; return (int(round((x + HF) * k)), int(round((HF - y) * k)))
def line(img, pts, width_m, val):
    cv2.polylines(img, [np.array([pxs(img, x, y) for x, y in pts], np.int32)], False, val, max(1, int(round(width_m * img.shape[0] / (2 * HF)))), cv2.LINE_AA, SH)
def poly(img, pts, val): cv2.fillPoly(img, [np.array([pxs(img, x, y) for x, y in pts], np.int32)], val, cv2.LINE_AA, SH)
def resample(pts, step):
    out = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        L = np.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, int(L / step))
        for i in range(1, k + 1): out.append((a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k))
    return out
def offset(pts, d):
    p = np.array(pts); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; return [(x - ty * d, y + tx * d) for (x, y), (tx, ty) in zip(p, t)]
bld = IDS > 0; dist_b = ndi.distance_transform_edt(~bld) * CSG                                   # metres to the nearest building, 50 cm grid
dist_at = lambda x, y: float(geo.bil(dist_b, x, y))
ways = [e for e in osm if e['type'] == 'way' and 'geometry' in e]
for w in ways: w['pts'] = [geo.l93(g['lon'], g['lat']) for g in w['geometry']]; w['t'] = w.get('tags', {})
CLASS = {'secondary': 14.0, 'tertiary': 11.0, 'residential': 8.0, 'unclassified': 8.0, 'living_street': 5.5, 'service': 4.2, 'primary': 15.0}
roads = []
for w in ways:
    hwy = w['t'].get('highway')
    if hwy not in CLASS or w['t'].get('area') == 'yes' or w['t'].get('tunnel') == 'yes': continue
    pts = resample(w['pts'], 2.0); inside = [p for p in pts if abs(p[0]) < HF and abs(p[1]) < HF]
    if len(inside) < 2: continue
    free = np.array([2 * dist_at(*p) for p in inside]); Wf = float(np.percentile(free, 35)); sw = float(np.clip(0.2 * Wf, 1.3, 5.5))
    lanes = int(w['t'].get('lanes', '0') or 0) if str(w['t'].get('lanes', '0')).isdigit() else 0
    full = float(np.clip(Wf - 2 * sw, 3.0, min(CLASS[hwy], lanes * 3.3 + 2.5 if lanes else 99)))
    roads.append(dict(pts=pts, w=full, hwy=hwy, oneway=w['t'].get('oneway') == 'yes', lanes=lanes, name=w['t'].get('name', '')))
print('roads', len(roads), 'widths', np.round(np.percentile([r['w'] for r in roads], [10, 50, 90]), 1) if roads else '-')      # a district without a road (Marseilleveyre, the islands): none
R = np.zeros((P, P), np.uint8); G = np.zeros((PP, PP), np.uint8); Bm = np.zeros((P, P), np.uint8); rc = np.zeros((NG, NG), np.uint8)
for r in roads:
    line(R, r['pts'], r['w'], 255)
    cv2.polylines(rc, [np.array([((x + HF) / CSG, (HF - y) / CSG) for x, y in r['pts']], np.int32)], False, 1, 2)
# public space: the open ground the road network runs through (courtyards stay as the aerial photo shows them)
lbl, n = ndi.label(~bld); keep = np.unique(lbl[(rc > 0) & ~bld]); public = np.isin(lbl, keep[keep > 0])
near = np.clip((7.0 - dist_b) / 1.5, 0, 1) * public
for w in ways:
    hwy = w['t'].get('highway'); t = w['t']
    if hwy == 'pedestrian' or (hwy in ('footway', 'path', 'cycleway', 'steps') and t.get('footway') != 'crossing'):
        pts = resample(w['pts'], 2.0)
        if t.get('area') == 'yes' and len(pts) > 3: poly(Bm, pts, 255); continue
        wd = 2.2 if hwy != 'pedestrian' else float(np.clip(np.percentile([2 * dist_at(*p) for p in pts if abs(p[0]) < HF and abs(p[1]) < HF] or [6], 35) - 0.6, 3.0, 12.0))
        line(Bm, pts, wd, 255)
Bm = np.maximum(Bm, cv2.resize((near * 255).astype(np.uint8), (P, P), interpolation=cv2.INTER_LINEAR))
Rroad = R.copy()
# tram: a paved bed with two rails
tram = [w for w in ways if w['t'].get('railway') == 'tram']
for w in tram:
    pts = resample(w['pts'], 1.5); line(Bm, pts, 2.7, 255); line(R, pts, 2.7, 0)
for w in tram:
    pts = resample(w['pts'], 1.5)
    for d in (-0.72, 0.72): line(R, offset(pts, d), 0.17, 215)
Bm = (Bm.astype(np.float32) * (1 - R.astype(np.float32) / 255)).astype(np.uint8)
# paint: zebra crossings where OSM has them, centre and lane dashes
segs = [(a, b, r) for r in roads for a, b in zip(r['pts'][:-1], r['pts'][1:])]; SA = np.array([s_[0] for s_ in segs]); SB = np.array([s_[1] for s_ in segs])
def nearest(x, y):
    ab = SB - SA; t = np.clip(((np.array([x, y]) - SA) * ab).sum(1) / np.maximum((ab * ab).sum(1), 1e-9), 0, 1); q = SA + ab * t[:, None]; d = np.hypot(q[:, 0] - x, q[:, 1] - y); k = int(d.argmin()); return d[k], q[k], ab[k] / (np.linalg.norm(ab[k]) + 1e-9), segs[k][2]
ncross = 0
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'node' or not segs or t.get('highway') != 'crossing' or t.get('crossing') in ('unmarked', 'no') or t.get('crossing:markings') == 'no': continue
    x, y = geo.l93(e['lon'], e['lat'])
    if abs(x) > HF - 2 or abs(y) > HF - 2: continue
    d, q, dr, r = nearest(x, y)
    if d > 4: continue
    nr = np.array([-dr[1], dr[0]]); hw = r['w'] / 2 - 0.25; k = -hw + 0.3
    while k < hw - 0.2:                                                    # stripes 50 cm wide, 3.6 m long, every metre across the carriageway
        c = q + nr * k; poly(G, [c - dr * 1.8 - nr * 0.25, c + dr * 1.8 - nr * 0.25, c + dr * 1.8 + nr * 0.25, c - dr * 1.8 + nr * 0.25], 255); k += 1.0
    ncross += 1
zeb = cv2.dilate(G, np.ones((int(6 * sp), int(6 * sp)), np.uint8))                                   # no dashes through a crossing
D2 = np.zeros((PP, PP), np.uint8); up = (lambda a: a) if PP == P else (lambda a: cv2.resize(a, (PP, PP), interpolation=cv2.INTER_LINEAR))
for r in roads:
    if r['hwy'] in ('service', 'living_street') or r['w'] < 5.6: continue
    nl = r['lanes'] or (2 if r['w'] >= 6 else 1)
    if nl < 2: continue
    pts = resample(r['pts'], 1.0); offs = [(-r['w'] / 2 + 0.3) + (r['w'] - 0.6) * i / nl for i in range(1, nl)] if (r['oneway'] and r['w'] > 7) else ([0.0] if not r['oneway'] else [])
    for o in offs:
        op = offset(pts, o)
        for i in range(0, len(op) - 3, 9): line(D2, op[i:i + 4], 0.2, 235)
G = np.maximum(G, (D2 * (zeb == 0)).astype(np.uint8)); G = (G.astype(np.float32) * (up(R).astype(np.float32) / 255) ** 0.5).astype(np.uint8)
# kerbs: a pale stone line where the carriageway meets the pavement
on = (up(Rroad) > 127).astype(np.uint8); edge = (cv2.dilate(on, np.ones((3, 3), np.uint8)) > 0) & (on == 0) & (up(Bm) > 90); G = np.maximum(G, (edge * 125).astype(np.uint8)); G = cv2.GaussianBlur(G, (3, 3), 0.5)
print('crossings', ncross, 'tram ways', len(tram), 'asphalt share', round(float((R > 128).mean()), 3), 'paved share', round(float((Bm > 128).mean()), 3))
# water: flat ground at sea level over a wide area (the harbour); it takes the free channel of large levels, loses its trees and its "roads" (ferry lines)
clsp = os.path.join(geo.DIR, 'cls.png'); nod = (np.array(__import__('PIL.Image', fromlist=['x']).open(clsp).convert('RGB').resize((NG, NG), 0)).sum(2) == 0) if os.path.exists(clsp) else np.zeros((NG, NG), bool)
k_ = int(round(14 / CSG)); seed = ndi.binary_opening(nod & (MNT < 2.2), iterations=max(1, int(2 / CSG)))                    # water returns no LiDAR echo
wl, wn = ndi.label(seed); sizes = ndi.sum(np.ones_like(wl), wl, np.arange(1, wn + 1)) * CSG * CSG; big_ = np.isin(wl, 1 + np.nonzero(sizes > 3000)[0])
water = ndi.binary_closing(np.pad(big_, k_), iterations=k_)[k_:-k_, k_:-k_] & (MNT < 3.0) & ~bld                          # boats and pontoons inside the basin belong to it
water = ndi.binary_opening(water, iterations=2); print('water share', round(float(water.mean()), 4))
Wm = cv2.GaussianBlur(cv2.resize(water.astype(np.uint8) * 255, (P, P), interpolation=cv2.INTER_LINEAR), (0, 0), float(os.environ.get('WSIG', 1.2)))      # WSIG: how soft the shore is, in pixels of the picture
inwater = lambda x, y: abs(x) < HF - 1 and abs(y) < HF - 1 and bool(water[int((HF - y) / CSG), int((x + HF) / CSG)])
if PAINT: R = (R.astype(np.float32) * (1 - Wm / 255.0)).astype(np.uint8); Bm = (Bm.astype(np.float32) * (1 - Wm / 255.0)).astype(np.uint8)
mask = np.dstack([R, G if PP == P else Wm, Bm]); ok, png = cv2.imencode('.png', cv2.cvtColor(mask, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_PNG_COMPRESSION, 9]); print('mask png', len(png))
ppng = cv2.imencode('.png', G, [cv2.IMWRITE_PNG_COMPRESSION, 9])[1] if PAINT else None; print('paint png', len(ppng) if PAINT else 0)
cv2.imwrite(os.path.dirname(pack_path) + '/roadmask_view.jpg', cv2.resize(cv2.cvtColor(np.dstack([R, cv2.resize(G, (P, P), interpolation=cv2.INTER_AREA), Bm]), cv2.COLOR_RGB2BGR), (1400, 1400), interpolation=cv2.INTER_AREA))
if os.environ.get('WSMOOTH'):                                              # shallow, pale water: the photo is smoothed there (its JPEG blocks flip the water test of the game one by one); hulls and pontoons, brighter than what surrounds them, stay sharp
    o_ = cv2.imdecode(np.frombuffer(part['ortho'], np.uint8), cv2.IMREAD_COLOR); bl_ = cv2.GaussianBlur(o_, (0, 0), 7); l_ = cv2.cvtColor(o_, cv2.COLOR_BGR2GRAY).astype(np.float32); lb_ = cv2.cvtColor(bl_, cv2.COLOR_BGR2GRAY).astype(np.float32)
    w_ = cv2.resize(Wm, (o_.shape[1], o_.shape[0]), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0 * (1 - np.clip((l_ - lb_ - 10) / 22, 0, 1)); w_ = cv2.GaussianBlur(w_, (0, 0), 1.5)[..., None]
    o_ = (o_ * (1 - w_) + bl_ * w_).astype(np.uint8); part['ortho'] = cv2.imencode('.jpg', o_, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes(); print('water smoothed in the photo, share', round(float(w_.mean()), 4)); del o_, bl_, l_, lb_, w_
# ---- trees: the ones OSM knows, sized from the LiDAR canopy, then the canopy peaks OSM does not have
can = np.maximum(MNS - MNT, 0); canmax = ndi.maximum_filter(can, size=int(4.5 / CSG) | 1); ot = []
for e in osm:
    if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'tree':
        x, y = geo.l93(e['lon'], e['lat'])
        if abs(x) < HF - 4 and abs(y) < HF - 4 and not bld[int((HF - y) / CSG), int((x + HF) / CSG)]: ot.append((x, y))
ot = np.array(ot); trees = []
for i, (x, y) in enumerate(ot):
    h = float(geo.bil(canmax, x, y)); h = h if 3.5 < h < 30 else 5.5
    dn = np.hypot(ot[:, 0] - x, ot[:, 1] - y); dn[i] = 99; rad = float(np.clip(min(0.3 * h + 0.9, dn.min() * 0.62 + 0.4), 1.4, 5.5))
    k = int(np.argmin(np.hypot(OLD[:, 0] - x, OLD[:, 1] - y))); col = OLD[k, 5:8] if np.hypot(OLD[k, 0] - x, OLD[k, 1] - y) < 9 else np.array([0.26, 0.36, 0.19])
    trees.append([x, y, float(geo.bil(MNT, x, y)), h, rad, *[float(c) for c in col]])
kept = 0
for t in OLD:
    if len(ot) and np.hypot(ot[:, 0] - t[0], ot[:, 1] - t[1]).min() < t[4] + 2.5: continue
    trees.append([float(v) for v in t]); kept += 1
trees = [t for t in trees if not inwater(t[0], t[1])]
Sc = float(head['S']); head['roads'] = [r for r in head.get('roads', []) if not any(inwater(px_ * Sc, -pz_ * Sc) for px_, pz_ in r['pts'])]
print('trees: osm', len(ot), '+ lidar only', kept, '=', len(trees), '(before', len(OLD), ')')
blobs = [(k, part[k]) for k, _, _ in head['index'] if k not in ('trees', 'roadmask', 'paintmask')] + [('trees', np.array(trees, '<f4').tobytes()), ('roadmask', png.tobytes())] + ([('paintmask', ppng.tobytes())] if PAINT else [])
head['index'] = []; off = 0
for k, v in blobs: head['index'].append([k, off, len(v)]); off += len(v)
head['ground'] = dict(size=P, crossings=ncross, source='OpenStreetMap')
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); out = struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs)
gz = gzip.compress(out, 9, mtime=0); open(pack_path, 'wb').write(gz); print('pack gz', len(gz))
