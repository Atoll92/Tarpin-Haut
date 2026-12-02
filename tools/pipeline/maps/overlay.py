#!/usr/bin/env python3
"""Outlines of a pack's buildings drawn over the IGN aerial photograph (fetched by WMS, Licence Ouverte), to find which numbers a model replaces.
  overlay.py <k52-box.json> <out.jpg> x0,z0,x1,z1 [ppm] [lon,lat of the frame centre]
The box is in metres of the district's frame (x east, z south); k52-box.json comes from tools/tests/k52.py (BOX=…). Each outline is labelled
with its number and its height; red: higher than 12 m, yellow: lower, grey: hidden or opened by a model."""
import sys, json, io, subprocess
from PIL import Image, ImageDraw
from pyproj import Transformer
src, out, box = sys.argv[1], sys.argv[2], [float(v) for v in sys.argv[3].split(',')]
ppm = float(sys.argv[4]) if len(sys.argv) > 4 else 1.5
lon, lat = (float(v) for v in (sys.argv[5] if len(sys.argv) > 5 else '5.378697,43.297838').split(','))
CX, CY = Transformer.from_crs(4326, 2154, always_xy=True).transform(lon, lat)
x0, z0, x1, z1 = box; W, H = int((x1 - x0) * ppm), int((z1 - z0) * ppm)
url = ('https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO&STYLES=&CRS=EPSG:2154'
       '&BBOX=%.1f,%.1f,%.1f,%.1f&WIDTH=%d&HEIGHT=%d&FORMAT=image/jpeg' % (CX + x0, CY - z1, CX + x1, CY - z0, W, H))
im = Image.open(io.BytesIO(subprocess.run(['curl', '-sf', '--max-time', '300', url], check=True, capture_output=True).stdout)).convert('RGB')
d = ImageDraw.Draw(im); P = lambda p: ((p[0] - x0) * ppm, (p[1] - z0) * ppm)
for b in json.load(open(src)):
    if b['h'] < 3: continue
    col = (150, 150, 150) if b['hide'] or b['open'] else (255, 40, 40) if b['h'] > 12 else (255, 220, 0)
    pts = [P(p) for p in b['ring']]; d.line(pts + [pts[0]], fill=col, width=2)
    cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts); d.text((cx - 12, cy - 6), '%d/%d' % (b['id'], round(b['h'])), fill=(255, 255, 255))
im.save(out, quality=88); print(out, im.size)
