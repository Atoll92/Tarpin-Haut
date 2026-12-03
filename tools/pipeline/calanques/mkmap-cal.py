#!/usr/bin/env python3
"""Grow the overview map of Marseille global (levels/maps/global.webp) to a new district of the calanques (3 December 2026; the one-off
script that grew it for global-cal0 was not kept, mkmap9.py is the bb9 one).
  python3 mkmap-cal.py <repo> <work dir of make.sh> <district id> [--dry]
The map's box is read from MAPS.global.box in game-src/23-depart.js (game units = metres / 4). The new picture covers the old box and the
district's data box; the 8 km context photo of the work folder (in/ctx_ortho.jpg) goes under, the old map over it, the district's own photo
(in/ortho.jpg cropped to its data box) on top; the rest is the sea colour. Metres a pixel stay 3 while neither side passes MAP_MAX (4096 by
default: the picture is drawn on canvases and decoded whole on phones); past it the whole map is redrawn coarser (MAP_MPP forces a value).
The engine is not touched: the script prints the MAPS line to put in 23-depart.js in the same commit as the picture."""
import sys, os, re, json, math
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
REPO, W, ID = sys.argv[1], sys.argv[2], sys.argv[3]; DRY = '--dry' in sys.argv
SEA = (30, 52, 68); MAXPX = int(os.environ.get('MAP_MAX', '4096'))
src = open(os.path.join(REPO, 'game-src/23-depart.js'), encoding='utf8').read()
m = re.search(r"global: \{ src: 'levels/maps/global.webp', box: \[([-\d., ]+)\]", src); ob = [float(v) * 4 for v in m.group(1).split(',')]
D = next(d for d in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'districts.json')))['districts'] if d['id'] == ID)
b = D['box']; nb = [min(ob[0], b[0]), min(ob[1], b[1]), max(ob[2], b[2]), max(ob[3], b[3])]
MAN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'districts.json')))
for a in filter(None, os.environ.get('MAP_ALSO', '').split(',')):      # MAP_ALSO=global-cal1,…: districts left off the map before, grown in too (from this work folder's 8 km context photo)
    e = next(d for d in MAN['districts'] + MAN['built'] if d['id'] == a)['box']; nb = [min(nb[0], e[0]), min(nb[1], e[1]), max(nb[2], e[2]), max(nb[3], e[3])]
R = os.path.join(REPO, 'levels/maps/global.webp'); old = Image.open(R).convert('RGB'); mpp0 = (ob[2] - ob[0]) / old.size[0]
mpp = float(os.environ['MAP_MPP']) if os.environ.get('MAP_MPP') else mpp0
if max(nb[2] - nb[0], nb[3] - nb[1]) / mpp > MAXPX: mpp = math.ceil(max(nb[2] - nb[0], nb[3] - nb[1]) / MAXPX * 4) / 4
WP, HP = int(round((nb[2] - nb[0]) / mpp)), int(round((nb[3] - nb[1]) / mpp))
line = "const MAPS = { global: { src: 'levels/maps/global.webp', box: [%g, %g, %g, %g] }, ..." % tuple(v / 4 for v in nb)
print('map: old box %s m, %d x %d px, %.2f m/px -> new box %s m, %d x %d px, %.2f m/px' % (ob, *old.size, mpp0, nb, WP, HP, mpp))
if DRY: print('dry run; 23-depart.js would get:', line); sys.exit(0)
import numpy as np
oa = np.asarray(old.resize((old.size[0] // 4, old.size[1] // 4))).reshape(-1, 3).astype(int); sea = oa[(oa[:, 2] > oa[:, 0] + 12) & (oa.sum(1) < 220)]
if len(sea) > 100: SEA = tuple(int(v) for v in np.median(sea, 0))      # the open sea of the old map, so that what no photograph covers does not show as a slab
print('sea colour', SEA)
M = Image.new('RGB', (WP, HP), SEA)
def paste(img, x0, z0, x1, z1, crop=None):
    """img covers the metres x0..x1, z0..z1 (z south); crop: the part of it to paste, in metres."""
    c = crop or [x0, z0, x1, z1]; c = [max(c[0], nb[0]), max(c[1], nb[1]), min(c[2], nb[2]), min(c[3], nb[3])]
    if c[2] <= c[0] or c[3] <= c[1]: return
    kx, kz = img.size[0] / (x1 - x0), img.size[1] / (z1 - z0)
    part = img.crop((int(round((c[0] - x0) * kx)), int(round((c[1] - z0) * kz)), int(round((c[2] - x0) * kx)), int(round((c[3] - z0) * kz))))
    M.paste(part.resize((max(1, int(round((c[2] - c[0]) / mpp))), max(1, int(round((c[3] - c[1]) / mpp)))), Image.LANCZOS), (int(round((c[0] - nb[0]) / mpp)), int(round((c[1] - nb[1]) / mpp))))
meta = json.load(open(os.path.join(W, 'in/meta.json'))); C0 = (893107.82, 6247205.64)
cx, cz = meta['center'][0] - C0[0], C0[1] - meta['center'][1]; h, ch = meta['half'], meta.get('ctxhalf', 4000)
paste(Image.open(os.path.join(W, 'in/ctx_ortho.jpg')).convert('RGB'), cx - ch, cz - ch, cx + ch, cz + ch)
paste(old, *ob)
paste(Image.open(os.path.join(W, 'in/ortho.jpg')).convert('RGB'), cx - h, cz - h, cx + h, cz + h, b)
M.save(R, quality=80, method=6); print('wrote', R, M.size, os.path.getsize(R) >> 10, 'KB')
print('23-depart.js:', line)
