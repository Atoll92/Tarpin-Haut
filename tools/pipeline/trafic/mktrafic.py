"""Streets for the cars and pavements for the walkers of Marseille global (3 December 2026), from OpenStreetMap and the level's own packs.
   .venv/bin/python -I tools/pipeline/trafic/mktrafic.py <repo> <out trafic.json> <osm.json> [<osm.json> ...]
   The OSM files are Overpass answers (`out body geom`) over the level: ways with highway, area:highway, place=square, railway=platform;
   nodes highway=crossing|traffic_signals|stop|give_way. Several files (bands of the box) are merged.
   The packs give what the player sees: the ground layers (roadmask: R the asphalt drawn from OSM, B the paved public space) and the
   buildings (ids). The cars' streets are the ways open to cars, with their direction, lanes, speed and the width of asphalt the ground
   shows; the walkers' network is drawn on that ground: a line along each kerb, 1.1 m past the asphalt and clear of the walls, OSM's
   footways and pedestrian streets where they are not asphalt, paths across the pedestrian squares, and the crossings (OSM's, or at the
   junctions), the only lines of it that run over asphalt.
   Output, metres in the axes of the first district (x east, z south), rounded to the decimetre and stored as integers of decimetres:
   car: {n: [x, z, r, sig] a node (r: junction radius dm, sig 1 when traffic lights hold it),
         e: [a, b, dir (1 a->b, 2 b->a, 3 both), rank, vmax dm/s, hw dm, lanes a->b, lanes b->a, [x, z, ...], [crossing s dm, ...], stop]}
   walk: {n: [x, z], e: [a, b, kind (0 pavement or square, 1 crossing), car edge or -1, s on it dm, room dm, [x, z, ...]]}
   ped: pedestrian areas [[x, z, ...]] (for the tests), cross: OSM crossings [x, z, ...] (for the tests)."""
import sys, os, re, json, glob, gzip, struct, io, math, random, collections
import numpy as np
from PIL import Image
from pyproj import Transformer
random.seed(7)
REPO, OUT, OSMF = sys.argv[1], sys.argv[2], sys.argv[3:]
T = Transformer.from_crs(4326, 2154, always_xy=True); E0, N0 = 893107.82, 6247205.64
def P(lon, lat): e, n = T.transform(lon, lat); return (e - E0, -(n - N0))

# ---- the districts, their rectangles (metres) and their rasters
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
for D in DIST:
    h, part = pack(D['id']); off = (h.get('district') or {}).get('off') or [0, 0]
    img = np.array(Image.open(io.BytesIO(part['roadmask'])).convert('RGB')); D['R'] = img[..., 0].copy(); D['B'] = img[..., 2].copy(); del img
    n = h['n']; D['bld'] = np.frombuffer(part['ids'], '<u2').reshape(n, n) > 0
    D.update(offE=off[0], offN=off[1], half=h['half'], n=n, cs=h['cs'], P=D['R'].shape[0]); del part
    print('district', D['id'], 'mask', D['P'], 'grid', n, D['cs'], flush=True)
def sample(xs, zs):
    """R, B (0..255) and building (bool) under points of the level (metres); outside every district: 0, 0, False, and out=True"""
    xs = np.asarray(xs, float); zs = np.asarray(zs, float); R = np.zeros(xs.shape, np.uint8); B = np.zeros(xs.shape, np.uint8); bl = np.zeros(xs.shape, bool); out = np.ones(xs.shape, bool)
    for D in DIST:
        inb = np.zeros(xs.shape, bool)
        for b in D['boxes']: inb |= (xs > b[0]) & (xs < b[2]) & (zs > b[1]) & (zs < b[3])
        inb &= out
        if not inb.any(): continue
        e = xs[inb] - D['offE']; nn = -zs[inb] - D['offN']; k = D['P'] / (2 * D['half'])
        c = np.clip(((e + D['half']) * k).astype(int), 0, D['P'] - 1); r = np.clip(((D['half'] - nn) * k).astype(int), 0, D['P'] - 1); R[inb] = D['R'][r, c]; B[inb] = D['B'][r, c]
        c2 = np.clip(((e + D['half']) / D['cs']).astype(int), 0, D['n'] - 1); r2 = np.clip(((D['half'] - nn) / D['cs']).astype(int), 0, D['n'] - 1); bl[inb] = D['bld'][r2, c2]
        out[inb] = False
    return R, B, bl, out

