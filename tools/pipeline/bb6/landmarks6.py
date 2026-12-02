# South district: the Vélodrome (hand model: the buildings under its outline are taken out, collisions included; the model brings its own).
import sys, os, json, gzip, struct, numpy as np, cv2
os.environ['GEO_CFG'] = '/home/claude/bb6/in/meta.json'; sys.path.insert(0, '/home/claude/pano_tools')
import geo, city
pack = sys.argv[1]; head, part, B, _ = city.load(pack); mns = np.load('/home/claude/bb6/in/mns50.npy', mmap_mode='r'); mnt = np.load('/home/claude/bb6/in/mnt50.npy', mmap_mode='r'); B0 = json.load(open('/home/claude/bb6/out/buildings.json')); alt0 = head['alt0']; HF = float(head['half'])
E = {(e['type'], e['id']): e for e in json.load(open('/home/claude/bb6/osm/osm.json'))['elements']}
def way(i): e = E.get(('way', i)); return np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']]) if e else None
def S(g, p): return float(g[int((HF - p[1]) / 0.5), int((p[0] + HF) / 0.5)])
def under(P, frac=0.5):
    out = []
    for i, b in enumerate(B0):
        r = np.array(b['rings'][0])[:, :2]; ins = np.mean([cv2.pointPolygonTest(P.astype(np.float32).reshape(-1, 1, 2), (float(x), float(y)), False) >= 0 for x, y in r])
        if ins >= frac: out.append(i)
    return out
models, opened, hide = [], [], []
out_, pit = way(172853962), way(466491650)
if out_ is not None and pit is not None:
    c = pit[:-1].mean(0); e0, e1 = pit[1] - pit[0], pit[2] - pit[1]; l0, l1 = float(np.hypot(*e0)), float(np.hypot(*e1)); u = (e0 / l0) if l0 > l1 else (e1 / l1); v = np.array([-u[1], u[0]]); g0 = S(mnt, c)
    prof = lambda d, r: [S(mns, c + d * t) for t in r]; O = out_ - c; ru, rv = float(np.abs(O @ u).max()), float(np.abs(O @ v).max())
    inner = lambda d: next(t for t in range(20, 120) if S(mns, c + d * t) > g0 + 20)                       # where the roof begins, going out from the centre spot
    ain = (inner(u) + inner(-u)) / 2 + 1; bin_ = (inner(v) + inner(-v)) / 2 + 1
    m = dict(type='velodrome', x=round(float(c[0]), 2), z=round(float(-c[1]), 2), ax=[round(float(u[0]), 4), round(float(-u[1]), 4)], base=round(g0 - alt0, 2), pitch=[round(max(l0, l1), 1), round(min(l0, l1), 1)], ain=round(ain, 1), bin=round(bin_, 1), aout=round(ru - 4.5, 1), bout=round(rv - 4.5, 1),
             hin0=round(float(np.median(prof(u, range(int(ain) + 3, int(ain) + 14)) + prof(-u, range(int(ain) + 3, int(ain) + 14)))) - g0, 1), hin1=round(float(np.median(prof(v, range(int(bin_) + 3, int(bin_) + 14)) + prof(-v, range(int(bin_) + 3, int(bin_) + 14)))) - g0, 1),
             hout0=round(float(np.median(prof(u, range(int(ru) - 14, int(ru) - 6)) + prof(-u, range(int(ru) - 14, int(ru) - 6)))) - g0, 1), hout1=round(float(np.median(prof(v, range(int(rv) - 14, int(rv) - 6)) + prof(-v, range(int(rv) - 14, int(rv) - 6)))) - g0, 1))
    # street hockey when no match is on: the widest flat, empty pavement at the foot of the great stairs, on the side away from +v (boulevard Michelet)
    from scipy import ndimage as ndi
    rr0, rr1, cc0, cc1 = int((HF - (c[1] + 260)) / 0.5), int((HF - (c[1] - 260)) / 0.5), int((c[0] - 260 + HF) / 0.5), int((c[0] + 260 + HF) / 0.5); Mm = np.asarray(mns[rr0:rr1, cc0:cc1]); Tt = np.asarray(mnt[rr0:rr1, cc0:cc1]); gy_, gx_ = np.gradient(Tt, 0.5)
    edt = ndi.distance_transform_edt((Mm - Tt < 0.35) & (np.hypot(gx_, gy_) < 0.06)) * 0.5; yy_, xx_ = np.mgrid[0:edt.shape[0], 0:edt.shape[1]]; X_ = cc0 * 0.5 - HF + xx_ * 0.5 - c[0]; Y_ = HF - (rr0 + yy_) * 0.5 - c[1]; R_ = np.hypot(X_, Y_)
    edt[(R_ < 196) | (R_ > 238) | (-(X_ * v[0] + Y_ * v[1]) < 170) | (Tt > g0 + 2)] = 0; i_ = np.unravel_index(np.argmax(edt), edt.shape); p_ = np.array([X_[i_], Y_[i_]])
    if edt[i_] >= 7: m['hockey'] = [round(float(p_ @ u), 1), round(float(-(p_ @ v)), 1), round(float(Tt[i_]) - g0 + 0.03, 2)]; print('hockey at', (p_ + c).round(1), 'clear radius', round(float(edt[i_]), 1), 'ground', round(float(Tt[i_]), 2))
    m['top'] = round(m['base'] + max(m['hin1'], m['hout1']) + 6, 2); opened += under(out_, 0.5); models.append(m); print('velodrome', m, 'buildings taken out', opened)
head['landmarks'] = dict(models=models, hide=sorted(set(hide)), open=sorted(set(opened)))
blobs = [(k_, part[k_]) for k_, _, _ in head['index']]; head['index'] = []; off = 0
for k_, v_ in blobs: head['index'].append([k_, off, len(v_)]); off += len(v_)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); open(pack, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(v_ for _, v_ in blobs), 9, mtime=0)); print('pack written')
