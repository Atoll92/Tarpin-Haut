"""Tram network of Marseille for the game, from an Overpass extract of OpenStreetMap (railway=tram ways, route=tram relations, tram_stop nodes).
   python3 -I mktram.py <osm.json> <out tram.json>
   Output, in metres in the axes of the first district (x east, z south):
   ways: every track [{p: [x, z, ...], t: tunnel, s: service}], lines: one per direction [{ref, from, to, colour, p, tun: [[s0, s1]], stops: [[name, s]]}]."""
import json, sys, math
from pyproj import Transformer
T = Transformer.from_crs(4326, 2154, always_xy=True); E0, N0 = 893107.82, 6247205.64
d = json.load(open(sys.argv[1], encoding='utf8')); els = d['elements']
node, way = {}, {}                                         # the extract lists an element twice (once with its tags, once bare): keep the tagged one
for e in els:
    if e['type'] in ('node', 'way'):
        D = node if e['type'] == 'node' else way
        if e['id'] not in D or ('tags' in e and 'tags' not in D[e['id']]): D[e['id']] = e
xy = {}
def P(i):
    if i not in xy: e, n = T.transform(node[i]['lon'], node[i]['lat']); xy[i] = (e - E0, -(n - N0))
    return xy[i]
def simp(pts, tol=0.25):                                   # Douglas-Peucker
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1e-9; best, bi = 0, 0
    for i in range(1, len(pts) - 1):
        h = abs((pts[i][0] - a[0]) * dz - (pts[i][1] - a[1]) * dx) / L
        if h > best: best, bi = h, i
    return simp(pts[:bi + 1], tol)[:-1] + simp(pts[bi:], tol) if best > tol else [a, b]
flat = lambda pts: [round(v, 2) for p in pts for v in p]
BOX = (-2700, -3050, 1900, 6700)                           # the modelled districts and a margin (x0, z0, x1, z1); since 1 December 2026 Arenc to the north (z -2950) and the Pointe Rouge to the south (z 6600)
inbox = lambda p: BOX[0] < p[0] < BOX[2] and BOX[1] < p[1] < BOX[3]
ways = []
for w in way.values():
    tg = w.get('tags', {})
    if tg.get('railway') != 'tram': continue
    pts = [P(i) for i in w['nodes']]
    if not any(inbox(p) for p in pts): continue
    ways.append({'p': flat(simp(pts)), 't': 1 if tg.get('tunnel') in ('yes', 'building_passage') or tg.get('covered') == 'yes' else 0, 's': 1 if tg.get('service') else 0})
stopname = {e['id']: e['tags'].get('name', '') for e in els if e['type'] == 'node' and e.get('tags', {}).get('railway') == 'tram_stop' or e['type'] == 'node' and e.get('tags', {}).get('public_transport') == 'stop_position'}
lines = []
for r in [e for e in els if e['type'] == 'relation']:
    tg = r['tags']; mw = [m['ref'] for m in r['members'] if m['type'] == 'way' and m['ref'] in way and way[m['ref']].get('tags', {}).get('railway') == 'tram']
    chain = []                                             # node ids in travelling order
    for k, wid in enumerate(mw):
        nd = list(way[wid]['nodes'])
        if not chain:
            if k + 1 < len(mw):
                nx = way[mw[k + 1]]['nodes']
                if nd[0] in (nx[0], nx[-1]) and nd[-1] not in (nx[0], nx[-1]): nd.reverse()
            chain = nd; segs = [(wid, 0, len(nd) - 1)]; continue
        if nd[0] == chain[-1]: pass
        elif nd[-1] == chain[-1]: nd.reverse()
        else:
            g0 = math.dist(P(nd[0]), P(chain[-1])); g1 = math.dist(P(nd[-1]), P(chain[-1]))
            if g1 < g0: nd.reverse()
            print('  gap', tg.get('ref'), tg.get('from'), '->', tg.get('to'), 'after way', k, round(min(g0, g1), 1), 'm')
        segs.append((wid, len(chain) - (1 if nd[0] == chain[-1] else 0), 0)); chain += nd[1:] if nd[0] == chain[-1] else nd
    pts = [P(i) for i in chain]; cum = [0.0]
    for a, b in zip(pts, pts[1:]): cum.append(cum[-1] + math.dist(a, b))
    idx = {}
    for i, n in enumerate(chain): idx.setdefault(n, i)
    tun = []; pos = 0                                       # tunnel stretches, by way
    for wid in mw:
        n = way[wid]['nodes']; i0, i1 = idx.get(n[0]), idx.get(n[-1])
        tg2 = way[wid].get('tags', {})
        if (tg2.get('tunnel') in ('yes', 'building_passage') or tg2.get('covered') == 'yes') and i0 is not None and i1 is not None: tun.append([round(min(cum[i0], cum[i1]), 1), round(max(cum[i0], cum[i1]), 1)])
    stops = []
    for m in r['members']:
        if m['type'] != 'node' or m['ref'] not in node: continue
        nm = node[m['ref']].get('tags', {}).get('name', ''); p = P(m['ref'])
        if m['ref'] in idx: s = cum[idx[m['ref']]]
        else:                                               # a stop mapped beside the track: its foot on the path
            best = (1e9, 0)
            for i in range(len(pts) - 1):
                a, b = pts[i], pts[i + 1]; dx, dz = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dz * dz or 1e-9; t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)); q = (a[0] + dx * t, a[1] + dz * t); dd = math.dist(p, q)
                if dd < best[0]: best = (dd, cum[i] + math.sqrt(l2) * t)
            if best[0] > 25: continue
            s = best[1]
        if 'platform' in m.get('role', ''): continue
        stops.append([nm, round(s, 1)])
    stops.sort(key=lambda v: v[1]); ded = []
    for sname, s in stops:
        if ded and (s - ded[-1][1] < 60): 
            if not ded[-1][0]: ded[-1][0] = sname
            continue
        ded.append([sname, s])
    # simplify the path but keep arclengths valid: recompute stop / tunnel positions on the simplified line is not needed at 0.25 m tolerance
    sp = simp(pts)
    lines.append({'ref': tg.get('ref'), 'from': tg.get('from'), 'to': tg.get('to'), 'colour': tg.get('colour', ''), 'len': round(cum[-1], 1), 'p': flat(sp), 'tun': tun, 'stops': ded})
    print(tg.get('ref'), tg.get('from'), '->', tg.get('to'), 'ways', len(mw), 'len', round(cum[-1]), 'm, pts', len(pts), '->', len(sp), 'stops', len(ded), 'tunnel', [round(b - a) for a, b in tun], 'colour', tg.get('colour'), 'in map', sum(1 for p in pts if inbox(p)))
    print('   ', ' · '.join(f"{n or '?'}" for n, s in ded))
out = {'src': 'OpenStreetMap contributors, ODbL', 'base': d.get('osm3s', {}).get('timestamp_osm_base', ''), 'ways': ways, 'lines': lines}
json.dump(out, open(sys.argv[2], 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(ways), 'ways in the map,', sum(w['t'] for w in ways), 'tunnel,', sum(w['s'] for w in ways), 'service; total track m', round(sum(sum(math.dist(w['p'][i:i+2], w['p'][i+2:i+4]) for i in range(0, len(w['p']) - 2, 2)) for w in ways)))