# ---- OpenStreetMap
ways, nodes = {}, {}
for f in OSMF:
    for e in json.load(open(f, encoding='utf8'))['elements']:
        if e['type'] == 'way' and 'geometry' in e: ways[e['id']] = e
        elif e['type'] == 'node': nodes[e['id']] = e
XY = {}
for w in ways.values():
    for i, g in zip(w['nodes'], w['geometry']):
        if g and i not in XY: XY[i] = P(g['lon'], g['lat'])
for i, e in nodes.items():
    if i not in XY: XY[i] = P(e['lon'], e['lat'])
print('osm ways', len(ways), 'tagged nodes', len(nodes), flush=True)
CAR = {'motorway': 6, 'trunk': 6, 'primary': 5, 'secondary': 4, 'tertiary': 3, 'unclassified': 2, 'residential': 2, 'living_street': 1, 'service': 0,
       'motorway_link': 5, 'trunk_link': 5, 'primary_link': 4, 'secondary_link': 3, 'tertiary_link': 2}
VDEF = {6: 70, 5: 50, 4: 45, 3: 40, 2: 30, 1: 20, 0: 15}                            # km/h when OSM gives none
NOACC = {'no', 'private', 'permit', 'customers', 'delivery', 'agricultural', 'forestry', 'emergency', 'military', 'restricted'}
def flat_ok(t): return not (t.get('bridge') not in (None, 'no') or t.get('tunnel') not in (None, 'no') or t.get('covered') == 'yes' or t.get('indoor') == 'yes' or (t.get('layer') not in (None, '0') and not t.get('layer', '').startswith('-')))
def car_ok(t):
    h = t.get('highway')
    if h not in CAR or t.get('area') == 'yes' or not flat_ok(t): return False
    mv = t.get('motor_vehicle') or t.get('motorcar') or t.get('vehicle')
    if mv in NOACC or (t.get('access') in NOACC and mv not in ('yes', 'designated', 'destination', 'permissive')): return False
    if h == 'service' and t.get('service') in ('driveway', 'parking_aisle', 'drive-through', 'emergency_access'): return False
    return True
cw = {i: w for i, w in ways.items() if car_ok(w.get('tags', {}))}
use = collections.Counter(n for w in cw.values() for n in set(w['nodes']))
def num(v, d):
    try: return float(str(v).split(';')[0].split()[0])
    except Exception: return d
