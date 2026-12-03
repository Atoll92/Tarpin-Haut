# Stage 2: course, spawn, building edges, pack.
import sys, os, json, gzip, struct, io, math, unicodedata, re, numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
d, out, dest = sys.argv[1], sys.argv[2], sys.argv[3]
meta = json.load(open(d+'/meta.json')); cx, cy = meta['center']; HALF = meta['half']; N = meta['n']; CS = meta['cs']; S = 4.0; OX, OY = meta['office']
mns = np.fromfile(d+'/mns.f32', '<f4').reshape(N, N).astype(np.float64); mnt = np.fromfile(d+'/mnt.f32', '<f4').reshape(N, N).astype(np.float64)
st = np.load(out+'/stage1.npz'); ids = st['ids']; trees = st['trees']; AZ, EL = st['sun']; canopy = st['canopy']
B = json.load(open(out+'/buildings.json'))
DATA = meta.get('data', [-HALF, -HALF, HALF, HALF])                 # the rectangle that holds real data, inside the square
AXS = meta.get('annex') or ([meta['data2']] if meta.get('data2') else [])     # and more against its east and west edges (Palais Longchamp, MUCEM)
def inD(x, y, m=0.0): return (DATA[0] - m < x < DATA[2] + m and DATA[1] - m < y < DATA[3] + m) or any(AX[0] - m < x < AX[2] + m and AX[1] - m < y < AX[3] + m for AX in AXS)
def l93(lon, lat):
    n = 0.7256077650532670; C = 11754255.426096; xs = 700000.0; ys = 12655612.049876; e = 0.0818191910428158
    phi = math.radians(lat); lam = math.radians(lon - 3.0)
    L = math.log(math.tan(math.pi / 4 + phi / 2) * ((1 - e * math.sin(phi)) / (1 + e * math.sin(phi))) ** (e / 2)); R = C * math.exp(-n * L); g = n * lam
    return xs + R * math.sin(g) - cx, ys - R * math.cos(g) - cy
rc = lambda x, y: (int(np.clip((HALF - y) / CS, 0, N - 1)), int(np.clip((x + HALF) / CS, 0, N - 1)))
def bil(g, x, y):
    c, r = (x + HALF) / CS - 0.5, (HALF - y) / CS - 0.5; c0, r0 = int(np.clip(np.floor(c), 0, N - 2)), int(np.clip(np.floor(r), 0, N - 2)); fc, fr = np.clip(c - c0, 0, 1), np.clip(r - r0, 0, 1)
    return (g[r0, c0] * (1 - fc) + g[r0, c0 + 1] * fc) * (1 - fr) + (g[r0 + 1, c0] * (1 - fc) + g[r0 + 1, c0 + 1] * fc) * fr
# solid surface used for clearance: roofs where there is a building, tree tops under the canopy, ground elsewhere
solid = np.where(ids > 0, np.maximum(mns, mnt), np.where(canopy, mns, mnt))
# ---- roads
roads = []
for f in json.load(open(d+'/bdtopo_troncon_de_route.json'))['features']:
    g = f['geometry']; lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    for l in lines: roads.append(np.array([(x - cx, y - cy) for x, y, *_ in l]))
rr = np.ones((N, N), np.uint8)
for l in roads: cv2.polylines(rr, [np.array([((x + HALF) / CS, (HALF - y) / CS) for x, y in l], np.int32)], False, 0, 1)
RD = ndi.distance_transform_edt(rr) * CS
def road_dist(x, y):
    r, c = rc(x, y); return RD[r, c]
# ---- spawn: open street nearest to the address
free0 = (solid - mnt) < 0.4; edt0 = ndi.distance_transform_edt(free0) * CS
def snap(x, y, alt_above, rad=9.0, need=2.6):
    # the roomiest spot within `rad` metres at that height above the ground
    g0 = bil(mnt, x, y); free = ((solid - mnt) < 0.5) if alt_above <= 1.0 else (solid < g0 + alt_above - 1.2); edt = ndi.distance_transform_edt(free) * CS
    r0, c0 = rc(x, y); k = int(rad / CS); best = None
    for r in range(max(0, r0 - k), min(N, r0 + k + 1)):
        for c in range(max(0, c0 - k), min(N, c0 + k + 1)):
            dd = np.hypot(r - r0, c - c0) * CS
            if dd > rad: continue
            sc = min(edt[r, c], 6.0) - 0.12 * dd
            if best is None or sc > best[0]: best = (sc, r, c, edt[r, c])
    _, r, c, cl = best
    return (c + 0.5) * CS - HALF, HALF - (r + 0.5) * CS, cl
