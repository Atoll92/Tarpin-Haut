# The overview map of Marseille global (levels/maps/global.webp) grown to the districts of bb9: the map as it was, set in a taller
# picture (x -2600..1750, y -6600..2950 metres in the axes of the first district, 3 m a pixel), the wide photos of the new boxes
# under it, the new districts' own photos over it. usage: mkmap9.py <work dir with n, p, q, g>
import sys, os, json
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
R = os.environ.get('LEVELS', '/home/claude/drone-au-bureau/levels') + '/maps/global.webp'; W9 = sys.argv[1]; C0 = (893107.82, 6247205.64)
X0, Y0, X1, Y1, MPP = -2600, -6600, 1750, 2950, 3.0; W, H = int((X1 - X0) / MPP), int(round((Y1 - Y0) / MPP)); M = Image.new('RGB', (W, H), (30, 52, 68))
def paste(img, cx, cy, half, crop=None):
    k = img.size[0] / (2 * half); b = crop or [cx - half, cy - half, cx + half, cy + half]
    src = img.crop((int(round((b[0] - (cx - half)) * k)), int(round(((cy + half) - b[3]) * k)), int(round((b[2] - (cx - half)) * k)), int(round(((cy + half) - b[1]) * k))))
    w, h = int(round((b[2] - b[0]) / MPP)), int(round((b[3] - b[1]) / MPP)); M.paste(src.resize((w, h), Image.LANCZOS), (int(round((b[0] - X0) / MPP)), int(round((Y1 - b[3]) / MPP))))
meta = {d: json.load(open(f'{W9}/{d}/in/meta.json')) for d in 'npqg'}; cen = lambda d: (meta[d]['center'][0] - C0[0], meta[d]['center'][1] - C0[1])
for d in 'qn': paste(Image.open(f'{W9}/{d}/in/ctx_ortho.jpg').convert('RGB'), *cen(d), 4000)
old = Image.open(R).convert('RGB'); assert old.size == (1450, 1983), old.size; M.paste(old, (0, int(round((Y1 - 1650) / MPP))))
for d in 'npqg':
    cx, cy = cen(d); m = meta[d]; a = m['data']; paste(Image.open(f'{W9}/{d}/in/ortho.jpg').convert('RGB'), cx, cy, m['half'], [cx + a[0], cy + a[1], cx + a[2], cy + a[3]])
M.save(R, quality=80, method=6); print(M.size)
