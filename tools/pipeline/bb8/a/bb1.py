# Stage 1: sun estimate, shadow removal, canopy, trees, building table. Writes intermediate npz + debug images.
import sys, os, json, numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
d, out = sys.argv[1], sys.argv[2]
meta = json.load(open(d+'/meta.json')); cx, cy = meta['center']; HALF = meta['half']; N = meta['n']; CS = meta['cs']; K = 0.5 / CS      # K: how many of this grid's cells make one 50 cm cell
mns = np.fromfile(d+'/mns.f32', '<f4').reshape(N, N).astype(np.float64); mnt = np.fromfile(d+'/mnt.f32', '<f4').reshape(N, N).astype(np.float64)
h = mns - mnt
Image.MAX_IMAGE_PIXELS = None
PH = Image.open(d+'/ortho.jpg').convert('RGB'); OW = PH.size[0]; o640 = np.array(PH.resize((N, N), Image.BOX)).astype(np.float32) / 255.0; MW = 2048; omid = np.array(PH.resize((MW, MW), Image.BOX)).astype(np.float32) / 255.0
cls = np.array(Image.open(d+'/cls.png').convert('RGB').resize((N, N), Image.NEAREST)).astype(int)
veg = ((np.abs(cls - [70,150,60]).sum(-1) < 30) | (np.abs(cls - [90,110,40]).sum(-1) < 30))
bldc = np.abs(cls - [180,20,20]).sum(-1) < 30
# ---- buildings: local metres (x east, y north) relative to centre, clipped to the square
DATA = meta.get('data', [-HALF, -HALF, HALF, HALF]); LIMS = (min(-DATA[0], DATA[2]) - 0.5, min(-DATA[1], DATA[3]) - 0.5)       # the rectangle that holds real data, inside the square
def clip(ring, lim):
    def cl(pts, axis, sign):
        o = []
        for i in range(len(pts)):
            a, b = pts[i], pts[(i+1) % len(pts)]; ia, ib = sign*a[axis] <= lim[axis], sign*b[axis] <= lim[axis]
            if ia: o.append(a)
            if ia != ib:
                t = (sign*lim[axis] - a[axis]) / (b[axis] - a[axis]); o.append((a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])))
        return o
    pts = ring
    for axis in (0, 1):
        for sign in (1, -1):
            pts = cl(pts, axis, sign)
            if len(pts) < 3: return []
    return pts
def dedupe(r):
    o = []
    for p in r:
        if not o or abs(p[0]-o[-1][0]) + abs(p[1]-o[-1][1]) > 0.02: o.append(p)
    if len(o) > 1 and abs(o[0][0]-o[-1][0]) + abs(o[0][1]-o[-1][1]) < 0.02: o.pop()
    return o
AXS = meta.get('annex') or ([meta['data2']] if meta.get('data2') else [])       # more rectangles of real data, against the east or the west edge of the first
RECTS = [((0.0, 0.0), LIMS)]
for AX in AXS:
    xa, xb = (DATA[2] - 0.5, AX[2] - 0.5) if AX[0] >= DATA[2] else (AX[0] + 0.5, DATA[0] + 0.5)
    RECTS.append((((xa + xb) / 2, (AX[1] + AX[3]) / 2), ((xb - xa) / 2, (AX[3] - AX[1]) / 2 - 0.5)))
feats = json.load(open(d+'/bdtopo_batiment.json'))['features']
B = []
for (OX, OY), RL in RECTS:                                               # the first rectangle first: its buildings keep the numbers they had before the annex
  for f in feats:
    p = f['properties']
    for poly in f['geometry']['coordinates']:
        rings = []
        for ring in poly:
            r = dedupe([(x + OX, y + OY) for x, y in clip(dedupe([(x-cx-OX, y-cy-OY) for x, y, *_ in ring]), RL)])
            if len(r) >= 3: rings.append(r)
            elif not rings: break
        if not rings: continue
        B.append(dict(rings=rings, floors=p['nombre_d_etages'], hauteur=p['hauteur'], zsol=p['altitude_minimale_sol'], zroof=p['altitude_minimale_toit'], zmax=p['altitude_maximale_toit'], usage=p['usage_1'], nature=p['nature']))