sx, sy, scl = snap(OX + 4, OY - 2, 1.0, 7); alt0 = float(bil(mnt, sx, sy)); print('spawn', sx, sy, 'clear', scl, 'alt0', alt0)
DIST = meta.get('district')                                             # a district of a larger level: same zero altitude and same sun as the first one, so that nothing jumps at the border
if DIST:
    L_ = os.environ.get('LEVELS', '/home/claude/drone/levels') + '/' + DIST['of']; r_ = gzip.decompress(open(L_ + '/city.pack', 'rb').read() if os.path.exists(L_ + '/city.pack') else b''.join(open(L_ + '/' + p['file'], 'rb').read() for p in json.load(open(L_ + '/city.pack.parts.json'))['parts']));      # LEVELS: the levels folder; a pack cut in parts is joined
    h0_ = json.loads(r_[4:4 + struct.unpack('<I', r_[:4])[0]]); alt0 = float(h0_['alt0']); AZ, EL = h0_['sun']['az'], h0_['sun']['el']; del r_; print('district of', DIST['of'], 'alt0', alt0, 'sun', AZ, EL)
# ---- courses: rough waypoints (x east, y north, metres above ground) snapped to the middle of the free space
# the grand tour: office, rue de Rome, up the Canebiere to the Reformes, Saint-Charles and its stairs, Porte d'Aix, the Panier and the Major, the Vieux-Port, Notre-Dame de la Garde, Castellane, La Plaine, home
AIR = [(270, -800, 8), (157, -650, 10), (19, -350, 10), (60, -88, 10), (300, 33, 10), (440, 122, 12), (300, 150, 10), (165, 190, 10), (136, 400, 10), (138, 495, 10), (420, 880, 16), (880, 1385, 26), (600, 1110, 18), (60, 700, 30), (-325, 400, 8), (-892, 264, 22), (-1085, 100, 15), (-700, -225, 8), (-480, -300, 6), (-700, -480, 12), (-640, -900, 25), (-581, -1460, 40), (-300, -1250, 30), (500, -1330, 14), (430, -1250, 10), (478, -982, 10), (440, -590, 10), (640, -310, 10), (380, -650, 9), (310, -840, 6)]
# the scooter's lap: rue de Rome down to the Canebiere, the Vieux-Port under the Ombriere, rue Breteuil, cours Pierre Puget, the Prefecture, home
CAR = [(200, -758), (177, -700), (109, -550), (55, -430), (5, -320), (-60, -175), (-200, -220), (-335, -286), (-358, -362), (-335, -470), (-299, -569), (-250, -720), (-212, -835), (-120, -838), (-40, -820), (80, -772), (185, -736), (262, -795), (300, -858)]
if DIST: AIR, CAR = [], []                                               # the courses stay in the first district
def course(pts, air):
    res = []
    for p in pts:
        x, y, cl = snap(p[0], p[1], p[2] if air else 1.0, 8 if air else 6); g = bil(mnt, x, y)
        res.append([x, y, max(g + p[2], bil(solid, x, y) + 3.0) if air else g, cl])
    n = len(res); gates = []
    for i, (x, y, z, cl) in enumerate(res):
        px, py = (res[i - 1][0], res[i - 1][1]) if i else (sx, sy); nx_, ny_ = (res[i + 1][0], res[i + 1][1]) if i + 1 < n else (x + (x - px), y + (y - py))
        d1 = np.array([x - px, y - py]); d2 = np.array([nx_ - x, ny_ - y]); d1 /= np.linalg.norm(d1) + 1e-9; d2 /= np.linalg.norm(d2) + 1e-9; dd = d1 + d2; dd /= np.linalg.norm(dd) + 1e-9
        gates.append(dict(x=x, y=y, z=z, dx=float(dd[0]), dy=float(dd[1]), clear=cl))
    return gates
