# Marseille BB extras: the boats of the Vieux-Port (from the LiDAR: one sailing boat per mast, motor boats from the low hulls) and the landmark buildings.
import sys, os, json, gzip, struct, numpy as np, cv2
os.environ['GEO_CFG'] = '/home/claude/bb6/in/meta.json'; sys.path.insert(0, '/home/claude/pano_tools')
import geo, city
from scipy import ndimage as ndi
from PIL import Image
pack = sys.argv[1]; head, part, B, _ = city.load(pack); mns = np.load('/home/claude/bb6/in/mns50.npy'); mnt = np.load('/home/claude/bb6/in/mnt50.npy'); B0 = json.load(open('/home/claude/bb6/out/buildings.json')); st = np.load('/home/claude/bb6/out/stage1.npz'); ids = st['ids']
HF, n5 = 1650.0, 6600; alt0 = head['alt0']
# water at 50 cm, as in ground.py
nod = np.array(Image.open('/home/claude/bb6/in/cls.png').convert('RGB').resize((n5, n5), 0)).sum(2) == 0; bld = cv2.resize((ids > 0).astype(np.uint8), (n5, n5), interpolation=cv2.INTER_NEAREST) > 0
seed = ndi.binary_opening(nod & (mnt < 2.2), iterations=4); wl, wn = ndi.label(seed); sizes = ndi.sum(np.ones_like(wl), wl, np.arange(1, wn + 1)) * 0.25; big = np.isin(wl, 1 + np.nonzero(sizes > 3000)[0])
k = 28; water = ndi.binary_closing(np.pad(big, k), iterations=k)[k:-k, k:-k] & (mnt < 1.9) & ~bld; inner = ndi.binary_erosion(water, iterations=4)
wlev = 0.35; print('water cells', int(water.sum()))
# boats: berths along the pontoons OpenStreetMap knows, both sides, kept where the aerial photo shows a hull (bright on dark water)
Image.MAX_IMAGE_PIXELS = None; lum = np.array(Image.open('/home/claude/bb6/in/ortho_full.jpg').convert('L')); OS = lum.shape[0] / (2 * HF)
wat = ndi.binary_closing(np.pad(big, k), iterations=k)[k:-k, k:-k] & (mnt < 3.0) & ~bld
E = json.load(open('/home/claude/bb6/osm/osm.json'))['elements']; rng = np.random.default_rng(7); boats = []; taken = []
def inw(x, y): return abs(x) < HF - 3 and abs(y) < HF - 3 and bool(wat[int((HF - y) / 0.5), int((x + HF) / 0.5)])
def bright(x, y, ux, uy, L, W):
    t = np.linspace(-L / 2 + 0.6, L / 2 - 0.6, 7); v = [lum[int(np.clip((HF - (y + uy * q)) * OS, 0, lum.shape[0] - 1)), int(np.clip((x + ux * q + HF) * OS, 0, lum.shape[1] - 1))] for q in t]; return float(np.mean(v)) / 255.0
for e in E:
    if e['type'] != 'way' or e.get('tags', {}).get('man_made') != 'pier' or e['geometry'][0] == e['geometry'][-1]: continue
    pts = np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']])
    for a_, b_ in zip(pts[:-1], pts[1:]):
        d = b_ - a_; Ls = float(np.hypot(*d))
        if Ls < 6: continue
        u = d / Ls; nrm = np.array([-u[1], u[0]]); pos = 2.2
        while pos < Ls - 2.2:
            for side in (1, -1):
                sail = rng.random() < 0.62; L = float(rng.uniform(8, 13.5) if sail else rng.uniform(5.5, 9.5)); W = L * (0.3 if sail else 0.36); c = a_ + u * pos + nrm * side * (1.3 + L / 2 + rng.uniform(0, 0.5))
                if not inw(c[0], c[1]) or not inw(*(c + nrm * side * L * 0.45)): continue
                if bright(c[0], c[1], nrm[0] * side, nrm[1] * side, L, W) < 0.36: continue                      # an empty berth
                if any(np.hypot(c[0] - t[0], c[1] - t[1]) < 2.6 for t in taken[-60:]): continue
                taken.append(c); ang = float(np.arctan2(nrm[1] * side, nrm[0] * side) + rng.normal(0, 0.03)); boats.append([c[0], c[1], ang, L, 1 if sail else 0, L * rng.uniform(1.15, 1.35) if sail else 0, rng.random()])
            pos += float(rng.uniform(3.5, 4.3))
