"""Café terraces and market stalls of Marseille global (4 December 2026), from OpenStreetMap and the level's own packs.
   .venv/bin/python -I tools/pipeline/terrasses/mkterrasses.py <repo> <out terrasses.json> <venues.json> [<marches.json>]
   venues.json: the Overpass answer (`out tags center`) over 43.236–43.327 N, 5.342–5.404 E to
     nwr["outdoor_seating"="yes"]; nwr["leisure"="outdoor_seating"]; nwr["amenity"~"^(cafe|bar|pub|restaurant|ice_cream)$"];
   marches.json: nwr["amenity"="marketplace"]; out tags geom;   (OpenStreetMap, ODbL; neither file is kept in the repository)
   The packs give what the player sees: the ground layers (roadmask: R the asphalt, B the paved public space, pavements included), the
   buildings (ids on the 1.5 m grid, outlines in `buildings` + `coords`) and the restaurants the delivery mode knows (`head.restos`).
   levels/global/trafic.json gives the pedestrian areas (`ped`) and the walkers' lines (`walk`).
   Tier A: a venue OpenStreetMap tags with outdoor seating (outdoor_seating=yes|sidewalk|street…, or leisure=outdoor_seating).
   Tier B (a guess, TERR.guess in the engine): a café, bar, pub, restaurant or ice-cream shop (OSM, or head.restos) within 6 m of a
   pedestrian area or whose wall faces paved ground at least 4 m deep.
   A venue is snapped to the nearest wall within 12 m that looks onto public paved ground; its terrace is a patch along that wall,
   one to three rows of tables (by the depth of free ground: 4.2 m for two, 7 m for three) every 1.8–2.2 m over 4 to 12 m, 2 to 12 tables. A leisure=outdoor_seating element is the terrace itself:
   its patch is laid round its own centre, turned as the nearest wall. Every table's footprint (1.7 × 0.9 m, the table and its chairs)
   is checked every 25 cm: inside a district's box, on paved ground (B), not on asphalt (R), not in a building cell; its centre at least
   1.1 m (0.8 m + the table) from every line of the walk network, and 1.7 m from the tables of other terraces.
   Markets: stalls every 4 m along the place's long axis (the polygon's, or the longest clear line of paved ground through a node),
   one or two rows, by the same ground checks (their centre 1.4 m from the walkers' lines).
   Output, decimetres in the axes of the first district (x east, z south):
   { v: 1, src, t: [[x, z, heading of the wall's outward normal (degrees, atan2(nx, nz)), tier (0 A, 1 B), seed 0..255, [dx, dz, …]], …],
     m: [[key, x, z, heading of the long axis (degrees), [dx, dz, …]], …] }   tables and stalls relative to their terrace or market."""
import sys, os, re, json, gzip, struct, io, math, collections, zlib
import numpy as np
from scipy import ndimage
from PIL import Image
from pyproj import Transformer
REPO, OUT, OSMF = sys.argv[1], sys.argv[2], sys.argv[3]
MARF = sys.argv[4] if len(sys.argv) > 4 else None
T = Transformer.from_crs(4326, 2154, always_xy=True); E0, N0 = 893107.82, 6247205.64
def P(lon, lat): e, n = T.transform(lon, lat); return (e - E0, -(n - N0))

# ---- the districts (as tools/pipeline/trafic/mktrafic.py reads them)
js = open(os.path.join(REPO, 'game-src/20-districts.js'), encoding='utf8').read()
DIST = []
for m in re.finditer(r"\{ id: '([\w-]+)', off: \[([-\d.]+), ([-\d.]+)\], box: \[([^\]]+)\](?:, boxes: \[((?:\[[^\]]+\],? ?)+)\])?", js):
    boxes = [[float(v) * 4 for v in m.group(4).split(',')]]
    if m.group(5): boxes += [[float(v) * 4 for v in b.split(',')] for b in re.findall(r'\[([^\[\]]+)\]', m.group(5))]
    DIST.append(dict(id=m.group(1), boxes=boxes))