air = course(AIR, True); car = course(CAR, False)
for nme, gs in (('air', air), ('car', car)):
    L = sum(np.hypot(gs[i]['x'] - (gs[i - 1]['x'] if i else sx), gs[i]['y'] - (gs[i - 1]['y'] if i else sy)) for i in range(len(gs)))
    print(nme, 'length m', round(L), 'clearances', [round(g['clear'], 1) for g in gs], 'agl', [round(g['z'] - bil(mnt, g['x'], g['y']), 1) for g in gs])
# ---- building edges
def area(r): return 0.5 * sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))
coords, flags, bmeta = [], [], []
nparty = nhid = nstreet = 0
nstone = 0; FORTS = []                                                  # Fort Saint-Jean, Fort Saint-Nicolas (d'Entrecasteaux), Fort Ganteaume: what stands inside is bare stone
try:
    for e_ in json.load(open(sys.argv[4]))['elements']:
        if e_['type'] == 'way' and e_['id'] in (1096341422, 27254413, 260962321) and 'geometry' in e_: FORTS.append(np.array([l93(g_['lon'], g_['lat']) for g_ in e_['geometry']], np.float32).reshape(-1, 1, 2))
except Exception as ex: print('no fort outlines', ex)
for i, b in enumerate(B):
    rl = []
    for k, r in enumerate(b['rings']):
        if (area(r) > 0) != (k == 0): r = r[::-1]                      # outer rings counter-clockwise, holes clockwise: the outside is always on the right
        for j in range(len(r)):
            a, c = r[j], r[(j + 1) % len(r)]; ex, ey = c[0] - a[0], c[1] - a[1]; L = np.hypot(ex, ey) + 1e-9; nx_, ny_ = ey / L, -ex / L; fl = 0; votes = 0; hid = 0
            for t in (0.25, 0.5, 0.75):
                qx, qy = a[0] + ex * t + nx_ * 0.9, a[1] + ey * t + ny_ * 0.9
                if inD(qx, qy, -0.5):
                    o = ids[rc(qx, qy)]
                    if o and o != i + 1: votes += 1; hid += B[o - 1]['eave'] >= b['eave'] - 0.4
                else: votes += 1; hid += 1                                # cut by the map edge
            if votes >= 2: fl |= 1; nparty += 1
            if hid >= 2: fl |= 2; nhid += 1
            if not fl and road_dist(a[0] + ex * 0.5 + nx_ * 2, a[1] + ey * 0.5 + ny_ * 2) < 9.5: fl |= 4; nstreet += 1
            coords += [int(round(a[0] * 16)), int(round(a[1] * 16))]; flags.append(fl)
        rl.append(len(r))
    fl_ = b['floors'] or max(1, int(round((b['eave'] - b['base']) / 3.4))); c_ = np.mean(b['rings'][0], 0)[:2]
    stone_ = b['nature'] in ('Tour, donjon', 'Fort, blockhaus, casemate', 'Monument', 'Château') or any(cv2.pointPolygonTest(F_, (float(c_[0]), float(c_[1])), False) >= 0 for F_ in FORTS)
    nstone += int(stone_)
    bmeta.append([round(b['eave'] - alt0, 2), round(b['base'] - alt0, 2), int(fl_), 3 if stone_ else {'Résidentiel': 0, 'Commercial et services': 1, 'Religieux': 2}.get(b['usage'], 0) if b['nature'] not in ('Eglise',) else 2, rl])
