# Adds `rail` to levels/global/loisirs.json: the ways trains take out of the gare Saint-Charles (game-src/60-loisirs.js).
#   usage: mkrail.py <levels folder> <overpass answer.json> <loisirs.json>
# The Overpass answer (OpenStreetMap, ODbL): way["railway"="rail"](43.296,5.370,43.325,5.400); out body geom;
# Each route runs from a buffer stop of the station along the tracks (no turn sharper than 50° at a switch) to the tunnel towards
# la Blancarde or to the north edge of the centre district; a point every 8 m, [x, z, altitude] in metres of the frame of Marseille
# global. Altitudes: the centre pack's ground model along the line, its dips under the road bridges filled (running maximum over
# 80 m) and smoothed over 160 m. Run mkloisirs.py first: it writes the file anew, without `rail`.
import sys, gzip, struct, json, glob, os, heapq, math, collections, numpy as np
from pyproj import Transformer
L, osmf, outf = sys.argv[1:4]
T = Transformer.from_crs(4326, 2154, always_xy=True); cx, cy = T.transform(5.378697, 43.297838)
def xz(lon, lat): x, y = T.transform(lon, lat); return x - cx, cy - y
p = f'{L}/global/city.pack'; b = open(p, 'rb').read() if os.path.exists(p) else b''.join(open(f, 'rb').read() for f in sorted(glob.glob(p + '.[0-9][0-9]')))
raw = gzip.decompress(b); hl = struct.unpack_from('<I', raw, 0)[0]; H = json.loads(raw[4:4 + hl]); I = {k: (o, n) for k, o, n in H['index']}
n = H['n']; dtm = np.frombuffer(raw[4 + hl + I['dtm'][0]: 4 + hl + I['dtm'][0] + I['dtm'][1]], '<u2').reshape(n, n) / 100 + H['zmin']
def ground(x, z): c = min(max(int((x + H['half']) / H['cs']), 0), n - 1); r = min(max(int((z + H['half']) / H['cs']), 0), n - 1); return float(dtm[r, c])
P = {}; adj = collections.defaultdict(set)
for e in json.load(open(osmf))['elements']:
    if e['tags'].get('service') == 'yard': continue
    for i, g in zip(e['nodes'], e['geometry']): P[i] = xz(g['lon'], g['lat'])
    for a, c in zip(e['nodes'], e['nodes'][1:]): adj[a].add(c); adj[c].add(a)
def near(x, z, ok=lambda i: True): return min((i for i in P if ok(i)), key=lambda i: (P[i][0] - x) ** 2 + (P[i][1] - z) ** 2)
def route(a, goal):                                                            # Dijkstra over (node, came from), no sharp turn
    Q = [(0, a, 0)]; best = {(a, 0): 0}; prev = {}
    while Q:
        d, u, f = heapq.heappop(Q)
        if d > best.get((u, f), 1e18): continue
        if goal(u):
            out = [u]; k = (u, f)
            while k in prev: k = prev[k]; out.append(k[0])
            return out[::-1]
        for v in adj[u]:
            if v == f: continue
            if f:
                ax, az = P[u][0] - P[f][0], P[u][1] - P[f][1]; bx, bz = P[v][0] - P[u][0], P[v][1] - P[u][1]; m = math.hypot(ax, az) * math.hypot(bx, bz)
                if m and (ax * bx + az * bz) / m < math.cos(math.radians(50)): continue
            nd = d + math.hypot(P[v][0] - P[u][0], P[v][1] - P[u][1])
            if nd < best.get((v, u), 1e18): best[(v, u)] = nd; prev[(v, u)] = (u, f); heapq.heappush(Q, (nd, v, u))
    return None
def line(ids, cut=None):
    pts = [P[i] for i in ids]; out = [pts[0]]; acc = 0
    for a, c in zip(pts, pts[1:]):
        d = math.hypot(c[0] - a[0], c[1] - a[1]); t = 8 - acc
        while t <= d: out.append((a[0] + (c[0] - a[0]) * t / d, a[1] + (c[1] - a[1]) * t / d)); t += 8
        acc = (acc + d) % 8 if d else acc
    if cut: out = out[:next((i for i, q in enumerate(out) if cut(q)), len(out))]
    h = np.array([ground(x, z) for x, z in out]); k = 5; h = np.array([h[max(0, i - k):i + k + 1].max() for i in range(len(h))]); k = 10; h = np.array([h[max(0, i - k):i + k + 1].mean() for i in range(len(h))])
    return [round(float(v), 1) for q, a in zip(out, h) for v in (q[0], q[1], a)]
stops = sorted((i for i in adj if len(adj[i]) == 1 and 80 < P[i][0] < 170 and -660 < P[i][1] < -520), key=lambda i: P[i][1])
est = near(1420, -1215); R = []
for nom, goal, cut in (('est', lambda u: math.hypot(P[u][0] - P[est][0], P[u][1] - P[est][1]) < 60, lambda q: q[0] > 1318), ('nord', lambda u: P[u][1] < -1700, lambda q: q[1] < -1640)):
    for s in stops:
        r = route(s, goal)
        if r: R.append({'nom': nom, 'quai': stops.index(s), 'p': line(r, cut)})
keep = []
for nom in ('est', 'nord'):
    c = [r for r in R if r['nom'] == nom]; keep += [c[i] for i in sorted({0, len(c) // 2, len(c) - 1})] if c else []
J = json.load(open(outf)); J['rail'] = {'src': 'OpenStreetMap contributors, ODbL', 'routes': keep}; json.dump(J, open(outf, 'w'), separators=(',', ':'))
for r in keep: p = r['p']; print(r['nom'], 'quai', r['quai'], len(p) // 3 * 8, 'm', 'alt', min(p[2::3]), max(p[2::3]), 'end', p[-3:])
print(len(stops), 'buffer stops,', len(R), 'routes found,', os.path.getsize(outf), 'bytes')
