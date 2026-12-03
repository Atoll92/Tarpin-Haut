"""Bus lines of the RTM for the game, from the GTFS feed published on transport.data.gouv.fr (Métropole Aix-Marseille-Provence, Licence Ouverte).
   python3 -I mkbus.py <gtfs dir> <out bus.json>
   One path per line and direction: the stretch of its route that lies on the map, in metres in the axes of the first district (x east, z south),
   its stops as distances along it, and its daytime headway on a weekday."""
import csv, json, sys, math, collections, statistics
from pyproj import Transformer
G = sys.argv[1]; T = Transformer.from_crs(4326, 2154, always_xy=True); E0, N0 = 893107.82, 6247205.64
rd = lambda f: csv.DictReader(open(f'{G}/{f}', encoding='utf-8-sig'))
routes = {r['route_id']: r for r in rd('routes.txt') if r['route_type'] == '3'}
cal = {c['service_id'] for c in rd('calendar.txt') if c.get('tuesday') == '1'}
trips = {}; by = collections.defaultdict(list)
for t in rd('trips.txt'):
    if t['route_id'] in routes and t['service_id'] in cal: trips[t['trip_id']] = t; by[(t['route_id'], t.get('direction_id', '0'), t['service_id'])].append(t['trip_id'])
best = {}                                                  # per line and direction: the weekday service with most trips
for (r, d, s), L in by.items():
    if (r, d) not in best or len(L) > len(best[(r, d)]): best[(r, d)] = L
keep = {tid: k for k, L in best.items() for tid in L}; first = {}; seq = collections.defaultdict(list)
rep = {}                                                   # the trip that stands for each line and direction: one on its most used shape
for k, L in best.items():
    sh = collections.Counter(trips[t]['shape_id'] for t in L).most_common(1)[0][0]; rep[k] = next(t for t in L if trips[t]['shape_id'] == sh)
reps = set(rep.values())
for r in rd('stop_times.txt'):
    tid = r['trip_id']
    if tid not in keep: continue
    q = int(r['stop_sequence'])
    if tid not in first or q < first[tid][0]: h, m, s = map(int, r['departure_time'].split(':')); first[tid] = (q, h * 3600 + m * 60 + s)
    if tid in reps: seq[tid].append((q, r['stop_id']))
stops = {s['stop_id']: (float(s['stop_lon']), float(s['stop_lat']), s['stop_name']) for s in rd('stops.txt')}
need = {trips[t]['shape_id'] for t in reps}; shapes = collections.defaultdict(list)
for r in rd('shapes.txt'):
    if r['shape_id'] in need: shapes[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lon']), float(r['shape_pt_lat'])))
P = lambda lo, la: (lambda e, n: (e - E0, -(n - N0)))(*T.transform(lo, la))
BOX = (-4150, -3000, 1800, 10250); inb = lambda p: BOX[0] < p[0] < BOX[2] and BOX[1] < p[1] < BOX[3]
def simp(pts, tol=1.0):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1e-9; bi, bh = 0, 0
    for i in range(1, len(pts) - 1):
        h = abs((pts[i][0] - a[0]) * dz - (pts[i][1] - a[1]) * dx) / L
        if h > bh: bh, bi = h, i
    return simp(pts[:bi + 1], tol)[:-1] + simp(pts[bi:], tol) if bh > tol else [a, b]
out = []; tot = 0
for k in sorted(rep, key=lambda k: (routes[k[0]]['route_short_name'], k[1])):
    tid = rep[k]; R = routes[k[0]]; st = sorted(first[t][1] for t in best[k] if t in first); day = [b - a for a, b in zip(st, st[1:]) if 9 * 3600 <= a <= 18 * 3600]
    if len(st) < 20 or not day: continue
    pts = [P(lo, la) for _, lo, la in sorted(shapes[trips[tid]['shape_id']])]
    runs, cur = [], []
    for i, p in enumerate(pts):
        if inb(p): cur.append(i)
        elif cur: runs.append(cur); cur = []
    if cur: runs.append(cur)
    if not runs: continue
    run = max(runs, key=len); seg = pts[max(0, run[0] - 1):run[-1] + 2]; cum = [0.0]
    for a, b in zip(seg, seg[1:]): cum.append(cum[-1] + math.dist(a, b))
    if cum[-1] < 600: continue
    ss = []
    for _, sid in sorted(seq[tid]):
        if sid not in stops: continue
        p = P(stops[sid][0], stops[sid][1]); bd, bs = 1e9, 0
        for i in range(len(seg) - 1):
            a, b = seg[i], seg[i + 1]; dx, dz = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dz * dz or 1e-9; t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)); d = math.dist(p, (a[0] + dx * t, a[1] + dz * t))
            if d < bd: bd, bs = d, cum[i] + math.sqrt(l2) * t
        if bd < 30 and (not ss or bs - ss[-1] > 40): ss.append(round(bs))
    sp = simp(seg); tot += cum[-1]
    out.append({'ref': R['route_short_name'], 'name': R['route_long_name'], 'colour': '#' + (R.get('route_color') or '888888'), 'headway': round(statistics.median(day)), 'len': round(cum[-1]), 'p': [round(v, 1) for p in sp for v in p], 'stops': ss})
json.dump({'src': 'RTM / Métropole Aix-Marseille-Provence, GTFS (transport.data.gouv.fr), Licence Ouverte', 'feed': open(f'{G}/feed_info.txt').read().split('\n')[1].split(',')[3:5], 'lines': out}, open(sys.argv[2], 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'paths,', len({o['ref'] for o in out}), 'lines,', round(tot / 1000), 'km; headways', sorted({o['headway'] // 60 for o in out})[:12], '; expected buses', round(sum(o['len'] / (o['headway'] * 4.2) for o in out)))
print([(o['ref'], o['headway'], o['len'], len(o['stops'])) for o in out[:10]])