print('edges', len(flags), 'party', nparty, 'hidden', nhid, 'street', nstreet, 'stone buildings', nstone)
# ---- grids
zmin = float(min(mns.min(), mnt.min())) - 1
u16 = lambda g, k: np.clip(np.round((g - zmin) * k), 0, 65535).astype('<u2').tobytes()
ctx = np.fromfile(d+'/ctx_mns.f32', '<f4').reshape(800, 800).astype(np.float64); ctx = ctx.reshape(400, 2, 400, 2).mean((1, 3)); CTXH = meta.get('ctxhalf', 3200)
if AXS and any(a_[0] < DATA[0] for a_ in AXS):                          # Palais du Pharo, cut by the west edge: its model stands there, the context relief (a surface model) must not show it a second time as a hill
    cg_ = np.fromfile(d+'/ctx_mnt.f32', '<f4').reshape(800, 800).astype(np.float64).reshape(400, 2, 400, 2).mean((1, 3)); cs_ = CTXH / 200
    for r_ in range(400):
        for c_ in range(400):
            x_, y_ = (c_ + 0.5) * cs_ - CTXH, CTXH - (r_ + 0.5) * cs_
            if np.hypot(x_ + 1668, y_ + 449) < 75: ctx[r_, c_] = min(ctx[r_, c_], cg_[r_, c_] + 0.5)
czmin = float(ctx.min()) - 1
def jpg(im, q):
    bio = io.BytesIO(); im.save(bio, 'JPEG', quality=q, optimize=True); return bio.getvalue()
Image.MAX_IMAGE_PIXELS = None
gimg = Image.open(out+'/ground_fixed.png').convert('RGB')
if (AXS and len(AXS) > 1) or meta.get('district'):                     # water keeps the plain photo: the shadow removal works by 1.5 m cells and leaves a chequer of pale and dark squares on shallow water
    nod_ = np.array(Image.open(d+'/cls.png').convert('RGB').resize((N, N), 0)).sum(2) == 0; w0_ = ndi.binary_opening(nod_ & (mnt < 2.2), iterations=1); lab_, nl_ = ndi.label(w0_)
    big_ = np.isin(lab_, 1 + np.nonzero(ndi.sum(np.ones_like(lab_), lab_, np.arange(1, nl_ + 1)) * CS * CS > 3000)[0]); wat_ = ndi.binary_dilation(((ndi.binary_closing(np.pad(big_, 10), iterations=9)[10:-10, 10:-10] & (mnt < 3.0)) | (mnt < 0.9)) & (ids == 0), iterations=2)      # and whatever lies at sea level (under an overhang the laser saw no water)
    msk_ = Image.fromarray((wat_ * 255).astype(np.uint8)).resize(gimg.size, Image.BILINEAR).filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(4)); src_ = Image.open(d+'/ortho.jpg').convert('RGB'); src_ = src_ if src_.size == gimg.size else src_.resize(gimg.size)
    gimg.paste(src_, (0, 0), msk_); print('water share', round(float(wat_.mean()), 4)); del src_, msk_
if DATA[0] > -HALF or DATA[2] < HALF:                                  # margins without real data: the plain context photo, not the reworked one (its shadow removal runs wild on a blur)
    src = Image.open(d+'/ortho.jpg').convert('RGB'); W_ = gimg.size[0]; src = src if src.size == gimg.size else src.resize(gimg.size); k_ = W_ / (2 * HALF); x0_ = int((DATA[0] + HALF) * k_); x1_ = int((DATA[2] + HALF) * k_)
    keep = []
    for AX in AXS: bx_ = (int((AX[0] + HALF) * k_), int((HALF - AX[3]) * k_), int((AX[2] + HALF) * k_), int((HALF - AX[1]) * k_)); keep.append((bx_, gimg.crop(bx_)))
    gimg.paste(src.crop((0, 0, x0_, W_)), (0, 0)); gimg.paste(src.crop((x1_, 0, W_, W_)), (x1_, 0)); del src
    for bx_, im_ in keep: gimg.paste(im_, bx_[:2])
