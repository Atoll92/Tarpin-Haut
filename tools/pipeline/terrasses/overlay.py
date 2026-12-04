#!/usr/bin/env python3
"""The tables and stalls of levels/global/terrasses.json drawn over the IGN aerial photograph (BD ORTHO by WMS, Licence Ouverte), to
check by eye that they stand where the real terraces show (parasols, awnings). After tools/pipeline/maps/overlay.py.
  overlay.py <repo> <out.jpg> x0,z0,x1,z1 [ppm]      the box in metres of the level's frame (x east, z south); ppm pixels a metre (5)
Writes <out.jpg> (the tables: magenta tier A, cyan tier B, white stalls) and <out>-photo.jpg (the photograph alone, to compare)."""
import sys, json, io, subprocess, math
from PIL import Image, ImageDraw
repo, out, box = sys.argv[1], sys.argv[2], [float(v) for v in sys.argv[3].split(',')]
ppm = float(sys.argv[4]) if len(sys.argv) > 4 else 5
E0, N0 = 893107.82, 6247205.64                                            # Lambert-93 of the frame's origin (as mktrafic.py)
x0, z0, x1, z1 = box; W, H = int((x1 - x0) * ppm), int((z1 - z0) * ppm)
url = ('https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO&STYLES=&CRS=EPSG:2154'
       '&BBOX=%.1f,%.1f,%.1f,%.1f&WIDTH=%d&HEIGHT=%d&FORMAT=image/jpeg' % (E0 + x0, N0 - z1, E0 + x1, N0 - z0, W, H))
raw = subprocess.run(['curl', '-sf', '--max-time', '300', url], check=True, capture_output=True).stdout
im = Image.open(io.BytesIO(raw)).convert('RGB'); im.save(out.replace('.jpg', '-photo.jpg'), quality=88)
d = ImageDraw.Draw(im); T = json.load(open(repo + '/levels/global/terrasses.json', encoding='utf8')); n = 0
for x, z, yaw, tier, seed, tabs in T['t']:
    a = math.radians(yaw); nx, nz = math.sin(a), math.cos(a); tx, tz = -nz, nx
    for c in range(0, len(tabs), 2):
        px, pz = x / 10 + tabs[c] / 10, z / 10 + tabs[c + 1] / 10
        if not (x0 < px < x1 and z0 < pz < z1): continue
        q = [((px + tx * a_ + nx * b_ - x0) * ppm, (pz + tz * a_ + nz * b_ - z0) * ppm) for a_, b_ in ((-0.85, -0.45), (0.85, -0.45), (0.85, 0.45), (-0.85, 0.45))]
        d.line(q + [q[0]], fill=(255, 60, 220) if tier == 0 else (0, 255, 255), width=1); n += 1
for key, x, z, yaw, st in T.get('m', []):
    for c in range(0, len(st), 2):
        px, pz = (x + st[c]) / 10, (z + st[c + 1]) / 10; r = 1.4 * ppm; d.rectangle(((px - x0) * ppm - r, (pz - z0) * ppm - r, (px - x0) * ppm + r, (pz - z0) * ppm + r), outline=(255, 255, 255))
im.save(out, quality=88); print(out, im.size, len(raw), 'bytes fetched from data.geopf.fr', n, 'tables in the box')
