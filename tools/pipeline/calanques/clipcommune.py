#!/usr/bin/env python3
"""Cut what lies east of the commune line (Marseille | Cassis) out of a district's inputs, in place, before make.sh (3 December 2026).
The district stops at the limit of the commune: no building, road, address or OpenStreetMap way of Cassis in the pack. The ground and the
photograph are left as they are (the box is a rectangle; see districts.json, « commune »).
  python3 clipcommune.py <raw dir of ign9.py> <osm.json of osmgeom.py>
A feature goes when its middle point (mean of its coordinates) is east of the line at its z. The line: limite-communale.json « frontiere »."""
import sys, os, json
from pyproj import Transformer
HERE = os.path.dirname(os.path.abspath(__file__)); CX, CY = 893107.82, 6247205.64
F = json.load(open(os.path.join(HERE, 'limite-communale.json')))['frontiere']
def east(x, z):
    for (x1, z1), (x2, z2) in zip(F, F[1:]):
        if min(z1, z2) <= z <= max(z1, z2) and z1 != z2: return x > x1 + (x2 - x1) * (z - z1) / (z2 - z1)
    return False
def flat(c):
    if isinstance(c[0], (int, float)): yield c
    else:
        for q in c: yield from flat(q)
def mid(pts):
    pts = list(pts); return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
RAW, OSM = sys.argv[1], sys.argv[2]; n = {}
for f in sorted(os.listdir(RAW)):
    if not (f.startswith('bdtopo_') or f == 'ban_raw.json') or not f.endswith('.json'): continue
    d = json.load(open(os.path.join(RAW, f))); keep = []
    for ft in d['features']:
        g = ft.get('geometry')
        if g and g.get('coordinates'):
            X, Y = mid(flat(g['coordinates']))
            if east(X - CX, CY - Y): continue
        keep.append(ft)
    n[f] = len(d['features']) - len(keep); d['features'] = keep; json.dump(d, open(os.path.join(RAW, f), 'w'))
T = Transformer.from_crs(4326, 2154, always_xy=True)
d = json.load(open(OSM)); keep = []
for e in d['elements']:
    if e['type'] == 'node': pts = [(e['lon'], e['lat'])]
    elif e['type'] == 'way': pts = [(q['lon'], q['lat']) for q in e['geometry']]
    else: keep.append(e); continue
    lo, la = mid(pts); X, Y = T.transform(lo, la)
    if not east(X - CX, CY - Y): keep.append(e)
n['osm'] = len(d['elements']) - len(keep); d['elements'] = keep; json.dump(d, open(OSM, 'w'))
print('cut east of the commune line:', {k: v for k, v in n.items() if v})