def pack(d):
    p = os.path.join(REPO, 'levels', d, 'city.pack')
    if os.path.exists(p): raw = gzip.decompress(open(p, 'rb').read())
    else:
        m = json.load(open(os.path.join(REPO, 'levels', d, 'city.pack.parts.json'))); raw = gzip.decompress(b''.join(open(os.path.join(REPO, 'levels', d, q['file']), 'rb').read() for q in m['parts']))
    hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4 + hl]); part = {k: raw[4 + hl + o:4 + hl + o + l] for k, o, l in h['index']}
    return h, part
KIND = {0: 'restaurant', 2: 'cafe', 3: 'bar', 4: 'pub', 5: 'ice_cream'}                  # head.restos kinds that may have a terrace
RESTOS = []
for D in DIST:
    h, part = pack(D['id']); off = (h.get('district') or {}).get('off') or [0, 0]
    if 'roadmask' not in part: D['skip'] = True; print('district', D['id'], 'no road mask: left out'); continue
    img = np.array(Image.open(io.BytesIO(part['roadmask'])).convert('RGB')); D['R'] = img[..., 0].copy(); D['B'] = img[..., 2].copy(); D['G'] = img[..., 1].copy(); del img
    n = h['n']; D['bld'] = np.frombuffer(part['ids'], '<u2').reshape(n, n) > 0
    D.update(offE=off[0], offN=off[1], half=h['half'], n=n, cs=h['cs'], P=D['R'].shape[0])
    # open public ground the mask does not paint (the cours Julien, la Plaine, forecourts): free cells of the 1.5 m grid, not water, joined to
    # the streets through an opening at least three cells wide; a courtyard closed by its buildings is not
    ix = np.clip(((np.arange(n) + 0.5) * D['P'] / n).astype(int), 0, D['P'] - 1); Rg = D['R'][np.ix_(ix, ix)] >= 100; Bg = D['B'][np.ix_(ix, ix)] >= 100; Gg = D['G'][np.ix_(ix, ix)] >= 100
    free = ~D['bld'] & ~Gg; core = ndimage.binary_erosion(free, np.ones((3, 3), bool)); lab, nl = ndimage.label(core)
    street = np.bincount(lab[(Rg | Bg) & core], minlength=nl + 1); street[0] = 0; keep = street >= 40
    D['open'] = ndimage.binary_dilation(keep[lab], np.ones((3, 3), bool)) & free; del Rg, Bg, Gg, lab, core
    co = np.frombuffer(part['coords'], '<i2').astype(float) / h['cu']; ci = 0; rings = []
    for b in h['buildings']:
        for ln in b[4]:
            r = co[ci:ci + ln * 2].reshape(-1, 2); ci += ln * 2
            rings.append(np.stack([r[:, 0] + off[0], -r[:, 1] - off[1]], 1))            # level metres, x east, z south
    D['rings'] = rings
    for x, z, k, name in h.get('restos') or []:
        if k in KIND: RESTOS.append((x + off[0], z - off[1], KIND[k]))
    del part; print('district', D['id'], 'mask', D['P'], 'grid', n, 'rings', len(rings), flush=True)
DIST = [D for D in DIST if not D.get('skip')]
def sample(xs, zs):
    """R, B (0..255), building (bool), outside every district (bool), the district's index, water (bool) and open public ground (bool) under points of the level (metres)"""
    xs = np.asarray(xs, float); zs = np.asarray(zs, float); R = np.zeros(xs.shape, np.uint8); B = np.zeros(xs.shape, np.uint8); bl = np.zeros(xs.shape, bool); out = np.ones(xs.shape, bool); di = np.full(xs.shape, -1); wat = np.zeros(xs.shape, bool); op = np.zeros(xs.shape, bool)
    for q, D in enumerate(DIST):
        inb = np.zeros(xs.shape, bool)
        for b in D['boxes']: inb |= (xs > b[0]) & (xs < b[2]) & (zs > b[1]) & (zs < b[3])
        inb &= out
        if not inb.any(): continue
        e = xs[inb] - D['offE']; nn = -zs[inb] - D['offN']; k = D['P'] / (2 * D['half'])
        c = np.clip(((e + D['half']) * k).astype(int), 0, D['P'] - 1); r = np.clip(((D['half'] - nn) * k).astype(int), 0, D['P'] - 1); R[inb] = D['R'][r, c]; B[inb] = D['B'][r, c]; wat[inb] = D['G'][r, c] >= 100
        c2 = np.clip(((e + D['half']) / D['cs']).astype(int), 0, D['n'] - 1); r2 = np.clip(((D['half'] - nn) / D['cs']).astype(int), 0, D['n'] - 1); bl[inb] = D['bld'][r2, c2]; op[inb] = D['open'][r2, c2]
        out[inb] = False; di[inb] = q
    return R, B, bl, out, di, wat, op
