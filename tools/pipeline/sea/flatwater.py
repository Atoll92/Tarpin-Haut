# Flatten the ground of a district where its aerial photograph shows open water but its ground model rises out of it.
# Under moored ferries and cruise ships the LiDAR ground model is interpolated across the hull and the basin carries smooth humps of
# 10 to 40 m (the Grande Joliette, west of the Silo): in the game they stood in the harbour as blue swells dressed in the photo's water.
# Water: a cell that is dark and blue in the photograph (the rule of farSea in 07-city.js), in a patch of such cells at least OPEN cells
# across (thin shadows along quays are left alone), reached from water that already lies at sea level (ground under SEA m). Those of them
# over HIGH m get the median ground of the rest of their basin's water and, outside buildings, a surface no higher than it. The pack is rewritten in place
# (same parts, same sizes); lock it again with tools/check-packs.py --lock.   usage: flatwater.py <city.pack> [--dry] [--png out.png]
import sys, gzip, struct, json, io, numpy as np
from PIL import Image
from scipy import ndimage as ndi
Image.MAX_IMAGE_PIXELS = None
SEA, HIGH, OPEN, CORE = 1.0, 3.0, 5, 4
path = sys.argv[1]; dry = '--dry' in sys.argv; png = sys.argv[sys.argv.index('--png') + 1] if '--png' in sys.argv else None
raw = gzip.decompress(open(path, 'rb').read()); hl = struct.unpack_from('<I', raw, 0)[0]; H = json.loads(raw[4:4 + hl]); I = {k: (o, n) for k, o, n in H['index']}
part = lambda k: raw[4 + hl + I[k][0]: 4 + hl + I[k][0] + I[k][1]]
n = H['n']; z0 = H['zmin']
dtm = np.frombuffer(part('dtm'), '<u2').reshape(n, n).astype(np.int32); dsm = np.frombuffer(part('dsm'), '<u2').reshape(n, n).astype(np.int32); ids = np.frombuffer(part('ids'), '<u2').reshape(n, n)
im = np.asarray(Image.open(io.BytesIO(part('ortho'))).convert('RGB').resize((n, n), Image.BILINEAR)).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
W = (b > r + 10) & (g > r) & (r + g + b < 300) & (ids == 0)
W = ndi.binary_opening(W, structure=np.ones((OPEN, OPEN)))
ground = dtm / 100 + z0
lab, nl = ndi.label(W)
seeded = np.unique(lab[W & (ground <= SEA)]); seeded = seeded[seeded > 0]
F = np.isin(lab, seeded) & (ground > HIGH)
# only the humps that stand out in the water: a patch of raised cells with a core at least CORE cells from any land (a strip along a
# rocky shore, where the dark photo may be a cliff in its own shadow, has none); its rim near the land goes no higher than that land
land = ~ndi.binary_dilation(W, iterations=1) | (ids > 0)
dl = ndi.distance_transform_edt(~land)
fl, nf = ndi.label(F); core = F & (dl >= CORE); keep = np.zeros(nf + 1, bool)
cnt = np.bincount(fl[core], minlength=nf + 1); keep[cnt >= 60] = True; keep[0] = False
F = keep[fl]
landTop = ndi.maximum_filter(np.where(land, ground, -1e9), size=2 * CORE + 3)
level = {k: float(np.median(ground[(lab == k) & (ground <= HIGH)])) for k in np.unique(lab[F])}     # each basin keeps the level its own water has
print(path, 'water cells', int(W.sum()), 'raised water cells flattened', int(F.sum()), 'highest', round(float(ground[F].max()), 1) if F.any() else 0)
if png:
    out = (im * 0.6).astype(np.uint8); out[W] = [0, 0, 150]; out[F] = [255, 0, 255]; Image.fromarray(out).resize((600, 600)).save(png)
for k, lv in level.items():
    m = F & (lab == k); t = np.where(dl[m] >= CORE, lv, np.minimum(ground[m], np.maximum(lv, landTop[m]))); v = np.round((t - z0) * 100).astype(np.int32); dtm[m] = v; dsm[m] = np.minimum(dsm[m], v)
# second pass: what is left standing in the basins once their water is down, a patch of ground (no building) higher than 4 m whose
# edge is mostly water: the ground model drawn over a ferry whose hull the photograph shows white (it is not « water » to the rule
# above); it goes down to the water of its rim. A headland touches the sea along less of its edge, and is larger.
ground = dtm / 100 + z0
E = (ground > HIGH + 1) & (ids == 0); el, ne = ndi.label(E)
ring = ndi.binary_dilation(E) & ~E; owner = ndi.grey_dilation(el, size=3)
tot = np.bincount(owner[ring], minlength=ne + 1); wet = np.bincount(owner[ring & W], minlength=ne + 1); size = np.bincount(el.ravel(), minlength=ne + 1)
top = ndi.maximum(ground, el, index=np.arange(ne + 1)) if ne else np.zeros(1)
n2 = 0
for k in range(1, ne + 1):
    if wet[k] * 100 < 45 * max(tot[k], 1) or not (200 <= size[k] <= 6000) or top[k] <= 8: continue
    lv = float(np.median(ground[(owner == k) & ring & W])); m = el == k; v = int(round((lv - z0) * 100)); dtm[m] = v; dsm[m] = np.minimum(dsm[m], v); n2 += int(m.sum())
print('  hulls flattened', n2)
if dry or (not F.any() and not n2): sys.exit(0)
buf = bytearray(raw)
for k, a in (('dtm', dtm), ('dsm', dsm)):
    o, ln = I[k]; bb = a.astype('<u2').tobytes(); assert len(bb) == ln; buf[4 + hl + o: 4 + hl + o + ln] = bb
open(path, 'wb').write(gzip.compress(bytes(buf), 9))
