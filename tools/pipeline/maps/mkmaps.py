# Overview maps for the start picker: the plain aerial photo of each city level, one picture per level, in the axes of the level's first district.
# levels/maps/<level>.webp ; the extents (game units) are written in the game (MAPS in src/23-depart.js).
import sys, io, json, os
sys.path.insert(0, '/home/claude/pano_tools'); os.environ['GEO_CFG'] = '/home/claude/bb5/in/meta.json'
import city
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
L = '/home/claude/drone/levels/'; OUT = L + 'maps/'; os.makedirs(OUT, exist_ok=True)
def save(name, im): im.save(OUT + name + '.webp', quality=80, method=6); print(name, im.size, os.path.getsize(OUT + name + '.webp'))
save('bb', Image.open('/home/claude/bb4/in/ortho.jpg').convert('RGB').resize((1100, 1100), Image.LANCZOS))                    # 3300 m, 3 m a pixel
head, part, B, _ = city.load('/home/claude/drone/data/marseille.pack'); save('marseille', Image.open(io.BytesIO(part['ortho'])).convert('RGB').resize((640, 640), Image.LANCZOS))   # 640 m, 1 m a pixel
# global: x -2600..1750, y -4300..1650 (metres, axes of the first district), 3 m a pixel
X0, Y0, X1, Y1, MPP = -2600, -4300, 1750, 1650, 3.0; W, H = int((X1 - X0) / MPP), int(round((Y1 - Y0) / MPP)); M = Image.new('RGB', (W, H), (30, 52, 68)); C0 = (893107.82, 6247205.64)
def paste(img, cx, cy, half, crop=None):            # a square picture of +-half metres round (cx, cy); crop = the rectangle to keep (metres, first district axes)
    k = img.size[0] / (2 * half); b = crop or [cx - half, cy - half, cx + half, cy + half]
    src = img.crop((int(round((b[0] - (cx - half)) * k)), int(round(((cy + half) - b[3]) * k)), int(round((b[2] - (cx - half)) * k)), int(round(((cy + half) - b[1]) * k))))
    w, h = int(round((b[2] - b[0]) / MPP)), int(round((b[3] - b[1]) / MPP)); M.paste(src.resize((w, h), Image.LANCZOS), (int(round((b[0] - X0) / MPP)), int(round((Y1 - b[3]) / MPP))))
D = ['bb5', 'bb6', 'bb7/a', 'bb7/b', 'bb8/a', 'bb8/b', 'bb8/c']; meta = {d: json.load(open(f'/home/claude/{d}/in/meta.json')) for d in D}; cen = lambda d: (meta[d]['center'][0] - C0[0], meta[d]['center'][1] - C0[1])
for d in ('bb8/b', 'bb8/c', 'bb7/b', 'bb5'):        # the wide context photos (8 km each), the first district's last
    paste(Image.open(f'/home/claude/{d}/in/ctx_ortho.jpg').convert('RGB'), *cen(d), 4000)
for d in D:
    cx, cy = cen(d); m = meta[d]; o = Image.open(f'/home/claude/{d}/in/ortho.jpg').convert('RGB'); a = m['data']
    if d == 'bb5': paste(o, cx, cy, m['half'])
    else: paste(o, cx, cy, m['half'], [cx + a[0], cy + a[1], cx + a[2], cy + a[3]])
save('global', M); M.resize((W // 2, H // 2)).save('/home/claude/maps/global_prev.jpg', quality=80)
