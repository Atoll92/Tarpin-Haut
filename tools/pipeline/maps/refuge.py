import json, math, numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
n=0.7256077650532670; C=11754255.426096; xs=700000; ys=12655612.049876; lon0=math.radians(3); e=0.0818191910428158
def l93(lon, lat):
    la=math.radians(lat); L=math.log(math.tan(math.pi/4+la/2)*((1-e*math.sin(la))/(1+e*math.sin(la)))**(e/2)); R=C*math.exp(-n*L); g=n*(math.radians(lon)-lon0)
    return xs+R*math.sin(g)-893107.82, ys-R*math.cos(g)-6247205.64
els = json.load(open('/home/claude/bb5/osm/osm.json'))['elements']; w = next(e_ for e_ in els if e_['type'] == 'way' and e_['id'] == 69063260); P = [l93(q['lon'], q['lat']) for q in w['geometry']]; print([(round(x, 1), round(y, 1)) for x, y in P])
HF = 1650; mns = np.load('/home/claude/bb5/in/mns50.npy', mmap_mode='r'); mnt = np.load('/home/claude/bb5/in/mnt50.npy', mmap_mode='r'); print(mns.shape)
cx, cy, R = -925, 61, 60; r0, r1, c0, c1 = int((HF - (cy + R)) * 2), int((HF - (cy - R)) * 2), int((cx - R + HF) * 2), int((cx + R + HF) * 2)
T = np.asarray(mnt[r0:r1, c0:c1]); S = np.asarray(mns[r0:r1, c0:c1]); print('mnt', T.min(), T.max())
o = Image.open('/home/claude/bb5/in/ortho_full.jpg') if False else Image.open('/home/claude/bb5/in/ortho.jpg'); k = o.size[0] / 3300; crop = o.crop((int((cx - R + HF) * k), int((HF - (cy + R)) * k), int((cx + R + HF) * k), int((HF - (cy - R)) * k))).resize((720, 720), Image.LANCZOS)
d = ImageDraw.Draw(crop); X = lambda x: (x - (cx - R)) * 6; Y = lambda y: ((cy + R) - y) * 6
d.line([(X(x), Y(y)) for x, y in P], fill=(255, 220, 0), width=2)
for gx in range(-980, -869, 10): d.line([(X(gx), 0), (X(gx), 720)], fill=(255, 255, 255, 80)); d.text((X(gx) + 2, 2), str(gx), fill=(255, 255, 0))
for gy in range(10, 121, 10): d.line([(0, Y(gy)), (720, Y(gy))], fill=(255, 255, 255)); d.text((2, Y(gy) + 2), str(gy), fill=(255, 255, 0))
crop.save('/home/claude/maps/refuge_photo.jpg', quality=88)
open_ = (S - T < 0.5); h = np.clip((T - 14) / 16, 0, 1); im = np.stack([h * 255, h * 255, np.where(open_, 255, 60) * np.ones_like(h)], -1).astype(np.uint8); Image.fromarray(im).resize((720, 720), Image.NEAREST).save('/home/claude/maps/refuge_h.png')
for y in range(100, 19, -8): print(y, ' '.join(('%5.1f' % T[int(((cy + R) - y) * 2), int((x - (cx - R)) * 2)]) + ('.' if S[int(((cy + R) - y) * 2), int((x - (cx - R)) * 2)] - T[int(((cy + R) - y) * 2), int((x - (cx - R)) * 2)] < 0.5 else '#') for x in range(-965, -884, 6)))
print('x:', ' '.join('%6d' % x for x in range(-965, -884, 6)))
