#!/usr/bin/env python3
"""The vegetation and the trails of a calanques district for 52-nature.js (3 December 2026, global-cal1).
  python3 nature.py <raw dir of ign9.py> <osm.json of osmgeom.py> <out dir> <ox> <oy> [half]
ox, oy: the frame centre from the first district's centre (metres, x east, y north), as make.sh takes them.
Reads mns_a, mnt_a (LiDAR HD surface and ground models, 0.5 m), cls_a (LiDAR HD classes, 1 m, WMS colours), ortho_a (BD ORTHO, 0.25 m),
box.json; writes <out>/nature.bin and <out>/sentiers.json.
- Pines (kind 1, only with PINES=1: by default the pack's own trees of the bb9 recipe, 8 121 in global-cal1, are the pines): local maxima of the canopy height (surface - ground) at 1 m over 3 m, within the high-vegetation class, at least 3 m
  apart, green in the photograph; height = the canopy's, crown radius from the canopy's extent round the top (1.2 to 5.5 m).
- Garrigue (kind 0): on a 2.2 m lattice (jittered), cells of medium vegetation, or of low canopy (0.25 to 3 m) that the photograph shows
  green; height from the canopy (0.35 to 1.8 m), width 0.55 to 1.4 m; shade from the photograph's brightness.
- nature.bin: 8 bytes an item: x, z int16 decimetres from the frame centre (x east, z south), h, w uint8 decimetres, shade uint8, kind uint8.
- sentiers.json: OpenStreetMap highway=path|footway|track|steps|bridleway outside the villages' streets, as [kind (0 path, 1 track, 2 steps),
  x0, z0, x1, z1, …] in metres of the frame (x east, z south), one decimal; no names, no route relations (ODbL, credited in `src`)."""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from pyproj import Transformer