boats = np.array(boats, '<f4'); print('boats', len(boats), 'sailing', int((boats[:, 4] == 1).sum()), 'motor', int((boats[:, 4] == 0).sum()))
XY = lambda r, c: ((c + 0.5) * 0.5 - HF, HF - (r + 0.5) * 0.5)
# ---- landmarks
def cen(i): return np.array(B0[i]['rings'][0]).mean(0)
def near(x, y, nature=None, amin=100):
    best = None
    for i, b in enumerate(B0):
        if nature and b['nature'] != nature: continue
        c = cen(i); d = np.hypot(c[0] - x, c[1] - y)
        if best is None or d < best[0]: best = (d, i)
    return best[1]
om = near(-360.2, 84.7 - 450); ob = B0[om]; oring = [[round(float(x), 2), round(float(-y), 2)] for x, y in ob['rings'][0]]
# Notre-Dame de la Garde: tower under the highest point of the hill, nave towards the other church volumes
r0, c0 = int((HF + 1097 + 450 - 60) / 0.5), int((HF - 576.5 - 60) / 0.5); win = mns[r0:r0 + 240, c0:c0 + 240]; kk = np.unravel_index(win.argmax(), win.shape); tx, ty = XY(r0 + kk[0], c0 + kk[1]); peak = float(win.max())
ch = [i for i, b in enumerate(B0) if b['nature'] == 'Eglise' and np.hypot(*(cen(i) - [tx, ty])) < 40 and b['eave'] - b['base'] > 20]; apse = np.mean([cen(i) for i in ch], 0); ax = apse - [tx, ty]; ax = ax / np.linalg.norm(ax)
ring = ndi.binary_dilation(np.zeros((1,1),bool)) if False else None
plat = float(np.percentile(mns[int((HF - ty) / 0.5) - 60:int((HF - ty) / 0.5) + 60, int((tx + HF) / 0.5) - 60:int((tx + HF) / 0.5) + 60], 35))        # the terrace the church stands on
print('ombriere', om, 'ndg tower', round(tx, 1), round(ty, 1), 'peak', round(peak, 1), 'axis', np.round(ax, 3), 'hide', ch, 'terrace', round(plat, 1), 'eaves', [round(B0[i]['eave'], 1) for i in ch])

# ---- more landmarks, placed from their OpenStreetMap outline and measured on the LiDAR: [x, z] game axes in metres (z south), heights above alt0
def osm_way(wid):
    for e in E:
        if e['id'] == wid and 'geometry' in e: return np.array([geo.l93(g['lon'], g['lat']) for g in e['geometry']])
        if e['id'] == wid and 'members' in e:
            rings = [np.array([geo.l93(g['lon'], g['lat']) for g in m['geometry']]) for m in e['members'] if m.get('role') == 'outer' and 'geometry' in m]; return max(rings, key=len) if rings else None
def inside(P, x, y): return cv2.pointPolygonTest(P.astype(np.float32).reshape(-1, 1, 2), (float(x), float(y)), False) >= 0
def cells(P, grow=0.0):
    x0, y0 = P.min(0) - grow - 1; x1, y1 = P.max(0) + grow + 1; r0, r1 = int((HF - y1) / 0.5), int((HF - y0) / 0.5); c0, c1 = int((x0 + HF) / 0.5), int((x1 + HF) / 0.5); r0, c0 = max(r0, 0), max(c0, 0); r1, c1 = min(r1, n5), min(c1, n5)
    m = np.zeros((r1 - r0, c1 - c0), np.uint8); cv2.fillPoly(m, [np.round(np.stack([(P[:, 0] + HF) / 0.5 - c0, (HF - P[:, 1]) / 0.5 - r0], 1)).astype(np.int32)], 1)
    if grow: m = cv2.dilate(m, np.ones((int(grow * 4) | 1,) * 2, np.uint8))
    return (slice(r0, r1), slice(c0, c1)), m > 0