cimg = Image.open(d+'/ctx_ortho.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
# roofs: each built cell takes the median of the 50 cm LiDAR samples that fall in the same building, so a taller neighbour or a chimney does not lift it
SUB = int(round(CS / 0.5)); m50 = np.load(d + '/mns50.npy'); idimg = Image.new('I', (N * SUB, N * SUB), 0); dr_ = ImageDraw.Draw(idimg)
for i, b in enumerate(B):
    dr_.polygon([((p[0] + HALF) / 0.5, (HALF - p[1]) / 0.5) for p in b['rings'][0]], fill=i + 1)
    for hole in b['rings'][1:]: dr_.polygon([((p[0] + HALF) / 0.5, (HALF - p[1]) / 0.5) for p in hole], fill=0)
i50 = np.array(idimg).astype(np.int32).reshape(N, SUB, N, SUB).transpose(0, 2, 1, 3).reshape(N, N, SUB * SUB); v50 = m50.reshape(N, SUB, N, SUB).transpose(0, 2, 1, 3).reshape(N, N, SUB * SUB).astype(np.float32); del m50, idimg
v50[i50 != ids[..., None]] = np.nan
import warnings; warnings.simplefilter('ignore'); med = np.nanmedian(v50, axis=2); del v50, i50
mns_roof = np.where((ids > 0) & np.isfinite(med), np.maximum(med, mnt), mns); print('roof cells refined', int(((ids > 0) & np.isfinite(med)).sum()), 'mean drop m', float((mns - mns_roof)[ids > 0].mean()))
blobs = [('dsm', u16(mns_roof, 100)), ('dtm', u16(mnt, 100)), ('ids', ids.astype('<u2').tobytes()), ('coords', np.array(coords, '<i2').tobytes()), ('flags', bytes(flags)),
         ('trees', np.array(trees, '<f4').tobytes()), ('ctx', np.clip(np.round((ctx - czmin) * 10), 0, 65535).astype('<u2').tobytes()), ('ortho', jpg(gimg, 88)), ('ctxortho', jpg(cimg, 82))]
G = lambda g: [round(g['x'] / S, 3), round((g['z'] - alt0) / S, 3), round(-g['y'] / S, 3), round(float(np.arctan2(-g['dx'], g['dy'])), 3)]    # yaw: gate normal (sin, cos) along travel in game axes
def norm(t): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', (t or '').lower()).encode('ascii', 'ignore').decode()).strip()
SMALL = {'de', 'du', 'des', 'la', 'le', 'les', 'et', 'a', 'au', 'aux', 'sur', 'sous', 'en', 'd', 'l'}
def pretty(t):
    w = re.split(r'(\s+|[-.\'])', t.strip()); o = []
    for i, k in enumerate(w): o.append(k if (k.lower() in SMALL and i) or not k.strip() else k[:1].upper() + k[1:])
    return ''.join(o)
osmname = {}
try:
    for e in json.load(open(sys.argv[4]))['elements']:
        t = e.get('tags', {})
        if e['type'] == 'way' and 'highway' in t and t.get('name'): osmname.setdefault(norm(t['name']), t['name'])
except Exception as ex: print('no osm names', ex)
streets = []; sidx = {}
def street(nm):
    k = norm(nm)
    if not k: return -1
    if k not in sidx: sidx[k] = len(streets); streets.append(osmname.get(k) or pretty(nm))
    return sidx[k]
ban = json.load(open(d + '/ban.json')); REPS = {'': 0, 'b': 1, 't': 2, 'q': 3, 'a': 4, 'c': 5, 'd': 6, 'e': 7, 'f': 7}; addr = []
for x, y, num, rp, nm in ban:
    x -= cx; y -= cy
    if not inD(x, y) or not nm or num in (None, ''): continue
    try: n_ = int(num)
    except Exception: continue
    if n_ <= 0 or n_ > 4000: continue
    si = street(nm); addr.append([int(round(x * 2)), int(round(-y * 2)), n_, si | (REPS.get((rp or '').lower()[:1], 0) << 12)])
roadlist = []
for f in json.load(open(d+'/bdtopo_troncon_de_route.json'))['features']:
    p = f['properties']; g = f['geometry']; lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    if p.get('nature') in ('Escalier', 'Sentier', 'Chemin') or p.get('position_par_rapport_au_sol') not in (None, '0', 0): continue
    for l in lines:
        pts = [(round((x - cx) / S, 2), round(-(y - cy) / S, 2)) for x, y, *_ in l]
        if len(pts) >= 2 and all(inD(px_ * S, -pz_ * S, 15) for px_, pz_ in pts): roadlist.append(dict(w=float(p.get('largeur_de_chaussee') or 5.0), n=p.get('nature'), pts=pts, s=street(p.get('nom_voie_ban_gauche') or p.get('nom_voie_ban_droite') or p.get('nom_collaboratif_gauche') or p.get('nom_collaboratif_droite') or '')))
print('roads kept', len(roadlist), 'named', sum(1 for r in roadlist if r['s'] >= 0), 'streets', len(streets), 'addresses', len(addr), 'osm names used', sum(1 for k in sidx if k in osmname)); assert len(streets) < 4096
KC = np.array([-203.02 + OX, 181.54 + OY]) if not DIST else np.array([1e6, 1e6]); KQ = min(range(len(B)), key=lambda i: np.hypot(*(np.array(B[i]['rings'][0]).mean(0) - KC))) if B else 0; kc = np.array(B[KQ]['rings'][0]).mean(0) if B else np.zeros(2)      # no building at all (Jarre): the kiosk is dropped for a district anyway
print('kiosque', KQ, kc)
head = dict(cu=16, box=[round(DATA[0] / S, 2), round(-DATA[3] / S, 2), round(DATA[2] / S, 2), round(-DATA[1] / S, 2)], box2=([round(AXS[0][0] / S, 2), round(-AXS[0][3] / S, 2), round(AXS[0][2] / S, 2), round(-AXS[0][1] / S, 2)] if AXS else None), boxes=[[round(AX[0] / S, 2), round(-AX[3] / S, 2), round(AX[2] / S, 2), round(-AX[1] / S, 2)] for AX in AXS], kiosque=dict(i=KQ, x=round(float(kc[0]) / S, 3), z=round(float(-kc[1]) / S, 3)), roads=roadlist, name=meta["address"] if DIST else "Marseille global", office=[round(OX / S, 3), round(-OY / S, 3)], address=meta['address'], lonlat=meta['lonlat'], S=S, n=N, cs=CS, half=HALF, alt0=alt0, zmin=zmin, ctx=dict(n=400, cs=CTXH / 200, half=CTXH, zmin=czmin), streets=streets,
            sun=dict(az=float(AZ), el=float(EL)), spawn=[round(sx / S, 3), round(-sy / S, 3)], buildings=bmeta, air=[G(g) for g in air], car=[G(g) for g in car], index=[])
if DIST: head.pop('kiosque'); head['district'] = DIST
blobs.append(('addr', np.array(addr, '<i2').tobytes())); off = 0
for k, v in blobs: head['index'].append([k, off, len(v)]); off += len(v); print(k, len(v))
hj = json.dumps(head, separators=(',', ':')).encode(); raw = struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs)
gz = gzip.compress(raw, 9, mtime=0); open(dest, 'wb').write(gz); print('pack', len(raw), 'gz', len(gz))
# ---- debug map
im = gimg.copy().resize((3200, 3200)); dr = ImageDraw.Draw(im); s = 1600 / HALF; P = lambda x, y: ((x + HALF) * s, (HALF - y) * s)
for nme, gs, col in (('a', air, (255, 120, 0)), ('c', car, (0, 255, 255))):
    prev = (sx, sy)
    for i, g in enumerate(gs):
        dr.line([P(*prev), P(g['x'], g['y'])], fill=col, width=2); px, py = -g['dy'] * 1.8, g['dx'] * 1.8
        dr.line([P(g['x'] - px, g['y'] - py), P(g['x'] + px, g['y'] + py)], fill=(255, 255, 255), width=4); dr.text(P(g['x'] + 2, g['y'] + 2), nme + str(i + 1), fill=col); prev = (g['x'], g['y'])
dr.ellipse([P(sx - 2, sy + 2), P(sx + 2, sy - 2)], outline=(255, 0, 0), width=3)
for t in trees: dr.ellipse([P(t[0] - t[4], t[1] + t[4]), P(t[0] + t[4], t[1] - t[4])], outline=(60, 255, 60))
im.resize((1600, 1600)).save(out + '/course.jpg', quality=85)
