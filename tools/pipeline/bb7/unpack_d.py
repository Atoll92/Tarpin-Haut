# Unpack one IGN download (a box in the axes of the first district) into the inputs of a district cut out of it.
# usage: unpack_d.py <raw dir> <district dir> <ox> <oy> <half> <x0> <y0> <x1> <y1> <level name>   (frame centre = first centre + (ox, oy); data box in the axes of the first district)
import sys, json, os, numpy as np, cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
raw, ddir = sys.argv[1], sys.argv[2]; OX, OY, HALF = float(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5]); BOX = [float(v) for v in sys.argv[6:10]]; NAME = sys.argv[10]; dst = ddir + '/in'; d50 = ddir + '/in50'
for p in (dst, d50, ddir + '/out', ddir + '/osm', ddir + '/reg'): os.makedirs(p, exist_ok=True)
C0 = (893107.82, 6247205.64); AG = 3; N5 = HALF * 4; N = N5 // AG; assert N * AG == N5
RB = json.load(open(raw + '/box.json')); RW, RH = int((RB[2] - RB[0]) * 2), int((RB[3] - RB[1]) * 2)                      # the raw box, 0.5 m rasters
AX = [BOX[0] - OX, BOX[1] - OY, BOX[2] - OX, BOX[3] - OY]; W, H = int((AX[2] - AX[0]) * 2), int((AX[3] - AX[1]) * 2); c0, r0 = int((AX[0] + HALF) * 2), int((HALF - AX[3]) * 2); rc, rr = int((BOX[0] - RB[0]) * 2), int((RB[3] - BOX[3]) * 2)
assert 0 <= c0 and c0 + W <= N5 and 0 <= r0 and r0 + H <= N5 and rc >= 0 and rr >= 0 and rc + W <= RW and rr + H <= RH, (AX, c0, r0, W, H)
rcx, rcy = (RB[0] + RB[2]) / 2, (RB[1] + RB[3]) / 2                         # centre of the raw context grid, in the axes of the first district
def ctx(name):                                                              # 10 m, +-4000 m round the raw centre -> +-4000 m round the frame centre (edge values repeated beyond)
    a = np.fromfile(raw + '/' + name, '<f4').reshape(800, 800).copy(); a[(a < -1000) | ~np.isfinite(a)] = 0
    yy, xx = np.mgrid[0:800, 0:800]; X = (xx + 0.5) * 10 - 4000 + OX - rcx; Y = 4000 - (yy + 0.5) * 10 + OY - rcy
    return cv2.remap(a, ((X + 4000) / 10 - 0.5).astype(np.float32), ((4000 - Y) / 10 - 0.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
cm, cs = ctx('ctx_mnt'), ctx('ctx_mns'); cm[cm < -1] = 0; cs[cs < -1] = 0; cs[(cs < 0.4) & (cm < 0.4)] = -3.0      # open water: the far relief goes under the sea of the game
cm.astype('<f4').tofile(dst + '/ctx_mnt.f32'); cs.astype('<f4').tofile(dst + '/ctx_mns.f32')
yy, xx = np.mgrid[0:N5, 0:N5]; mapx = (((xx + 0.5) * 0.5 - HALF + 4000) / 10 - 0.5).astype(np.float32); mapy = ((4000 - (HALF - (yy + 0.5) * 0.5)) / 10 - 0.5).astype(np.float32); mnt = cv2.remap(cm, mapx, mapy, cv2.INTER_LINEAR); del yy, xx, mapx, mapy; mns = mnt.copy()
a = np.fromfile(raw + '/mnt_a', '<f4').reshape(RH, RW)[rr:rr + H, rc:rc + W].copy(); bad_t = (a < -3) | ~np.isfinite(a); a[bad_t] = 0; mnt[r0:r0 + H, c0:c0 + W] = a; t = a
s = np.fromfile(raw + '/mns_a', '<f4').reshape(RH, RW)[rr:rr + H, rc:rc + W].copy(); bad_s = (s < -3) | ~np.isfinite(s); s[bad_s] = t[bad_s]; mns[r0:r0 + H, c0:c0 + W] = np.maximum(s, t)
np.save(dst + '/mnt50.npy', mnt); mnt.astype('<f4').tofile(d50 + '/mnt.f32'); mnt.reshape(N, AG, N, AG).mean((1, 3)).astype('<f4').tofile(dst + '/mnt.f32')
np.save(dst + '/mns50.npy', mns); mns.astype('<f4').tofile(d50 + '/mns.f32'); mns.reshape(N, AG, N, AG).max((1, 3)).astype('<f4').tofile(dst + '/mns.f32'); print('dem done, nodata', round(float(bad_t.mean()), 3), round(float(bad_s.mean()), 3), 'ground', float(t.min()), float(t.max())); del mnt, mns
co = Image.open(raw + '/ctx_ortho').convert('RGB'); k = co.size[0] / 8000.0; dx, dy = OX - rcx, OY - rcy
big = Image.new('RGB', co.size, (30, 52, 68)); big.paste(co, (int(round(-dx * k)), int(round(dy * k)))); ba_ = np.array(big); ba_[ba_.sum(2) < 30] = (30, 52, 68); big = Image.fromarray(ba_); big.save(dst + '/ctx_ortho.jpg', quality=92)      # no photo far offshore (black): sea colour
O = big.crop((int((4000 - HALF) * k), int((4000 - HALF) * k), int((4000 + HALF) * k), int((4000 + HALF) * k))).resize((N5 * 2, N5 * 2), Image.BICUBIC)
a = Image.open(raw + '/ortho_a').convert('RGB'); assert a.size == (RW * 2, RH * 2), a.size; O.paste(a.crop((rc * 2, rr * 2, (rc + W) * 2, (rr + H) * 2)), (c0 * 2, r0 * 2)); O.save(dst + '/ortho_full.jpg', quality=92); O.resize((4096, 4096), Image.LANCZOS).save(dst + '/ortho.jpg', quality=94); del O
cl = Image.open(raw + '/cls_a').convert('RGB'); C = Image.new('RGB', (2 * HALF, 2 * HALF), (1, 1, 1)); C.paste(cl.crop((rc // 2, rr // 2, (rc + W) // 2, (rr + H) // 2)), (int(AX[0] + HALF), int(HALF - AX[3]))); C.save(dst + '/cls.png'); print('photo done')
for kname in sorted(f_ for f_ in os.listdir(raw) if f_.startswith('bdtopo_')): open(dst + '/' + kname, 'w').write(open(raw + '/' + kname).read())
b = [[float(p['x']), float(p['y']), str(p.get('numero') or ''), p.get('rep') or '', p.get('nom_voie') or ''] for p in (f_['properties'] for f_ in json.load(open(raw + '/ban_raw.json'))['features'])]; json.dump(b, open(dst + '/ban.json', 'w'))
M = dict(address=NAME, crs='EPSG:2154', center=[C0[0] + OX, C0[1] + OY], half=HALF, n=N, cs=1.5, lonlat=[0, 0], office=[(AX[0] + AX[2]) / 2, (AX[1] + AX[3]) / 2], ctxhalf=4000, data=AX, source='IGN Geoplateforme data.geopf.fr (WMS-R, WFS)', fetched='2026-11-30', district=dict(of='global', off=[OX, OY]))
json.dump(M, open(dst + '/meta.json', 'w')); json.dump(dict(M, n=N5, cs=0.5), open(d50 + '/meta.json', 'w')); print('meta done', M['center'], AX)