def good(xs, zs, strict=False):                                                        # public ground (paved in the mask, or open and joined to the streets), clear of asphalt, water and buildings
    R, B, bl, out, di, wat, op = sample(xs, zs); return (~out) & (~bl) & (R < 100) & (~wat) & ((B >= 100) if strict else ((B >= 100) | op))

# ---- the walkers' lines and the pedestrian areas
TR = json.load(open(os.path.join(REPO, 'levels/global/trafic.json')))
WC = 4.0; WH = collections.defaultdict(list)
for e in TR['walk']['e']:
    p = e[6]
    for k in range(0, len(p) - 2, 2):
        ax, az, bx, bz = p[k] / 10, p[k + 1] / 10, p[k + 2] / 10, p[k + 3] / 10; n = max(1, int(math.hypot(bx - ax, bz - az) / WC) + 1); seen = set()
        for s in range(n + 1):
            c = (int((ax + (bx - ax) * s / n) // WC), int((az + (bz - az) * s / n) // WC))
            if c not in seen: seen.add(c); WH[c].append((ax, az, bx, bz))
def seg_d(x, z, s):
    ax, az, bx, bz = s; ex, ez = bx - ax, bz - az; l2 = ex * ex + ez * ez or 1e-9; t = min(1, max(0, ((x - ax) * ex + (z - az) * ez) / l2)); return math.hypot(ax + ex * t - x, az + ez * t - z)
def walk_d(x, z):                                                                      # distance to the nearest walk line (up to 4 m; 9 beyond)
    cx, cz = int(x // WC), int(z // WC); best = 9.0
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for s in WH.get((cx + a, cz + b), ()):
                d = seg_d(x, z, s)
                if d < best: best = d
    return best
PED = [np.array(p, float).reshape(-1, 2) / 10 for p in TR['ped']]
PBOX = [(p[:, 0].min(), p[:, 1].min(), p[:, 0].max(), p[:, 1].max()) for p in PED]
def ped_d(x, z):                                                                       # 0 inside a pedestrian area, else the distance to the nearest one (99 beyond 6 m)
    best = 99.0
    for p, b in zip(PED, PBOX):
        if x < b[0] - 6 or x > b[2] + 6 or z < b[1] - 6 or z > b[3] + 6: continue
        ins = False; n = len(p)
        for i in range(n):
            a, c = p[i], p[(i + 1) % n]
            if (a[1] > z) != (c[1] > z) and x < a[0] + (z - a[1]) * (c[0] - a[0]) / (c[1] - a[1]): ins = not ins
            best = min(best, seg_d(x, z, (a[0], a[1], c[0], c[1])))
        if ins: return 0.0
    return best

# ---- the venues
els = json.load(open(OSMF, encoding='utf8'))['elements']
V = []; drop = collections.Counter()
for e in els:
    t = e.get('tags') or {}; lon = e.get('lon') or (e.get('center') or {}).get('lon'); lat = e.get('lat') or (e.get('center') or {}).get('lat')
    if lon is None: drop['no position'] += 1; continue
    os_ = t.get('outdoor_seating'); am = t.get('amenity'); own = t.get('leisure') == 'outdoor_seating'
    if os_ == 'no' and not own: drop['outdoor_seating=no'] += 1; continue
    if t.get('indoor') == 'yes' or (t.get('level') not in (None, '0', '0;1', '0;-1', '-1;0') and not own): drop['not on the ground floor'] += 1; continue
    A = own or os_ not in (None, 'no')
    if not A and am not in ('cafe', 'bar', 'pub', 'restaurant', 'ice_cream'): drop['other amenity, no seating tag'] += 1; continue
    x, z = P(lon, lat); V.append(dict(x=x, z=z, tier=0 if A else 1, own=own, kind=am or 'seating', id=e['id']))
nosm = len(V)
VH = collections.defaultdict(list)
for v in V: VH[(int(v['x'] // 10), int(v['z'] // 10))].append(v)
npk = 0
for x, z, kind in RESTOS:                                                               # the packs' own restaurants OSM no longer has (or has moved more than 8 m)
    cx, cz = int(x // 10), int(z // 10)
    if any(math.hypot(x - v['x'], z - v['z']) < 8 for a in (-1, 0, 1) for b in (-1, 0, 1) for v in VH.get((cx + a, cz + b), ())): continue
    v = dict(x=x, z=z, tier=1, own=False, kind=kind, id=0); V.append(v); VH[(cx, cz)].append(v); npk += 1
print('venues', len(V), 'from OSM', nosm, '(tier A', sum(1 for v in V if v['tier'] == 0), ') from the packs only', npk, 'left out before placing', dict(drop), flush=True)

# ---- the walls near the venues
EC = 12.0; near = set()
for v in V:
    cx, cz = int(v['x'] // EC), int(v['z'] // EC)
    for a in range(-3, 4):
        for b in range(-3, 4): near.add((cx + a, cz + b))
EH = collections.defaultdict(list)
for D in DIST:
    for r in D['rings']:
        n = len(r)
        if n < 3: continue
        for i in range(n):
            a, b = r[i], r[(i + 1) % n]; L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 1.2: continue
            c = (int((a[0] + b[0]) / 2 // EC), int((a[1] + b[1]) / 2 // EC))
            if c in near: EH[c].append((a[0], a[1], b[0], b[1]))
def wall_of(x, z, reach):
    """the nearest wall within reach that looks onto public paved ground: (distance, foot x, z, outward normal nx, nz, depth of paved ground m)"""
    cx, cz = int(x // EC), int(z // EC); k = int(reach // EC) + 2; cand = []
    for a in range(-k, k + 1):
        for b in range(-k, k + 1):
            for s in EH.get((cx + a, cz + b), ()):
                d = seg_d(x, z, s)
                if d <= reach: cand.append((d, s))
    cand.sort(key=lambda q: q[0])
    for strict, d, s in [(True, d, s) for d, s in cand[:14]] + [(False, d, s) for d, s in cand[:14]]:   # first the walls onto ground the mask paints
        ax, az, bx, bz = s; ex, ez = bx - ax, bz - az; L = math.hypot(ex, ez); tx, tz = ex / L, ez / L; t = min(L - 0.6, max(0.6, (x - ax) * tx + (z - az) * tz)); fx, fz = ax + tx * t, az + tz * t
        for nx, nz in ((-tz, tx), (tz, -tx)):
            ds = np.arange(0.5, 12.01, 0.5); g = good(fx + nx * ds, fz + nz * ds, strict)
            # the building grid overhangs a wall by up to a cell: the paved ground may start 2.5 m out
            first = np.argmax(g) if g.any() else -1
            if first < 0 or ds[first] > 2.6: continue
            run = 0
            for q in range(first, len(g)):
                if not g[q]: break
                run += 1
            if run * 0.5 >= (1.5 if strict else 5):
                if strict:                                                              # the depth goes on over open ground past the painted pavement (the cours Julien)
                    g2 = good(fx + nx * ds, fz + nz * ds); run = 0
                    for q in range(first, len(g2)):
                        if not g2[q]: break
                        run += 1
                return d, fx, fz, nx, nz, run * 0.5, ds[first]
    return None

FOOT = [(a, b) for a in np.arange(-0.85, 0.851, 0.2125) for b in np.arange(-0.45, 0.451, 0.225)]      # along the wall, across: every 21–23 cm
FA = np.array([f[0] for f in FOOT]); FB = np.array([f[1] for f in FOOT])
OCC = collections.defaultdict(list)
def occ_free(x, z, r):
    cx, cz = int(x // 3), int(z // 3)
    return not any(math.hypot(x - p[0], z - p[1]) < r for a in (-1, 0, 1) for b in (-1, 0, 1) for p in OCC.get((cx + a, cz + b), ()))
def table_ok(x, z, tx, tz, nx, nz, wd=1.1):
    if not good(x + tx * FA + nx * FB, z + tz * FA + nz * FB).all(): return False
    return walk_d(x, z) >= wd and occ_free(x, z, 1.7)
TERR = []; why = collections.Counter()
V.sort(key=lambda v: (v['tier'], v['id']))
for v in V:
    seed = zlib.crc32(('%d:%.0f:%.0f' % (v['id'], v['x'], v['z'])).encode()) & 0xffffffff; rnd = lambda k: ((seed >> k) & 255) / 255
    R_, B_, bl_, out_, di_, w_, o_ = sample([v['x']], [v['z']])
    if out_[0]: why['outside the districts'] += 1; continue
    w = wall_of(v['x'], v['z'], 30 if v['own'] else 12)
    if not w:
        why['no wall within 12 m facing paved ground' if not v['own'] else 'seating area: no wall within 30 m'] += 1; continue
    d, fx, fz, nx, nz, depth, first = w; tx, tz = -nz, nx
    pd = ped_d(fx + nx * 2, fz + nz * 2)
    if v['tier'] == 1 and not (pd <= 6 or depth >= 4): why['tier B: paved ground under 4 m deep and no pedestrian area'] += 1; continue
    step = 1.8 + 0.4 * rnd(0); length = (6 + 6 * rnd(8)) if v['tier'] == 0 else (4 + 5 * rnd(8)); ncol = max(2, min(6, int(length / step) + 1)); rows = 1 + (depth >= 4.2) + (depth >= 7 and (pd == 0 or v['tier'] == 0))
    best = None
    if v['own']: cx0, cz0 = v['x'], v['z']; starts = [-(rows - 1) * 0.95]                # the mapped terrace: round its own centre
    else: cx0, cz0 = fx, fz; starts = [s for s in np.arange(max(0.75, first), 3.01, 0.25)]
    for s0 in starts:
        tabs = []
        for r in range(rows):
            for c in range(ncol):
                a = (c - (ncol - 1) / 2) * step; b = s0 + r * 1.9; x = cx0 + tx * a + nx * b; z = cz0 + tz * a + nz * b
                if table_ok(x, z, tx, tz, nx, nz): tabs.append((x, z))
        if best is None or len(tabs) > len(best): best = tabs
        if len(tabs) >= ncol * rows: break
    tabs = (best or [])[:12]
    if len(tabs) < 2: why['fewer than 2 tables fit (narrow pavement, walkers\' line, asphalt, another terrace)'] += 1; continue
    for x, z in tabs: OCC[(int(x // 3), int(z // 3))].append((x, z))
    TERR.append(dict(x=cx0, z=cz0, yaw=math.degrees(math.atan2(nx, nz)), tier=v['tier'], seed=seed & 255, tabs=tabs, d=int(di_[0])))

# ---- the markets
MARCHES = {  # OSM id -> key of TERR_MARCHES in game-src/59-terrasses-marches.js (days and hours are there)
    2374687432: 'poissons', 4862702723: 'plaine', 1193928874: 'castellane-impair', 1193945453: 'castellane-pair', 503091186: 'capucins', 10870157783: 'fleurs',
    2374687436: 'pointe-rouge', 2395151722: 'sebastopol', 2374687428: 'joseph-etienne', 2374687431: 'stalingrad' }
MK = []; MAXS = {'poissons': 14}                                                          # the fish market is a dozen stalls on the quai des Belges, not the whole quay
SF = [(a, b) for a in np.arange(-1.5, 1.501, 0.25) for b in np.arange(-1.0, 1.001, 0.25)]; SA = np.array([f[0] for f in SF]); SB = np.array([f[1] for f in SF])
def stall_ok(x, z, tx, tz, nx, nz):
    return bool(good(x + tx * SA + nx * SB, z + tz * SA + nz * SB).all()) and walk_d(x, z) >= 1.4 and occ_free(x, z, 3.0)
if MARF:
    for e in json.load(open(MARF, encoding='utf8'))['elements']:
        key = MARCHES.get(e['id'])
        if not key: continue
        c0 = P(e['lon'], e['lat']) if e['type'] == 'node' else None
        if e['type'] == 'way':
            pts = np.array([P(g['lon'], g['lat']) for g in e['geometry']]); c = pts.mean(0); u, s, vt = np.linalg.svd(pts - c); ax = vt[0]; pr = (pts - c) @ ax; half = (pr.max() - pr.min()) / 2; c = c + ax * (pr.max() + pr.min()) / 2
            pw = (pts - c) @ np.array([-ax[1], ax[0]]); wide = (pw.max() - pw.min()) / 2
        else:
            c = np.array(P(e['lon'], e['lat'])); best = None                            # a node: the longest clear line of paved ground through it
            for deg in range(0, 180, 10):
                a = np.array([math.sin(math.radians(deg)), math.cos(math.radians(deg))]); ext = []
                for sgn in (1, -1):
                    ds = np.arange(0, 70.01, 1.0); g = good(c[0] + sgn * a[0] * ds, c[1] + sgn * a[1] * ds); g[:4] = True; k = int(np.argmin(g)) if not g.all() else len(g); ext.append(k * 1.0)
                if best is None or sum(ext) > best[0]: best = (sum(ext), a, ext)
            ax = best[1]; c = c + ax * (best[2][0] - best[2][1]) / 2; half = min(60, best[0] / 2); wide = 6
        tx, tz = ax; nx, nz = -tz, tx; rows = [-3.2, 3.2] if wide < 9 else [-9.6, -3.2, 3.2, 9.6]; st = []
        for b in rows:
            for a in np.arange(-half + 2, half - 1.99, 4.0):
                x = c[0] + tx * a + nx * b; z = c[1] + tz * a + nz * b
                if stall_ok(x, z, tx, tz, nx, nz): st.append((x, z))
        if key in MAXS and len(st) > MAXS[key]: q0 = c0 or c; st.sort(key=lambda q: math.hypot(q[0] - q0[0], q[1] - q0[1])); st = sorted(st[:MAXS[key]]); c = np.array(st).mean(0)
        for x, z in st: OCC[(int(x // 3), int(z // 3))].append((x, z))
        print('market', key, 'axis %.0f m' % (2 * half), 'stalls', len(st), flush=True)
        if len(st) >= 3: MK.append([key, int(round(c[0] * 10)), int(round(c[1] * 10)), int(round(math.degrees(math.atan2(tx, tz)))), [int(round(q)) for x, z in st for q in ((x - c[0]) * 10, (z - c[1]) * 10)]])

# ---- write, count
out = dict(v=1, src='Terrasses et marchés : © les contributeurs d’OpenStreetMap (ODbL), lieux avec outdoor_seating, cafés, bars, restaurants, amenity=marketplace ; sol, murs et restaurants des packs du niveau (IGN, OpenStreetMap). tools/pipeline/terrasses/mkterrasses.py',
           t=[[int(round(t['x'] * 10)), int(round(t['z'] * 10)), int(round(t['yaw'])), t['tier'], t['seed'], [int(round(q)) for x, z in t['tabs'] for q in ((x - t['x']) * 10, (z - t['z']) * 10)]] for t in TERR], m=MK)
json.dump(out, open(OUT, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
cnt = collections.defaultdict(lambda: [0, 0, 0, 0])
for t in TERR: c = cnt[DIST[t['d']]['id']]; c[t['tier']] += 1; c[2 + t['tier']] += len(t['tabs'])
print('district            terraces A   B   tables A    B')
for D in DIST:
    c = cnt.get(D['id'])
    if c: print('%-20s %8d %4d %9d %5d' % (D['id'], c[0], c[1], c[2], c[3]))
print('terraces', len(TERR), 'tier A', sum(1 for t in TERR if t['tier'] == 0), 'tier B', sum(1 for t in TERR if t['tier'] == 1), 'tables', sum(len(t['tabs']) for t in TERR), 'markets', len(MK), 'stalls', sum(len(m[4]) // 2 for m in MK))
print('venues dropped:'); [print('  %5d  %s' % (n, k)) for k, n in why.most_common()]
print(OUT, os.path.getsize(OUT), 'bytes')