def measure(P, front=None, grow=0.0):
    (cx_, cy_), (w_, h_), ang = cv2.minAreaRect(P.astype(np.float32)); a = np.radians(ang); u = np.array([np.cos(a), np.sin(a)]); L, Wd = w_, h_
    if h_ > w_: u = np.array([-np.sin(a), np.cos(a)]); L, Wd = h_, w_
    if front is not None and np.dot(np.array(front) - [cx_, cy_], u) < 0: u = -u
    sl, m = cells(P, grow); base = float(np.percentile(mnt[sl][m], 20)); top = float(np.percentile(mns[sl][m], 99.9))
    return dict(x=round(float(cx_), 2), z=round(float(-cy_), 2), ax=[round(float(u[0]), 4), round(float(-u[1]), 4)], len=round(float(L), 2), wid=round(float(Wd), 2), base=round(base - alt0, 2), top=round(top - alt0, 2))
def under(P, frac=0.5):
    out = []
    for i, b in enumerate(B0):
        r = np.array(b['rings'][0]); c = r.mean(0)
        if abs(c[0] - P[:, 0].mean()) > 200 or abs(c[1] - P[:, 1].mean()) > 200: continue
        pts = [c] + [r[k] * 0.8 + c * 0.2 for k in range(0, len(r), max(1, len(r) // 6))]
        if np.mean([inside(P, *p) for p in pts]) >= frac: out.append(i)
    return out
models = []; hide = []; opened = []
P = osm_way(67709016)                                   # Saint-Vincent-de-Paul, « les Réformés »: front towards the Monument des Mobiles
if P is not None: m = measure(P, front=(469, 139)); m['type'] = 'reformes'; h_ = under(P); hide += h_; models.append(m); print('reformes', m, h_)
P = osm_way(68949866)                                   # Porte d'Aix: the passage runs along the short side
if P is not None: m = measure(P); m['type'] = 'aix'; h_ = under(P, 0.3); opened += h_; models.append(m); print('aix', m, h_)
P = osm_way(69142789)                                   # Fontaine Cantini, place Castellane
if P is not None:
    c = P.mean(0); rad = float(np.hypot(*(P - c).T).mean()); sl, mm = cells(P, 2.0); m = dict(type='cantini', x=round(float(c[0]), 2), z=round(float(-c[1]), 2), r=round(rad, 2), base=round(float(np.percentile(mnt[sl][mm], 30)) - alt0, 2), top=round(float(np.percentile(mns[sl][mm], 99.9)) - alt0, 2)); h_ = under(P, 0.3); opened += h_; models.append(m); print('cantini', m, h_)
P = osm_way(1069937)                                    # la Major: front (the two towers) to the south
if P is not None: m = measure(P, front=(P[:, 0].mean(), P[:, 1].min() - 50)); m['type'] = 'major'; h_ = under(P); hide += h_; models.append(m); print('major', m, h_)
P = osm_way(417092644)                                  # the great staircase of Saint-Charles: its outline, the steps follow the slope
if P is not None:
    m = measure(P, front=(136, 350)); m['type'] = 'escalier'; m['ring'] = [[round(float(x), 2), round(float(-y), 2)] for x, y in P[:-1]]; h_ = under(P, 0.3); opened += h_; models.append(m); print('escalier', {k: v for k, v in m.items() if k != 'ring'}, h_, len(m['ring']))
P = osm_way(573272843)                                  # Monument des Mobiles, top of the Canebière
if P is not None:
    c = P.mean(0); sl, mm = cells(P, 1.0); m = dict(type='mobiles', x=round(float(c[0]), 2), z=round(float(-c[1]), 2), base=round(float(np.percentile(mnt[sl][mm], 30)) - alt0, 2), top=round(float(np.percentile(mns[sl][mm], 99.9)) - alt0, 2), ax=[-1, 0]); h_ = under(P, 0.3); opened += h_; models.append(m); print('mobiles', m, h_)
P = osm_way(68979506)                                   # Palais Longchamp: the water tower and its two colonnades; the frame runs from the great basin to the fountain
if P is not None and osm_way(573273710) is not None and osm_way(441619565) is not None:
    F_ = osm_way(573273710).mean(0); Bg = osm_way(441619565); u_ = F_ - Bg.mean(0); u_ = u_ / np.hypot(*u_); f_ = -u_; v_ = np.array([-u_[1], u_[0]])     # f_: the front (towards the basin), v_: to the left of someone walking up to the palace
    loc = lambda Q: [[round(float((q - F_) @ f_), 2), round(float((q - F_) @ v_), 2)] for q in Q[:-1]]
    def lvl(Q, pc=50, grid=mnt): sl, mm = cells(Q); return float(np.percentile(grid[sl][mm], pc))
    T0 = lvl(osm_way(573273710)); rings = {}; ys = {}
    for key, wid in (('big', 441619565), ('mid', 68982275), ('p3', 243783964), ('p4', 243783969), ('up', 573273710)):
        Q = osm_way(wid)
        if Q is not None: rings[key] = loc(Q); ys[key] = round(lvl(Q, 60 if key == 'up' else 30) - T0, 2)        # the fountain's outline runs over the edge of the terrace: its upper level counts
    sl, mm = cells(P); m = dict(type='longchamp', x=round(float(F_[0]), 2), z=round(float(-F_[1]), 2), ax=[round(float(f_[0]), 4), round(float(-f_[1]), 4)], base=round(T0 - alt0, 2), top=round(float(np.percentile(mns[sl][mm], 99.9)) - alt0, 2), rings=rings, ys=ys, outline=loc(P))
    h_ = under(P, 0.5); hide += h_; models.append(m); print('longchamp', {k: v for k, v in m.items() if k not in ('rings', 'outline')}, h_)
    for wid_, nm_ in ((68976388, 'beaux-arts'), (68977335, 'museum')):                 # the two museums: long blocks on either side of the court
        Q = osm_way(wid_)
        if Q is None: continue
        w_ = measure(Q, front=tuple(Q.mean(0) + f_ * 60)); sl, mm = cells(Q); w_.update(type='lcwing', name=nm_, eave=round(float(np.percentile(mns[sl][mm], 30)) - alt0, 2), low=round(float(np.percentile(mnt[sl][mm], 2)) - alt0, 2), court=round(T0 - alt0, 2), side=(1 if float((Q.mean(0) - F_) @ v_) > 0 else -1))
        h2 = under(Q, 0.5); hide += h2; models.append(w_); print('wing', w_, h2)
# ---- the J4 (west annex): MUCEM, Villa Méditerranée, the two footbridges of the Fort Saint-Jean
P = osm_way(168685674)                                  # MUCEM: a square; its front is the side the footbridge leaves from (south-east, towards the fort)
if P is not None:
    (cx_, cy_), (w_, h_), ang = cv2.minAreaRect(P.astype(np.float32)); c_ = np.array([cx_, cy_]); a_ = np.radians(ang); br = osm_way(200973160); t_ = (br[-1] if br is not None else c_ + [22, -33]) - c_
    u_ = max((s_ * v_ for v_ in (np.array([np.cos(a_), np.sin(a_)]), np.array([-np.sin(a_), np.cos(a_)])) for s_ in (1, -1)), key=lambda v_: float(v_ @ t_)); sl, mm = cells(P)
    m = dict(type='mucem', x=round(float(cx_), 2), z=round(float(-cy_), 2), ax=[round(float(u_[0]), 4), round(float(-u_[1]), 4)], side=round(float(w_ + h_) / 2, 2), base=round(float(np.percentile(mnt[sl][mm], 50)) - alt0, 2), top=round(float(np.percentile(mns[sl][mm], 90)) - alt0, 2), hole=[-14, 8, 8, 22])
    h_ = under(P); hide += h_; models.append(m); print('mucem', m, h_)
P = osm_way(168685672)                                  # Villa Méditerranée: the long axis runs from the esplanade out over its basin (south-east)
if P is not None:
    m = measure(P, front=(P[:, 0].mean() + 34, P[:, 1].mean() - 51)); m['type'] = 'villamed'; sl, mm = cells(P); m['base'] = round(float(np.percentile(mnt[sl][mm], 80)) - alt0, 2); m['top'] = round(float(np.percentile(mns[sl][mm], 90)) - alt0, 2)
    h_ = under(P, 0.3); opened += h_; models.append(m); print('villamed', m, h_)
for nm_, a_, b_, ya, yb in (('j4', (-1416.2, -192.6), (-1363.0, -266.7), 17.7, 19.35), ('saint-laurent', (-1323.5, -302.5), (-1253.0, -278.4), 15.7, 17.2)):    # ends from OpenStreetMap (ways 839897089, 226407347), deck heights read on the LiDAR
    a_ = np.array(a_); b_ = np.array(b_); d_ = b_ - a_; L_ = float(np.hypot(*d_)); d_ = d_ / L_
    models.append(dict(type='passerelle', name=nm_, x=round(float(a_[0]), 2), z=round(float(-a_[1]), 2), ax=[round(float(d_[0]), 4), round(float(-d_[1]), 4)], len=round(L_, 2), wid=2.0, base=0.0, top=round(max(ya, yb) + 1.2 - alt0, 2), y0=round(ya - alt0, 2), y1=round(yb - alt0, 2))); print('passerelle', models[-1])
for wid_, nm_, rnd_ in ((67714466, 'roi-rene', False), (67714983, 'fanal', True)):          # the two towers of the Fort Saint-Jean
    P = osm_way(wid_)
    if P is None: continue
    m = measure(P); m.update(type='tour', name=nm_); sl, mm = cells(P); m['top'] = round(float(np.percentile(mns[sl][mm], 90)) - alt0 + 1.0, 2); m['base'] = round(float(np.percentile(mnt[sl][mm], 10)) - alt0, 2)
    if rnd_: c_ = P[:-1].mean(0); m.update(round=1, r=round(float(np.hypot(*(P[:-1] - c_).T).mean()), 2), x=round(float(c_[0]), 2), z=round(float(-c_[1]), 2))
    h_ = under(P, 0.3); hide += h_; models.append(m); print('tour', m, h_)
P = osm_way(265247086)                                  # Palais du Pharo: the frame edge (x = -1650) cuts it; the whole palace is modelled, only its east wing can be reached
if P is not None:
    (cx_, cy_), _, _ = cv2.minAreaRect(P.astype(np.float32)); c_ = np.array([cx_, cy_]); f_ = np.array([0.4703, -0.8825]); l_ = np.array([0.8825, 0.4703])    # f_: the court side (south-south-east)
    hgt = lambda t, s, g_=mns: float(g_[int((HF - (c_ + f_ * t + l_ * s)[1]) / 0.5), int(((c_ + f_ * t + l_ * s)[0] + HF) / 0.5)]); g0 = float(np.median([hgt(t, 37, mnt) for t in range(-10, 11, 4)]))
    m = dict(type='pharo', x=round(float(cx_), 2), z=round(float(-cy_), 2), ax=[round(float(f_[0]), 4), round(float(-f_[1]), 4)], base=round(g0 - alt0, 2), top=round(float(np.median([hgt(t, 29) for t in range(-10, 16, 4)])) - g0, 2) + round(g0 - alt0, 2),
             eave=round(float(np.median([hgt(0, s) for s in range(8, 21, 3)])) - g0, 2), ridge=round(float(np.median([hgt(-6, s) for s in range(8, 21, 3)])) - g0, 2), weave=round(float(np.median([hgt(t, 23.4) for t in range(6, 19, 4)])) - g0, 2), zw=23.7, ww=9.9, xb=-16.2, xf=2.0, xw=20.1)
    h_ = under(P, 0.3); hide += h_; models.append(m); print('pharo', m, h_)
head['landmarks'] = dict(ombriere=dict(i=om, ring=oring, top=round(ob['eave'] - alt0, 2)), ndg=dict(hide=ch, x=round(tx, 2), z=round(-ty, 2), ax=[round(float(ax[0]), 4), round(float(-ax[1]), 4)], base=round(plat - alt0, 2), top=round(peak - alt0, 2)), water=round(wlev - alt0, 2), models=models, hide=sorted(set(hide)), open=sorted(set(opened)))
blobs = [(k_, part[k_]) for k_, _, _ in head['index'] if k_ != 'boats'] + [('boats', boats.tobytes())]; head['index'] = []; off = 0
for k_, v in blobs: head['index'].append([k_, off, len(v)]); off += len(v)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); out = struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs); open(pack, 'wb').write(gzip.compress(out, 9, mtime=0)); print('pack written')