print('buildings kept', len(B), 'rings', sum(len(b['rings']) for b in B), 'verts', sum(len(r) for b in B for r in b['rings']))
def to_px(pt, s): return ((pt[0] + HALF) * s, (HALF - pt[1]) * s)
# id mask on the DSM sample grid (sample centres at (c+0.5)*0.5): draw at 4x and take the centre texel
SS = 4; idimg = Image.new('I', (N*SS, N*SS), 0); dr = ImageDraw.Draw(idimg)
for i, b in enumerate(B):
    dr.polygon([to_px(p, SS/CS) for p in b['rings'][0]], fill=i+1)
    for hole in b['rings'][1:]: dr.polygon([to_px(p, SS/CS) for p in hole], fill=0)
ids = np.array(idimg)[SS//2::SS, SS//2::SS].astype(np.int32)
print('built cells', (ids > 0).mean(), 'lidar building class', bldc.mean(), 'agreement', ((ids > 0) == bldc).mean())
# ---- eaves
objs = ndi.find_objects(ids, max_label=len(B))
for i, b in enumerate(B):
    sl = objs[i]
    if sl is None: b['eave'] = b['zroof'] or (b['zsol'] or 15) + (b['hauteur'] or 9); b['base'] = b['zsol'] or 15; b['cells'] = 0; continue
    win = (slice(max(sl[0].start - 3, 0), min(sl[0].stop + 3, N)), slice(max(sl[1].start - 3, 0), min(sl[1].stop + 3, N))); m = ids[win] == i+1; mnsw = mns[win]; mntw = mnt[win]
    ring = m & ~ndi.binary_erosion(m, iterations=max(1, int(round(3 * K))))
    g = np.median(mntw[m]); v = mnsw[ring]; v = v[v > g + 2.2]
    e_dsm = np.percentile(v, 30) if len(v) > 8 else None
    b['eave_dsm'] = e_dsm; b['roofmed'] = float(np.median(mnsw[m])); b['cells'] = int(m.sum()); b['base'] = float(mntw[m].min())
    b['eave'] = float(e_dsm if e_dsm is not None else (b['zroof'] if b['zroof'] else g + 3))
dif = [b['eave_dsm'] - b['zroof'] for b in B if b.get('eave_dsm') and b['zroof']]
if dif: print('eave dsm - bdtopo: median %.2f  p10 %.2f p90 %.2f  n %d' % (np.median(dif), np.percentile(dif, 10), np.percentile(dif, 90), len(dif)))      # none on an island without buildings (Jarre)
print('no dsm eave', sum(1 for b in B if not b.get('eave_dsm')))
# ---- sun: brute-force the direction whose DSM shadows best explain dark ground
lum = o640.mean(-1); print('eaves done', flush=True)
ground = (h < 0.6) & (ids == 0) & ~veg
def shadow(az, el, grid=mns, cs=CS, maxd=70.0):
    a, e = np.radians(az), np.radians(el); dc, drow = np.sin(a), -np.cos(a); sh = np.zeros(grid.shape, bool); step = cs
    for k in range(1, int(maxd / step)):
        t = k * step; oc, orr = dc * t / cs, drow * t / cs
        src = ndi.shift(grid, (-orr, -oc), order=1, mode='constant', cval=-1e3)
        sh |= src - t * np.tan(e) > grid + 0.3
    return sh
q = max(1, int(round(2.0 / CS))); small = mns[::q, ::q]; lg = lum[::q, ::q]; gm = ground[::q, ::q]; QS = CS * q
if len(sys.argv) > 4: AZ, EL = float(sys.argv[3]), float(sys.argv[4])
else:
    best = None
    for az in range(70, 291, 20):
        for el in range(30, 76, 10):
            s = shadow(az, el, small, QS, 60)
            a, b_ = lg[gm & s], lg[gm & ~s]
            if len(a) < 500 or len(b_) < 500: continue
            sc = (b_.mean() - a.mean()) / lg[gm].std()
            if best is None or sc > best[0]: best = (sc, az, el)
    print('coarse sun', best)
    _, az0, el0 = best; best = None
    for az in np.arange(az0 - 8, az0 + 8.1, 2):
        for el in np.arange(el0 - 4, el0 + 4.1, 1):
            s = shadow(az, el, small, QS, 60); a, b_ = lg[gm & s], lg[gm & ~s]; sc = (b_.mean() - a.mean()) / lg[gm].std()
            if best is None or sc > best[0]: best = (sc, float(az), float(el))
    print('sun', best); _, AZ, EL = best
sh = shadow(AZ, EL)
# ---- canopy + trees
canopy = veg & (h > 2.0) & (ids == 0)
canopy = ndi.binary_opening(canopy, iterations=1)
ch = np.where(canopy, h, 0); sm = ndi.gaussian_filter(ch, 2.0 * K)
mx = (sm == ndi.maximum_filter(sm, size=int(11 * K) | 1)) & (sm > 2.0) & canopy
tr, tc = np.nonzero(mx); print('tree tops', len(tr), 'canopy share', canopy.mean())
# assign canopy cells to the nearest top to size the crowns
lab = np.zeros((N, N), np.int32); lab[tr, tc] = np.arange(1, len(tr) + 1)
_, (ir, ic) = ndi.distance_transform_edt(lab == 0, return_indices=True); owner = np.where(canopy, lab[ir, ic], 0)
area = ndi.sum(canopy, owner, np.arange(1, len(tr) + 1)) * CS * CS
tobj = ndi.find_objects(owner, max_label=len(tr))
trees = []
for k in range(len(tr)):
    if area[k] < 4 or tobj[k] is None: continue
    m = owner[tobj[k]] == k + 1
    hh = float(np.percentile(h[tobj[k]][m], 92)); rad = float(np.clip(np.sqrt(area[k] / np.pi), 1.2, 5.5)); col = o640[tobj[k]][m].mean(0)
    trees.append((float((tc[k] + 0.5) * CS - HALF), float(HALF - (tr[k] + 0.5) * CS), float(mnt[tr[k], tc[k]]), hh, rad, *[float(c) for c in col]))
print('trees', len(trees), 'height median', np.median([t[3] for t in trees]))
np.savez(out + '/stage1.npz', ids=ids, sh=sh, canopy=canopy, trees=np.array(trees), sun=np.array([AZ, EL]))
json.dump(B, open(out + '/buildings.json', 'w')); print('stage1 saved', flush=True)
# ---- the photo: shadows lifted and the canopy painted out, tile by tile (the whole picture in floats would not fit in memory)
def up8(mask, size, interp): return cv2.resize((mask.astype(np.uint8) * 255), (size, size), interpolation=interp)
gmask = ground
shm = cv2.GaussianBlur(up8(sh, MW, cv2.INTER_LINEAR).astype(np.float32) / 255, (0, 0), 1.2 * MW / OW); gm_ = up8(gmask, MW, cv2.INTER_NEAREST) > 127
lit, dark = omid[gm_ & (shm < 0.05)], omid[gm_ & (shm > 0.95)]
gain = np.clip(np.median(lit, 0) / np.maximum(np.median(dark, 0), 1e-3), 1, 4.0); litmed = np.median(lit, 0)
print('lit median', litmed, 'shadow median', np.median(dark, 0), 'gain', gain, flush=True)
ld, ll = float(np.median(dark.mean(-1))), float(np.median(lit.mean(-1))); del omid, shm, gm_, lit, dark
full = np.array(PH); del PH
SH8 = up8(sh, OW, cv2.INTER_LINEAR); G8 = up8(gmask, OW, cv2.INTER_NEAREST); CM8 = up8(ndi.binary_dilation(veg & (h > 1.2) & (ids == 0), iterations=2), OW, cv2.INTER_LINEAR); V8 = up8((h < 0.6) & (ids == 0) & ~veg, OW, cv2.INTER_NEAREST)
gimg = np.zeros_like(full); fixed8 = np.zeros_like(full); TS = 1536; PADT = 400; rng = np.random.default_rng(3)
for ty in (range(0, OW, TS) if os.environ.get('KEEPPHOTO') != '1' else []):      # KEEPPHOTO=1 (the calanques, 3 December 2026): the photograph as it is; lifting the hills' shadows and painting out the pinewoods bleached the massif white
    for tx in range(0, OW, TS):
        r0, r1, c0, c1 = max(ty - PADT, 0), min(ty + TS + PADT, OW), max(tx - PADT, 0), min(tx + TS + PADT, OW); W = (slice(r0, r1), slice(c0, c1))
        ortho = full[W].astype(np.float32) / 255; shf = cv2.GaussianBlur(SH8[W].astype(np.float32) / 255, (0, 0), 1.2); g16 = G8[W] > 127
        lum16 = cv2.GaussianBlur(ortho.mean(-1), (0, 0), 1.0)
        isdark = np.clip((ld + 0.62 * (ll - ld) - lum16) / (0.3 * (ll - ld)), 0, 1)            # only lift pixels that really are dark: leaning facades and roof edges stay as they are
        w = (np.maximum(shf, g16.astype(np.float32)) * isdark)[..., None]                 # open ground that is dark is in shadow, whatever cast it (buildings beyond the map edge)
        part = 4 * w * (1 - w); geff = gain * (1 - part) + gain.mean() * part                  # neutral gain across penumbras: no coloured fringes
        fixed = np.clip(ortho * (1 + w * (geff - 1)), 0, 1); del part, geff, w, isdark, lum16
        edge = cv2.dilate(((shf > 0.03) & (shf < 0.97)).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool) & g16      # thin leftovers along shadow edges on the road
        med = cv2.medianBlur((fixed * 255).astype(np.uint8), 9).astype(np.float32) / 255; fixed[edge] = med[edge]; del med, edge
        cm = CM8[W].astype(np.float32) / 255; valid = (V8[W] > 127).astype(np.float32); hh_, ww_ = valid.shape
        fill = np.zeros_like(fixed); wsum = np.zeros((hh_, ww_), np.float32)
        for sig in (12, 40, 120):                                       # nearby open ground first, wider and wider where there is none
            num = cv2.GaussianBlur(fixed * valid[..., None], (0, 0), sig); den = cv2.GaussianBlur(valid, (0, 0), sig)
            k = np.clip(den * 8, 0, 1) * (1 - wsum); fill += num / np.maximum(den, 1e-4)[..., None] * k[..., None]; wsum += k
        fill += (1 - wsum)[..., None] * litmed
        fill *= 1 + cv2.GaussianBlur(rng.normal(0, 0.25, (hh_, ww_)).astype(np.float32), (0, 0), 2.5)[..., None]
        cmf = np.clip(cv2.GaussianBlur(cm, (0, 0), 2.0) * 1.6, 0, 1)[..., None]
        res = (np.clip(fixed * (1 - cmf) + fill * cmf, 0, 1) * 255).astype(np.uint8); a0, b0 = ty - r0, tx - c0; a1, b1 = min(TS, OW - ty), min(TS, OW - tx)
        gimg[ty:ty + a1, tx:tx + b1] = res[a0:a0 + a1, b0:b0 + b1]; fixed8[ty:ty + a1, tx:tx + b1] = (fixed[a0:a0 + a1, b0:b0 + b1] * 255).astype(np.uint8)
    print('photo row', ty, flush=True)
if os.environ.get('KEEPPHOTO') == '1': gimg = full; fixed8 = full
Image.fromarray(gimg).save(out + '/ground_fixed.png', compress_level=1)
Image.fromarray(fixed8).resize((1280, 1280), Image.LANCZOS).save(out + '/deshadow_view.jpg', quality=88)
Image.fromarray(gimg).resize((1280, 1280), Image.LANCZOS).save(out + '/ground_view.jpg', quality=88)
dbg = np.stack([sh * 255, canopy * 255, (ids > 0) * 120], -1).astype(np.uint8); Image.fromarray(dbg).resize((960, 960), Image.NEAREST).save(out + '/masks.png')

