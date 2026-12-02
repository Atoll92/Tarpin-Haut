# District "sud" (Prado, rond-point du Prado, Vélodrome): its own square frame, south of the first district.
# Frame: centre = centre of the first district + (1000, -2526) m, half 876 m (n 1168 at 1.5 m, 3504 at 0.5 m); real data for x in [-750, 750], y in [-874, 876]
# (the box [250, -3400, 1750, -1650] of the IGN job, in the axes of the first district): its north edge is the south edge of the first district.
# The margins (150 m left and right, 2 m at the bottom) take the context relief and photo.
import sys, json, os, struct, numpy as np, cv2
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, raw, dst = '/home/claude/bb6/dl/marseille-bb6-ign.bin', '/home/claude/bb6/raw', '/home/claude/bb6/in'; d50 = dst + '50'
C0 = (893107.82, 6247205.64); OFF = (1000.0, -2526.0); HALF, N5, AG = 876, 3504, 3; N = N5 // AG; BOX0 = [250, -3400, 1750, -1650]
AX = [BOX0[0] - OFF[0], BOX0[1] - OFF[1], BOX0[2] - OFF[0], BOX0[3] - OFF[1]]; W, H = int((AX[2] - AX[0]) * 2), int((AX[3] - AX[1]) * 2); assert AX == [-750, -874, 750, 876] and (W, H) == (3000, 3500)
c0, r0 = int((AX[0] + HALF) * 2), int((HALF - AX[3]) * 2); step = sys.argv[1] if len(sys.argv) > 1 else 'all'
if step in ('all', 'split'):
    f = open(src, 'rb'); hl = struct.unpack('<I', f.read(4))[0]; head = json.loads(f.read(hl)); base = 4 + hl; assert head['box'] == BOX0, head['box']
    for e in head['index']:
        assert all(ch.isalnum() or ch in '._' for ch in e['name']), e['name']; f.seek(base + e['off']); open(os.path.join(raw, e['name']), 'wb').write(f.read(e['len']))
    print('split', len(head['index']), head['fetched'])
def ctx(name):                                                          # the context grid (10 m, +-4000 m round the centre of the IGN box, 26 m north of the frame's): resampled on the frame
    a = np.fromfile(raw + '/' + name, '<f4').reshape(800, 800); a[(a < -1000) | ~np.isfinite(a)] = 0; return a
if step in ('all', 'dem'):
    cm, cs = ctx('ctx_mnt'), ctx('ctx_mns'); yy, xx = np.mgrid[0:N5, 0:N5]; X = (xx + 0.5) * 0.5 - HALF; Y = HALF - (yy + 0.5) * 0.5
    mapx = ((X + 4000) / 10 - 0.5).astype(np.float32); mapy = ((4000 - (Y - 1.0)) / 10 - 0.5).astype(np.float32)      # the IGN box centre is 1 m north of the frame centre
    mnt = cv2.remap(cm, mapx, mapy, cv2.INTER_LINEAR); mns = mnt.copy(); del cs
    a = np.fromfile(raw + '/mnt_a', '<f4').reshape(H, W); bad_t = (a < -1000) | ~np.isfinite(a); a[bad_t] = 0; mnt[r0:r0 + H, c0:c0 + W] = a; t = a.copy()
    s = np.fromfile(raw + '/mns_a', '<f4').reshape(H, W); bad_s = (s < -1000) | ~np.isfinite(s); s[bad_s] = t[bad_s]; mns[r0:r0 + H, c0:c0 + W] = np.maximum(s, t)
    np.save(dst + '/mnt50.npy', mnt); mnt.astype('<f4').tofile(d50 + '/mnt.f32'); mnt.reshape(N, AG, N, AG).mean((1, 3)).astype('<f4').tofile(dst + '/mnt.f32')
    np.save(dst + '/mns50.npy', mns); mns.astype('<f4').tofile(d50 + '/mns.f32'); mns.reshape(N, AG, N, AG).max((1, 3)).astype('<f4').tofile(dst + '/mns.f32')
    for f_ in ('ctx_mns', 'ctx_mnt'): ctx(f_).astype('<f4').tofile(dst + '/' + f_ + '.f32')
    print('dem done, nodata', float(bad_t.mean()), float(bad_s.mean()), 'ground', float(t.min()), float(t.max()))
if step in ('all', 'photo'):
    co = Image.open(raw + '/ctx_ortho').convert('RGB'); co.save(dst + '/ctx_ortho.jpg', quality=92); k = co.size[0] / 8000.0
    O = co.crop((int((4000 - HALF) * k), int((4000 - HALF - 1) * k), int((4000 + HALF) * k), int((4000 + HALF - 1) * k))).resize((N5 * 2, N5 * 2), Image.BICUBIC)       # the margins: the context photo, blurred as it is
    a = Image.open(raw + '/ortho_a').convert('RGB'); assert a.size == (W * 2, H * 2), a.size; O.paste(a, (c0 * 2, r0 * 2)); O.save(dst + '/ortho_full.jpg', quality=92); O.resize((4096, 4096), Image.LANCZOS).save(dst + '/ortho.jpg', quality=94)
    C = Image.new('RGB', (2 * HALF, 2 * HALF), (1, 1, 1)); C.paste(Image.open(raw + '/cls_a').convert('RGB'), (int(AX[0] + HALF), int(HALF - AX[3]))); C.save(dst + '/cls.png'); print('photo done')
if step in ('all', 'vec'):
    for kname in sorted(f_ for f_ in os.listdir(raw) if f_.startswith('bdtopo_')): open(dst + '/' + kname, 'w').write(open(raw + '/' + kname).read())
    b = [[float(p['x']), float(p['y']), str(p.get('numero') or ''), p.get('rep') or '', p.get('nom_voie') or ''] for p in (f_['properties'] for f_ in json.load(open(raw + '/ban_raw.json'))['features'])]; json.dump(b, open(dst + '/ban.json', 'w')); print('ban', len(b))
    M0 = json.load(open('/home/claude/bb5/in/meta.json'))
    M = dict(address='Marseille global · Prado', crs='EPSG:2154', center=[C0[0] + OFF[0], C0[1] + OFF[1]], half=HALF, n=N, cs=1.5, lonlat=[5.39007, 43.27485], office=[-130.0, 700.0], ctxhalf=4000, data=AX, source=M0['source'], fetched='2026-11-30', district=dict(of='global', off=list(OFF), alt0=None))
    json.dump(M, open(dst + '/meta.json', 'w')); json.dump(dict(M, n=N5, cs=0.5), open(d50 + '/meta.json', 'w')); print('meta done')