Image.MAX_IMAGE_PIXELS = None
RAW, OSM, OUT, OX, OY = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5])
CX, CY = 893107.82, 6247205.64
B = json.load(open(RAW + '/box.json'))                                  # x0, y0, x1, y1 from the first district's centre (y north)
W, H = round((B[2] - B[0]) / 0.5), round((B[3] - B[1]) / 0.5)
mns = np.fromfile(RAW + '/mns_a', '<f4').reshape(H, W); mnt = np.fromfile(RAW + '/mnt_a', '<f4').reshape(H, W)
bad = ~np.isfinite(mns) | (mns < -5) | ~np.isfinite(mnt) | (mnt < -5); mns[bad] = 0; mnt[bad] = 0
chm = np.clip(mns - mnt, 0, 40); chm[bad] = 0
chm1 = chm.reshape(H // 2, 2, W // 2, 2).max((1, 3)); gnd1 = mnt.reshape(H // 2, 2, W // 2, 2).mean((1, 3)); del mns, mnt, chm
h1, w1 = chm1.shape
cl = np.array(Image.open(RAW + '/cls_a').convert('RGB')).astype(np.int16); assert cl.shape[:2] == (h1, w1), (cl.shape, chm1.shape)
near = lambda c: np.abs(cl - c).sum(-1) < 30
high, med, bld, wat = near([70, 150, 60]), near([90, 110, 40]), near([180, 20, 20]), near([40, 140, 140]); del cl
o = Image.open(RAW + '/ortho_a').convert('RGB').resize((w1, h1), Image.BOX); o = np.asarray(o).astype(np.float32) / 255; o_r, o_g, o_b = o[..., 0], o[..., 1], o[..., 2]; del o
exg = 2 * o_g - o_r - o_b; lum = (o_r + o_g + o_b) / 3                    # excess green: about 0.05 and over on the pines, under 0 on bare limestone
green = exg > 0.025
land = (gnd1 > 0.4) & ~wat & ~bld
rng = np.random.default_rng(7)
fx = lambda c: B[0] + (c + 0.5) - OX                                     # 1 m cell -> metres of the frame (x east)
fz = lambda r: -(B[3] - (r + 0.5) - OY)                                  # (z south)
items = []
# pines
cand = high & land & (chm1 >= 3) & (exg > 0.0)
mx = ndi.maximum_filter(np.where(cand, chm1, 0), size=5)
tops = np.argwhere(cand & (chm1 == mx) & (chm1 >= 3))
canopy = high & (chm1 >= 1.5)
taken = np.zeros((h1 // 3 + 1, w1 // 3 + 1), bool); npine = 0
for r, c in (tops[np.argsort(-chm1[tops[:, 0], tops[:, 1]])] if os.environ.get('PINES') == '1' else []):      # the pack's own LiDAR trees (bb1) are the pines; PINES=1 adds these instead (then drop the pack's)
    if taken[r // 3, c // 3]: continue
    taken[max(0, r // 3 - 1):r // 3 + 2, max(0, c // 3 - 1):c // 3 + 2] = True
    h = float(min(chm1[r, c], 18)); win = canopy[max(0, r - 5):r + 6, max(0, c - 5):c + 6]
    w = float(np.clip(np.sqrt(win.sum() / np.pi) * 0.75, 1.2, 5.5))
    sh = float(np.clip((lum[r, c] - 0.12) / 0.3, 0, 1))
    items.append((fx(c + rng.uniform(-0.3, 0.3)), fz(r + rng.uniform(-0.3, 0.3)), h, w, sh, 1)); npine += 1
# garrigue
L = 2.2; gb = 0
low = land & ~cand & ((med & (chm1 < 4)) | ((chm1 > 0.25) & (chm1 < 3) & green))
for y in np.arange(0, h1 - 1, L):
    for x0 in np.arange(0, w1 - 1, L):
        c, r = int(x0 + rng.uniform(0, L)), int(y + rng.uniform(0, L))
        if r >= h1 or c >= w1 or not low[r, c]: continue
        h = float(np.clip(chm1[r, c] * 0.8, 0.35, 1.8)); w = float(np.clip(0.5 + h * 0.45 + rng.uniform(0, 0.3), 0.55, 1.4))
        sh = float(np.clip((lum[r, c] - 0.12) / 0.35, 0, 1))
        items.append((fx(c + rng.uniform(0, 1) - 0.5), fz(r + rng.uniform(0, 1) - 0.5), h, w, sh, 0)); gb += 1
a = np.zeros(len(items), dtype=[('x', '<i2'), ('z', '<i2'), ('h', 'u1'), ('w', 'u1'), ('s', 'u1'), ('k', 'u1')])
it = np.array(items, dtype=np.float64)
a['x'] = np.round(it[:, 0] * 10); a['z'] = np.round(it[:, 1] * 10); a['h'] = np.clip(np.round(it[:, 2] * 10), 1, 255); a['w'] = np.clip(np.round(it[:, 3] * 10), 1, 255); a['s'] = np.round(it[:, 4] * 255); a['k'] = it[:, 5]
os.makedirs(OUT, exist_ok=True); a.tofile(OUT + '/nature.bin')
print('pines', npine, 'garrigue', gb, 'bytes', a.nbytes)
# trails
T = Transformer.from_crs(4326, 2154, always_xy=True); KIND = {'path': 0, 'footway': 0, 'bridleway': 0, 'track': 1, 'steps': 2}
osm = json.load(open(OSM)); els = osm['elements'] if isinstance(osm, dict) else osm; ways = []; km = 0
for e in els:
    if e.get('type') != 'way' or 'geometry' not in e: continue
    t = e.get('tags', {}); k = KIND.get(t.get('highway'))
    if k is None or t.get('access') in ('private', 'no'): continue
    P = []
    for g in e['geometry']:
        X, Y = T.transform(g['lon'], g['lat']); x, z = X - CX - OX, -(Y - CY - OY)
        P += [round(x, 1), round(z, 1)]
    if len(P) >= 4:
        xs, zs = P[0::2], P[1::2]
        if max(xs) < B[0] - OX or min(xs) > B[2] - OX or max(zs) < -(B[3] - OY) or min(zs) > -(B[1] - OY): continue
        ways.append([k] + P); km += sum(np.hypot(xs[i + 1] - xs[i], zs[i + 1] - zs[i]) for i in range(len(xs) - 1)) / 1000
json.dump({'src': '© OpenStreetMap contributors, ODbL (highway=path|footway|track|steps|bridleway), 2026-12-03', 'w': ways}, open(OUT + '/sentiers.json', 'w'), separators=(',', ':'))
print('trails', len(ways), 'ways', round(km, 1), 'km')
