#!/usr/bin/env python3
"""Buildings that OpenStreetMap has and the BD TOPO has not, added to the raw BD TOPO file when the LiDAR sees them (3 December 2026,
global-cal2: the BD TOPO has 8 buildings in Marseilleveyre, OpenStreetMap 24 cabanons, ruins and bunkers).
  python3 osmbati.py <raw dir of ign9.py> <osm.json of osmgeom.py> [--dry]
For each closed OSM way tagged building=* (not inside an existing BD TOPO footprint: under 25 % of its area covered), the footprint is laid
on the 0.5 m LiDAR grids: kept when it is at least 6 m², its median height over the ground (surface - ground model) is 1.8 m or more and
at least 40 % of it stands over 1.5 m; a ruin of bare walls, a bunker under the ground or a cabanon the LiDAR no longer finds is left out.
The BD TOPO's own buildings are checked the same way and reported (never removed). Kept ones are appended to bdtopo_batiment.json with the
fields bb1.py reads (heights from the LiDAR: ground = the footprint's median ground, eave = ground + the 55th percentile of its height over the ground,
top = ground + the 95th; a footprint more than half under high vegetation gets 3 m, the cabanons' usual height, or is left out under 15 m²);
the file is rewritten in place (a copy bdtopo_batiment.orig.json is kept the first time). Prints what it did, way by way."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
RAW, OSM = sys.argv[1], sys.argv[2]; DRY = '--dry' in sys.argv
CX, CY = 893107.82, 6247205.64; R = 0.5
B = json.load(open(RAW + '/box.json')); X0, Y1 = CX + B[0], CY + B[3]
W, H = round((B[2] - B[0]) / R), round((B[3] - B[1]) / R)
mns = np.fromfile(RAW + '/mns_a', '<f4').reshape(H, W); mnt = np.fromfile(RAW + '/mnt_a', '<f4').reshape(H, W)
ok = np.isfinite(mns) & np.isfinite(mnt) & (mns > -5) & (mnt > -5)
hgt = np.where(ok, mns - mnt, 0).astype(np.float32)
cl = np.asarray(Image.open(RAW + '/cls_a').convert('RGB')).astype(np.int16)           # LiDAR HD classes at 1 m (WMS colours)
tree1 = (np.abs(cl - [70, 150, 60]).sum(-1) < 30); del cl
tree = np.repeat(np.repeat(tree1, 2, 0), 2, 1)[:H, :W]                                  # high vegetation on the 0.5 m grid
fp = RAW + '/bdtopo_batiment.json'; orig = RAW + '/bdtopo_batiment.orig.json'
if not os.path.exists(orig): os.replace(fp, orig) if not DRY else None
src = json.load(open(orig if os.path.exists(orig) else fp))
px = lambda x, y: ((x - X0) / R, (Y1 - y) / R)
def mask(rings):
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    d.polygon([px(x, y) for x, y, *_ in rings[0]], fill=1)
    for r in rings[1:]: d.polygon([px(x, y) for x, y, *_ in r], fill=0)
    return np.asarray(im, bool)
def measure(m):
    n = int(m.sum()); a = n * R * R
    if n == 0: return a, 0, 0, None
    v = hgt[m & ok]
    if v.size == 0: return a, 0, 0, None
    return a, float(np.median(v)), float((v > 1.5).mean()), v
taken = np.zeros((H, W), bool)
print('BD TOPO:', len(src['features']), 'buildings')
for f in src['features']:
    for poly in f['geometry']['coordinates']:
        m = mask(poly); taken |= m; a, med, frac, _ = measure(m)
        if a > 0: print('  bdtopo %-28s %6.0f m²  median %4.1f m over the ground, %3.0f %% over 1.5 m%s' % (f['properties'].get('cleabs', '?'), a, med, frac * 100, '' if med >= 1.8 else '  (the LiDAR hardly sees it: kept, as the BD TOPO says)'))
T = Transformer.from_crs(4326, 2154, always_xy=True)
els = json.load(open(OSM))['elements']; add = []; seen = 0
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or 'building' not in t or len(e['geometry']) < 4 or e['nodes'][0] != e['nodes'][-1]: continue
    seen += 1
    ring = [T.transform(g['lon'], g['lat']) for g in e['geometry']]
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    if max(xs) < X0 or min(xs) > X0 + W * R or max(ys) < Y1 - H * R or min(ys) > Y1: continue
    m = mask([ring]); a, med, frac, v = measure(m)
    what = 'osm way %d building=%s%s' % (e['id'], t['building'], (' « %s »' % t['name']) if t.get('name') else '')
    if a < 6: print('  -', what, '%.0f m²: too small or outside' % a); continue
    cov = (m & taken).sum() / max(1, m.sum())
    if cov > 0.25: print('  =', what, '%.0f m²: already in the BD TOPO (%.0f %%)' % (a, cov * 100)); continue
    if v is None or med < 1.8 or frac < 0.4: print('  -', what, '%.0f m²: the LiDAR sees no building (median %.1f m, %.0f %% over 1.5 m)' % (a, med, frac * 100)); continue
    tr = float(tree[m].mean()); g = mnt[m & ok]; zs = float(np.median(g))
    if tr > 0.5 and a < 15: print('  -', what, '%.0f m²: small and under a tree crown (%.0f %% high vegetation): a tree, not read as a building' % (a, tr * 100)); continue
    if tr > 0.5: h, top = 3.0, zs + 3.6; what += ' (under a tree crown: a cabanon of 3 m)'
    else: h = float(np.clip(np.percentile(v, 55), 2.0, 9.0)); top = zs + float(np.clip(np.percentile(v, 95), h, 12.0))
    eave = zs + h; taken |= m
    add.append({'type': 'Feature', 'geometry': {'type': 'MultiPolygon', 'coordinates': [[[[x, y] for x, y in ring]]]},
                'properties': {'cleabs': 'OSM-way-%d' % e['id'], 'nature': 'Indifférenciée', 'usage_1': 'Résidentiel' if t['building'] in ('house', 'cabin', 'residential', 'hut') else 'Indifférencié',
                               'nombre_d_etages': max(1, round(h / 3)), 'hauteur': round(h, 1), 'altitude_minimale_sol': round(zs, 2), 'altitude_minimale_toit': round(eave, 2),
                               'altitude_maximale_toit': round(top, 2), 'source': 'OpenStreetMap (ODbL), heights LiDAR HD'}})
    print('  +', what, '%.0f m², %.1f m high (median %.1f, %.0f %% over 1.5 m)' % (a, h, med, frac * 100))
print('OSM buildings in the box: %d; added: %d' % (seen, len(add)))
if not DRY:
    src['features'] += add; json.dump(src, open(fp, 'w')); print('wrote', fp, len(src['features']), 'buildings')
