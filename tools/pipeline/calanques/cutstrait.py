#!/usr/bin/env python3
"""Open a strait that the ground model fills with low rock (3 December 2026, global-ile1: Jarron and Jarre, which the LiDAR ground model
and the June 2023 photograph join by a sill of rock a few metres wide; Google's satellite view, looked at only, shows a channel of shallow
water there). As `cut` of iles/mkiles.py does for the far copy: cells of the box lower than TOP metres go down to the sea level of the
water round them (dtm, and dsm with it), and the photograph's pixels there take the colour of that water.
  python3 cutstrait.py <city.pack> <x0> <z0> <x1> <z1> <top> [--dry]      box in metres of the district's frame (x east, z south)
The pack is rewritten in place (same parts, same sizes, the photograph re-encoded at the same JPEG/WebP kind); lock it again."""
import sys, gzip, struct, json, io, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
path = sys.argv[1]; x0, z0, x1, z1, TOP = [float(v) for v in sys.argv[2:7]]; dry = '--dry' in sys.argv
raw = gzip.decompress(open(path, 'rb').read()); hl = struct.unpack_from('<I', raw, 0)[0]; H = json.loads(raw[4:4 + hl]); I = {k: (o, n) for k, o, n in H['index']}
part = lambda k: raw[4 + hl + I[k][0]: 4 + hl + I[k][0] + I[k][1]]
n = H['n']; zmin = H['zmin']; half = float(H['half']); cs = 2 * half / n
dtm = np.frombuffer(part('dtm'), '<u2').reshape(n, n).astype(np.int32); dsm = np.frombuffer(part('dsm'), '<u2').reshape(n, n).astype(np.int32)
g = dtm / 100 + zmin
c0, c1 = int((x0 + half) / cs), int(np.ceil((x1 + half) / cs)); r0, r1 = int((z0 + half) / cs), int(np.ceil((z1 + half) / cs))
box = np.zeros((n, n), bool); box[r0:r1, c0:c1] = True
sea = float(np.median(g[max(0, r0 - 20):r1 + 20, max(0, c0 - 20):c1 + 20][g[max(0, r0 - 20):r1 + 20, max(0, c0 - 20):c1 + 20] < 1.0]))
m = box & (g < TOP)
print('half %.0f cs %.2f; box cells %d, lowered %d (highest %.1f m) to the sea at %.2f m' % (half, cs, int(box.sum()), int(m.sum()), float(g[m].max()) if m.any() else 0, sea))
if dry or not m.any(): sys.exit(0)
v = int(round((sea - zmin) * 100)); dtm[m] = v; dsm[m] = np.minimum(dsm[m], v)
buf = bytearray(raw); add = {}
for k, a in (('dtm', dtm), ('dsm', dsm)):
    o, ln = I[k]; bb = a.astype('<u2').tobytes(); assert len(bb) == ln; buf[4 + hl + o: 4 + hl + o + ln] = bb
# the photograph: the cut's pixels take the median colour of the water beside it (a picture's size may change: rebuild the blob list)
for k in ('ortho', 'ortho_m'):
    if k not in I: continue
    b0 = part(k); im = Image.open(io.BytesIO(b0)); fmt = im.format; a = np.array(im.convert('RGB')); W = a.shape[0]; s = W / n
    mm = np.array(Image.fromarray((m * 255).astype(np.uint8)).resize((W, W), Image.NEAREST)) > 0
    ring = np.zeros_like(mm); R0, R1, C0, C1 = int(r0 * s) - 40, int(r1 * s) + 40, int(c0 * s) - 40, int(c1 * s) + 40; ring[max(0, R0):R1, max(0, C0):C1] = True
    px = a[ring & ~mm]; px = px[(px[:, 2] > px[:, 0] + 10) & (px.sum(1) < 300)]
    if len(px): a[mm] = np.median(px, 0).astype(np.uint8)
    o = io.BytesIO(); Image.fromarray(a).save(o, fmt, quality=88); add[k] = o.getvalue(); print(k, fmt, len(b0), '->', len(add[k]))
blobs = []
for k, o, ln in H['index']: blobs.append((k, add.get(k, bytes(buf[4 + hl + o: 4 + hl + o + ln]))))
off = 0; H['index'] = []
for k, b in blobs: H['index'].append([k, off, len(b)]); off += len(b)
hj = json.dumps(H, separators=(',', ':')).encode()
open(path, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(b for _, b in blobs), 9, mtime=0)); print('wrote', path)