# edges cut at junctions (a node shared by two ways or more) and at ends
E = []
for wid, w in cw.items():
    t = w['tags']; h = t['highway']; nd = w['nodes']; ow = t.get('oneway'); rb = t.get('junction') in ('roundabout', 'circular')
    d = 1 if (ow in ('yes', 'true', '1') or rb or h == 'motorway' or (h.endswith('_link') and ow != 'no' and h.startswith('motorway'))) else 2 if ow == '-1' else 3
    rank = CAR[h] + (5 if rb else 0); vmax = num(t.get('maxspeed'), VDEF[CAR[h]]) if str(t.get('maxspeed', '')).strip()[:1].isdigit() else VDEF[CAR[h]]
    lanes = int(num(t.get('lanes'), 0)); lf = int(num(t.get('lanes:forward'), 0)); lb = int(num(t.get('lanes:backward'), 0))
    if d == 3: lf = lf or max(1, lanes // 2); lb = lb or max(1, lanes - lanes // 2 if lanes else 1)
    else: lf = lb = lanes or (2 if CAR[h] >= 4 else 1)
    cut = [0] + [k for k in range(1, len(nd) - 1) if use[nd[k]] > 1] + [len(nd) - 1]
    for a, b in zip(cut[:-1], cut[1:]):
        ids = nd[a:b + 1]
        if len(set(ids)) < 2: continue
        E.append(dict(w=wid, ids=ids, dir=d, rank=rank, vmax=vmax, lf=lf, lb=lb, h=h, rb=rb, name=t.get('name', '')))
def _through_building(e):                                                         # a street under a building (a passage OSM does not tag): no car drawn through a wall
    pts = [XY[i] for i in e['ids']]; rs = [(a[0] + (b[0] - a[0]) * t / max(1, int(math.dist(a, b))), a[1] + (b[1] - a[1]) * t / max(1, int(math.dist(a, b)))) for a, b in zip(pts[:-1], pts[1:]) for t in range(max(1, int(math.dist(a, b))) + 1)]
    R_, B_, bl, out = sample(np.array([q[0] for q in rs]), np.array([q[1] for q in rs]))
    return bool((bl[1:] & bl[:-1]).any())
nb = len(E); E = [e for e in E if not _through_building(e)]
print('car edges', nb, 'under a building', nb - len(E), flush=True)
# the network where every car can always drive on: the largest strongly connected part (no dead end without a way out)
adj = collections.defaultdict(list); radj = collections.defaultdict(list)
for k, e in enumerate(E):
    a, b = e['ids'][0], e['ids'][-1]
    if e['dir'] & 1: adj[a].append(b); radj[b].append(a)
    if e['dir'] & 2: adj[b].append(a); radj[a].append(b)
def scc():
    seen, order = set(), []
    for s in list(adj.keys()):
        if s in seen: continue
        st = [(s, iter(adj[s]))]; seen.add(s)
        while st:
            v, it = st[-1]
            nxt = next(it, None)
            if nxt is None: order.append(v); st.pop()
            elif nxt not in seen: seen.add(nxt); st.append((nxt, iter(adj[nxt])))
    comp, best = {}, None
    for s in reversed(order):
        if s in comp: continue
        stack = [s]; comp[s] = s; members = [s]
        while stack:
            v = stack.pop()
            for u in radj[v]:
                if u not in comp: comp[u] = s; stack.append(u); members.append(u)
        if best is None or len(members) > len(best): best = members
    return set(best)
core = scc(); E = [e for e in E if e['ids'][0] in core and e['ids'][-1] in core]
# a two-way edge whose one direction leaves the core is impossible here (both ends are in it): kept as it is
print('core nodes', len(core), 'edges', len(E), flush=True)

def resample(pts, step):
    out = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        L = math.dist(a, b); k = max(1, int(round(L / step)))
        for i in range(1, k + 1): out.append((a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k))
    return out
def simp(pts, tol=0.3):
    if len(pts) < 3: return list(pts)
    a, b = pts[0], pts[-1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1e-9; best, bi = 0, 0
    for i in range(1, len(pts) - 1):
        hh = abs((pts[i][0] - a[0]) * dz - (pts[i][1] - a[1]) * dx) / L
        if hh > best: best, bi = hh, i
    return simp(pts[:bi + 1], tol)[:-1] + simp(pts[bi:], tol) if best > tol else [a, b]
def normals(pts):
    p = np.array(pts, float); t = np.gradient(p, axis=0) if len(p) > 2 else np.repeat((p[1:] - p[:1]), len(p), 0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    return p, np.stack([-t[:, 1], t[:, 0]], 1), t                                       # normal: to the right of the way's direction (x east, z south)
OFFS = np.arange(0.2, 16.01, 0.4)
def kerb(p, nrm, side, start=0.2):
    """for each point, the distance along side*normal at which the asphalt ends (nan: no asphalt here, or it does not end within 16 m)"""
    q = p[:, None, :] + side * nrm[:, None, :] * OFFS[None, :, None]; R, B, bl, out = sample(q[..., 0].ravel(), q[..., 1].ravel()); R = R.reshape(q.shape[:2]); out = out.reshape(q.shape[:2])
    on = R >= 100; res = np.full(len(p), np.nan)
    for i in range(len(p)):
        if out[i, 0] or not on[i, 0]: continue
        k = np.argmin(on[i]) if not on[i].all() else -1
        if k > 0: res[i] = OFFS[k]
    return res
# ---- widths of asphalt, the ground's own
for e in E:
    pts = [XY[i] for i in e['ids']]; e['len'] = sum(math.dist(a, b) for a, b in zip(pts[:-1], pts[1:])); e['pts'] = simp(pts, 0.3)
    rs = resample(pts, 3.0); p, nrm, _ = normals(rs); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    mid = (s > 8) & (s < s[-1] - 8)
    if mid.sum() < 1: mid = np.ones(len(p), bool)
    l = kerb(p[mid], nrm[mid], -1); r = kerb(p[mid], nrm[mid], 1); m = np.fmin(l, r); m = m[np.isfinite(m)]
    lanes = e['lf'] + (e['lb'] if e['dir'] == 3 else 0)
    e['hw'] = float(np.clip(np.median(m), 1.5, 12)) if len(m) >= max(1, mid.sum() * 0.3) else float(np.clip(lanes * 1.65 + (0.5 if e['dir'] == 3 else 0), 2.0, 9))
    e['masked'] = len(m) > 0
    if e['dir'] == 3: cap = max(1, int(e['hw'] / 2.9)); e['lf'] = min(e['lf'], cap); e['lb'] = min(e['lb'], cap)
    else: cap = max(1, int(2 * e['hw'] / 2.9)); e['lf'] = e['lb'] = min(e['lf'], cap)
# ---- nodes: junction radius, traffic lights, stop and give way, crossings on the edges
nid = {}; NODES = []
def node(i):
    if i not in nid: nid[i] = len(NODES); NODES.append(dict(id=i, xy=XY[i], edges=[], sig=0))
    return nid[i]
for k, e in enumerate(E): e['a'] = node(e['ids'][0]); e['b'] = node(e['ids'][-1]); NODES[e['a']]['edges'].append(k); NODES[e['b']]['edges'].append(k)
for N in NODES: N['r'] = float(np.clip(max(E[k]['hw'] for k in N['edges']) + 1.5, 3, 12)) if len(N['edges']) >= 3 else 2.0
sigs = [XY[i] for i, n in nodes.items() if n.get('tags', {}).get('highway') == 'traffic_signals' or (n.get('tags', {}).get('highway') == 'crossing' and 'traffic_signals' in n.get('tags', {}).get('crossing', ''))]
stops = {i: n['tags']['highway'] for i, n in nodes.items() if n.get('tags', {}).get('highway') in ('stop', 'give_way')}
crossn = {i for i, n in nodes.items() if n.get('tags', {}).get('highway') == 'crossing' and n['tags'].get('crossing') != 'no'}
SG = collections.defaultdict(list)
for x, z in sigs: SG[(int(x // 30), int(z // 30))].append((x, z))
for N in NODES:
    if len(N['edges']) < 3: continue
    x, z = N['xy']
    if any(math.hypot(x - a, z - b) < N['r'] + 14 for dx in (-1, 0, 1) for dz in (-1, 0, 1) for a, b in SG.get((int(x // 30) + dx, int(z // 30) + dz), [])): N['sig'] = 1
for e in E:
    cum = [0.0]
    for a, b in zip(e['ids'][:-1], e['ids'][1:]): cum.append(cum[-1] + math.dist(XY[a], XY[b]))
    e['cross'] = [cum[k] for k, i in enumerate(e['ids']) if i in crossn and 3 < cum[k] < e['len'] - 3]
    e['stop'] = 0                                                                        # bit 1: stop or give way before b (travelling a->b), bit 2: before a
    for k, i in enumerate(e['ids']):
        if i in stops and len(e['ids']) > 1: e['stop'] |= 1 if cum[k] > e['len'] / 2 else 2
print('junctions', sum(1 for N in NODES if len(N['edges']) >= 3), 'with lights', sum(N['sig'] for N in NODES), 'crossings on car edges', sum(len(e['cross']) for e in E), flush=True)

# ---- the walkers' lines
LINES = []                                                                              # dict(p=[(x, z)...], kind 0/1, car=-1, s=0, room)
def runs(pts, ok):
    out, cur = [], []
    for p, o in zip(pts, ok):
        if o: cur.append(p)
        else:
            if len(cur) >= 3: out.append(cur)
            cur = []
    if len(cur) >= 3: out.append(cur)
    return out
def valid(xs, zs, asphalt_ok=False):
    R, B, bl, out = sample(xs, zs); ok = ~bl & ~out
    return ok if asphalt_ok else ok & (R < 100)
def clear(xs, zs):
    """metres to a wall or asphalt round each point, up to 1.2 (eight directions, 0.3 m steps)"""
    xs = np.asarray(xs); zs = np.asarray(zs); room = np.full(len(xs), 1.2)
    for d in (0.3, 0.6, 0.9, 1.2):
        for ux, uz in ((1, 0), (-1, 0), (0, 1), (0, -1), (0.707, 0.707), (-0.707, 0.707), (0.707, -0.707), (-0.707, -0.707)):
            R, B, bl, out = sample(xs + ux * d, zs + uz * d); bad = bl | (R >= 100) | out; room = np.where(bad & (room > d - 0.3), np.minimum(room, d - 0.3), room)
    return room
# 1. along the kerbs of the car edges, both sides
for k, e in enumerate(E):
    rs = resample([XY[i] for i in e['ids']], 2.0)
    if len(rs) < 3: continue
    p, nrm, _ = normals(rs)
    for side in (-1, 1):
        kb = kerb(p, nrm, side); o = kb + 1.1
        if np.isfinite(o).sum() < 3: continue
        o2 = o.copy()
        for i in range(len(o)):                                                        # a running median: no zigzag where the kerb is ragged
            w = o[max(0, i - 2):i + 3]; w = w[np.isfinite(w)]; o2[i] = np.median(w) if len(w) and np.isfinite(o[i]) else np.nan
        q = p + side * nrm * np.nan_to_num(o2)[:, None]; ok = np.isfinite(o2) & valid(q[:, 0], q[:, 1])
        q2 = p + side * nrm * np.nan_to_num(o2 - 0.5)[:, None]; ok2 = np.isfinite(o2) & ~ok & valid(q2[:, 0], q2[:, 1])       # a narrow pavement: half a metre nearer the kerb
        q[ok2] = q2[ok2]; ok |= ok2
        for r in runs([tuple(v) for v in q], ok): LINES.append(dict(p=r, kind=0, car=-1, s=0, src='kerb'))
nk = len(LINES); print('kerb lines', nk, flush=True)
# 2. OSM's footways, pedestrian streets, paths and steps (a crossing way may run over asphalt)
WALKW = {'pedestrian', 'footway', 'path', 'steps', 'living_street', 'track', 'bridleway'}
ped_polys = []
for w in ways.values():
    t = w.get('tags', {}); h = t.get('highway')
    closed = w['nodes'][0] == w['nodes'][-1] and len(w['nodes']) >= 4
    if closed and (t.get('place') == 'square' or t.get('area:highway') in ('pedestrian', 'footway', 'yes') or (h in ('pedestrian', 'footway') and t.get('area') == 'yes')):
        ped_polys.append([XY[i] for i in w['nodes']]); continue
    if h == 'cycleway' and t.get('foot') in ('yes', 'designated'): h = 'footway'
    if h not in WALKW or t.get('area') == 'yes' or not flat_ok(t) or t.get('access') in NOACC or t.get('foot') in ('no', 'private'): continue
    if h == 'living_street' and w['id'] in cw: continue                                  # a street of the cars: walkers on its pavements
    pts = resample([XY[i] for i in w['nodes']], 1.5); xs = np.array([p[0] for p in pts]); zs = np.array([p[1] for p in pts])
    cr = t.get('footway') == 'crossing' or t.get('path') == 'crossing'
    ok = valid(xs, zs, asphalt_ok=cr)
    for r in runs(pts, ok): LINES.append(dict(p=r, kind=1 if cr else 0, car=-1, s=0, src='osm'))
print('osm walk lines', len(LINES) - nk, 'pedestrian areas', len(ped_polys), flush=True)
# 3. paths across the pedestrian areas: a loose lattice inside, joined by straight lines
def inpoly(xs, zs, poly):
    P_ = np.array(poly); x0, z0 = P_[:-1, 0], P_[:-1, 1]; x1, z1 = P_[1:, 0], P_[1:, 1]; ins = np.zeros(len(xs), bool)
    for a, b, c, d in zip(x0, z0, x1, z1):
        m = (b > zs) != (d > zs); xc = (c - a) * (zs - b) / ((d - b) if d != b else 1e-9) + a; ins ^= m & (xs < xc)
    return ins
na = len(LINES)
for poly in ped_polys:
    P_ = np.array(poly); x0, z0 = P_.min(0); x1, z1 = P_.max(0); area = abs(np.sum(P_[:-1, 0] * P_[1:, 1] - P_[1:, 0] * P_[:-1, 1])) / 2
    if area < 150: continue
    gx, gz = np.meshgrid(np.arange(x0 + 3, x1, 7.0), np.arange(z0 + 3, z1, 7.0)); gx = gx.ravel() + np.random.uniform(-2, 2, gx.size); gz = gz.ravel() + np.random.uniform(-2, 2, gz.size)
    m = inpoly(gx, gz, poly) & valid(gx, gz); pts = list(zip(gx[m], gz[m]))
    if len(pts) < 2: continue
    want = int(min(40, max(2, len(pts) * 0.35))); tries = 0; made = 0
    while made < want and tries < want * 12:
        tries += 1; a, b = random.sample(pts, 2); L = math.dist(a, b)
        if L < 10 or L > 40: continue
        line = resample([a, b], 1.0); xs = np.array([q[0] for q in line]); zs = np.array([q[1] for q in line])
        if (inpoly(xs, zs, poly) & valid(xs, zs)).all(): LINES.append(dict(p=line, kind=0, car=-1, s=0, src='area')); made += 1
print('lines across squares', len(LINES) - na, flush=True)
# 4. crossings: OSM's on the car edges (unless a crossing way draws it already), else one across each street at a junction
crossway_nodes = {i for w in ways.values() if w.get('tags', {}).get('footway') == 'crossing' for i in w['nodes']}
nc = len(LINES)
def crossing(k, s):
    e = E[k]; pts = [XY[i] for i in e['ids']]; cum = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(pts[:-1], pts[1:])])])
    j = int(np.clip(np.searchsorted(cum, s) - 1, 0, len(pts) - 2)); a, b = np.array(pts[j]), np.array(pts[j + 1]); f = (s - cum[j]) / max(1e-6, cum[j + 1] - cum[j]); c = a + (b - a) * f
    t = (b - a) / (np.linalg.norm(b - a) + 1e-9); nrm = np.array([-t[1], t[0]])
    l = kerb(c[None], nrm[None], -1)[0]; r = kerb(c[None], nrm[None], 1)[0]
    if not (np.isfinite(l) and np.isfinite(r)): return
    A = c - nrm * (l + 1.1); B_ = c + nrm * (r + 1.1)
    if not valid(np.array([A[0], B_[0]]), np.array([A[1], B_[1]])).all(): return
    line = resample([tuple(A), tuple(B_)], 1.0); xs = np.array([q[0] for q in line]); zs = np.array([q[1] for q in line])
    if not valid(xs, zs, asphalt_ok=True).all(): return
    LINES.append(dict(p=line, kind=1, car=k, s=s, src='cross'))
for k, e in enumerate(E):
    cum = [0.0]
    for a, b in zip(e['ids'][:-1], e['ids'][1:]): cum.append(cum[-1] + math.dist(XY[a], XY[b]))
    for q, i in enumerate(e['ids']):
        if i in crossn and i not in crossway_nodes and 2 < cum[q] < e['len'] - 2: crossing(k, cum[q])
    for end, Nn in ((0, e['a']), (1, e['b'])):
        N = NODES[Nn]
        if len(N['edges']) < 3: continue
        d = N['r'] + 2.5
        if e['len'] < d + 4 or any((c < 30 if end == 0 else c > e['len'] - 30) for c in e['cross']): continue
        crossing(k, d if end == 0 else e['len'] - d)
print('crossings drawn', len(LINES) - nc, flush=True)
# ---- every line checked again every 50 cm (no corner of a wall, no asphalt between two good points), cut where it fails
clean = []
for L in LINES:
    rs = resample([tuple(map(float, q)) for q in L['p']], 0.5); xs = np.array([q[0] for q in rs]); zs = np.array([q[1] for q in rs])
    ok = valid(xs, zs, asphalt_ok=L['kind'] == 1)
    if L['kind'] == 0: R_, _, _, _ = sample(xs, zs); ok &= R_ < 60                  # nor its soft edge
    for r in runs(rs, ok):
        if math.dist(r[0], r[-1]) >= 1.5 or len(r) >= 6: clean.append(dict(L, p=simp(r, 0.1)))
print('lines', len(LINES), '-> checked every 50 cm', len(clean), flush=True); LINES = clean
# ---- noding: ends joined to the nearest line within 3 m, kerb ends round a corner to another end within 9 m
for L in LINES: L['p'] = [tuple(map(float, q)) for q in L['p']]
G = collections.defaultdict(list)                                                       # 3 m cells: (line, index)
for li, L in enumerate(LINES):
    for j, q in enumerate(resample(L['p'], 1.0) if len(L['p']) < 400 else L['p']): G[(int(q[0] // 3), int(q[1] // 3))].append((li, q))
cuts = collections.defaultdict(list)                                                    # line -> points where another line joins it
links = []                                                                              # connector lines
for li, L in enumerate(LINES):
    for end in (0, -1):
        q = L['p'][end]; best = None
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for lj, r in G.get((int(q[0] // 3) + dx, int(q[1] // 3) + dz), []):
                    if lj == li: continue
                    d = math.dist(q, r)
                    if d < 3.0 and (best is None or d < best[0]): best = (d, lj, r)
        if best:
            d, lj, r = best
            if d > 0.3:
                seg = resample([q, r], 0.5); xs = np.array([v[0] for v in seg]); zs = np.array([v[1] for v in seg])
                if not valid(xs, zs, asphalt_ok=L['kind'] == 1 or LINES[lj]['kind'] == 1).all(): best = None
            if best: cuts[lj].append(r); L.setdefault('join', []).append((end, r)); continue
        if L['src'] != 'kerb': continue
        cand = []
        for dx in (-3, -2, -1, 0, 1, 2, 3):
            for dz in (-3, -2, -1, 0, 1, 2, 3):
                for lj, r in G.get((int(q[0] // 3) + dx, int(q[1] // 3) + dz), []):
                    if lj == li: continue
                    M = LINES[lj]
                    if math.dist(r, M['p'][0]) > 0.6 and math.dist(r, M['p'][-1]) > 0.6: continue
                    d = math.dist(q, r)
                    if 0.3 < d < 9: cand.append((d, lj, r))
        for d, lj, r in sorted(cand)[:3]:
            seg = resample([q, r], 0.25); xs = np.array([v[0] for v in seg]); zs = np.array([v[1] for v in seg])
            if valid(xs, zs).all() and (sample(xs, zs)[0] < 60).all(): links.append(dict(p=[q, r], kind=0, car=-1, s=0, src='corner')); break
LINES += links; print('corner links', len(links), flush=True)
# split each line where others join it, then merge the points into nodes (20 cm)
WN, WNi = [], {}
def wnode(q):
    k = (round(q[0] / 0.2), round(q[1] / 0.2))
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            j = WNi.get((k[0] + dx, k[1] + dz))
            if j is not None: return j
    WNi[k] = len(WN); WN.append(q); return WNi[k]
WE = []
for li, L in enumerate(LINES):
    pts = list(L['p']); cs = cuts.get(li, [])
    if L.get('join'):
        for end, r in L['join']:
            if end == 0: pts.insert(0, r)
            else: pts.append(r)
    if cs:                                                                              # insert the join points into the line, in order along it
        ext = []
        for c in cs:
            best = (1e9, 0, 0.0)
            for j in range(len(pts) - 1):
                a, b = np.array(pts[j]), np.array(pts[j + 1]); ab = b - a; t_ = float(np.clip(np.dot(np.array(c) - a, ab) / max(1e-9, np.dot(ab, ab)), 0, 1)); d = np.linalg.norm(a + ab * t_ - np.array(c))
                if d < best[0]: best = (d, j, t_)
            ext.append((best[1] + best[2], c))
        ext.sort(); seq = []; ci = 0
        for j in range(len(pts)):
            seq.append((pts[j], False))
            while ci < len(ext) and ext[ci][0] < j + 1 and (j < len(pts) - 1 or ext[ci][0] <= j + 1):
                if j < len(pts) - 1: seq.append((ext[ci][1], True))
                ci += 1
        pieces, cur = [], [seq[0][0]]
        for q, isc in seq[1:]:
            cur.append(q)
            if isc: pieces.append(cur); cur = [q]
        pieces.append(cur)
    else: pieces = [pts]
    for pc in pieces:
        pc = [q for k, q in enumerate(pc) if k == 0 or math.dist(q, pc[k - 1]) > 0.05]
        if len(pc) < 2: continue
        a, b = wnode(pc[0]), wnode(pc[-1])
        if a == b and len(pc) < 3: continue
        WE.append(dict(a=a, b=b, p=simp(pc, 0.15), kind=L['kind'], car=L['car'], s=L['s'], src=L['src']))
# the pieces as they now stand (joins, nodes merged, simplified) checked again every 25 cm: a walk line that is not a crossing never touches the asphalt
nb = len(WE)
def _on_asphalt(e):
    rs = resample(e['p'], 0.25); R_, _, bl_, _ = sample(np.array([q[0] for q in rs]), np.array([q[1] for q in rs])); return bool((R_ >= 100).any() or bl_.any())
WE = [e for e in WE if e['kind'] == 1 or not _on_asphalt(e)]
print('walk pieces dropped after the last check', nb - len(WE), flush=True)
# components: keep those with 40 m of lines or more
par = list(range(len(WN)))
def fnd(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for e in WE: par[fnd(e['a'])] = fnd(e['b'])
tot = collections.Counter()
for e in WE: tot[fnd(e['a'])] += sum(math.dist(a, b) for a, b in zip(e['p'][:-1], e['p'][1:]))
WE = [e for e in WE if tot[fnd(e['a'])] >= 40]
# room: how far a walker may stray off the line (walls, asphalt)
for e in WE:
    if e['kind'] == 1: e['room'] = 0.5; continue
    rs = resample(e['p'], 1.0); e['room'] = float(max(0.0, min(0.6, -0.15 + np.min(clear(np.array([q[0] for q in rs]), np.array([q[1] for q in rs]))))))
# an OSM crossing way: the car edge it crosses (nearest to the middle of its asphalt), for the walkers to look out for cars
CG = collections.defaultdict(list)
for k, e in enumerate(E):
    pts = [XY[i] for i in e['ids']]; cum = 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        for cx_ in range(int(min(a[0], b[0]) // 10) - 1, int(max(a[0], b[0]) // 10) + 2):
            for cz_ in range(int(min(a[1], b[1]) // 10) - 1, int(max(a[1], b[1]) // 10) + 2): CG[(cx_, cz_)].append((k, a, b, cum))
        cum += math.dist(a, b)
for e in WE:
    if e['kind'] != 1 or e['car'] >= 0: continue
    pp = resample(e['p'], 0.5); R_, _, _, _ = sample(np.array([q[0] for q in pp]), np.array([q[1] for q in pp])); on = [q for q, r in zip(pp, R_) if r >= 100]
    if not on: continue
    m_ = on[len(on) // 2]; best = None
    for k, a, b, c0 in CG.get((int(m_[0] // 10), int(m_[1] // 10)), []):
        ab = np.subtract(b, a); t_ = float(np.clip(np.dot(np.subtract(m_, a), ab) / max(1e-9, np.dot(ab, ab)), 0, 1)); d_ = math.dist(m_, (a[0] + ab[0] * t_, a[1] + ab[1] * t_))
        if d_ < 8 and (best is None or d_ < best[0]): best = (d_, k, c0 + t_ * math.dist(a, b))
    if best: e['car'], e['s'] = best[1], best[2]
print('crossing ways tied to a car edge', sum(1 for e in WE if e['kind'] == 1 and e['car'] >= 0), 'of', sum(1 for e in WE if e['kind'] == 1), flush=True)
used = sorted({e['a'] for e in WE} | {e['b'] for e in WE}); remap = {o: i for i, o in enumerate(used)}
print('walk nodes', len(used), 'edges', len(WE), 'km', round(sum(sum(math.dist(a, b) for a, b in zip(e['p'][:-1], e['p'][1:])) for e in WE) / 1000, 1),
      'by source', collections.Counter(e['src'] for e in WE), flush=True)
dm = lambda v: int(round(v * 10))
fl = lambda pts: [dm(v) for q in pts for v in q]
out = dict(v=1, src='OpenStreetMap contributors (ODbL), ' + str(len(ways)) + ' ways; ground layers and buildings of the packs of Marseille global',
           car=dict(n=[[dm(N['xy'][0]), dm(N['xy'][1]), dm(N['r']), N['sig']] for N in NODES],
                    e=[[e['a'], e['b'], e['dir'], e['rank'], dm(e['vmax'] / 3.6), dm(e['hw']), e['lf'], e['lb'], fl(e['pts']), [dm(c) for c in e['cross']], e['stop']] for e in E]),
           walk=dict(n=[[dm(WN[o][0]), dm(WN[o][1])] for o in used], e=[[remap[e['a']], remap[e['b']], e['kind'], e['car'], dm(e['s']), dm(e['room']), fl(e['p'])] for e in WE]),
           ped=[fl(p) for p in ped_polys], cross=[v for i in crossn for v in (dm(XY[i][0]), dm(XY[i][1]))])
s = json.dumps(out, separators=(',', ':')); open(OUT, 'w').write(s); print('written', OUT, len(s), 'bytes, gzip', len(gzip.compress(s.encode())))
