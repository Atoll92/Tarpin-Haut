#!/usr/bin/env python3
"""OpenStreetMap for one box, from the shell (3 December 2026): /api/0.6/map.json of api.openstreetmap.org in tiles of 0.01 degree
(Overpass refused), merged into the file osmgeom.py reads ({<key>: {elements}}). ODbL.
  python3 osm9.py <out.json> <key> <x0> <y0> <x1> <y1>     (box in Lambert-93 metres from the centre of the first district, x east, y north;
                                                           a margin of 150 m is added)"""
import sys, json, subprocess, time, math
from pyproj import Transformer
OUT, KEY = sys.argv[1], sys.argv[2]; b = [float(v) for v in sys.argv[3:7]]; CX, CY = 893107.82, 6247205.64; M = 150
T = Transformer.from_crs(2154, 4326, always_xy=True)
lo0, la0 = T.transform(CX + b[0] - M, CY + b[1] - M); lo1, la1 = T.transform(CX + b[2] + M, CY + b[3] + M)
els, seen, tot, S = [], set(), 0, 0.01
for i in range(math.ceil((lo1 - lo0) / S)):
    for j in range(math.ceil((la1 - la0) / S)):
        bb = '%.5f,%.5f,%.5f,%.5f' % (lo0 + i * S, la0 + j * S, min(lo1, lo0 + (i + 1) * S), min(la1, la0 + (j + 1) * S))
        for t in range(5):
            r = subprocess.run(['curl', '-sf', '--max-time', '300', '-A', 'tarpin-haut-pipeline', 'https://api.openstreetmap.org/api/0.6/map.json?bbox=' + bb], capture_output=True)
            if r.returncode == 0: break
            time.sleep(5 * (t + 1))
        else: raise RuntimeError('failed ' + bb)
        tot += len(r.stdout)
        for e in json.loads(r.stdout)['elements']:
            k = (e['type'], e['id'])
            if k not in seen: seen.add(k); els.append(e)
        print(bb, len(r.stdout), file=sys.stderr)
json.dump({KEY: {'elements': els}}, open(OUT, 'w')); print('%d elements, %.1f MB fetched' % (len(els), tot / 1e6))
