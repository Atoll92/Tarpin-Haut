"""Boat lines of Marseille for the game, from an Overpass extract of OpenStreetMap (route=ferry ways).
   python3 -I mkbateaux.py <osm.json> <out bateaux.json>     metres in the axes of the first district (x east, z south)."""
import json, sys, math
from pyproj import Transformer
T = Transformer.from_crs(4326, 2154, always_xy=True); E0, N0 = 893107.82, 6247205.64
d = json.load(open(sys.argv[1], encoding='utf8')); node, way = {}, {}
for e in d['elements']:
    if e['type'] in ('node', 'way'):
        D = node if e['type'] == 'node' else way
        if e['id'] not in D or ('tags' in e and 'tags' not in D[e['id']]): D[e['id']] = e
def P(i): e, n = T.transform(node[i]['lon'], node[i]['lat']); return (round(e - E0, 1), round(-(n - N0), 1))
KEEP = {'Ferry Boat': 'ferry', 'lebateau Frioul If': 'frioul', 'Navette 1': 'navette', 'Navette 2': 'navette'}
out = []
for w in way.values():
    tg = w.get('tags', {}); nm = tg.get('name', '')
    if tg.get('route') != 'ferry' or nm not in KEEP: continue
    pts = [P(i) for i in w['nodes']]; L = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    out.append({'id': w['id'], 'name': nm, 'kind': KEEP[nm], 'dur': tg.get('duration', ''), 'len': round(L), 'p': [v for p in pts for v in p]})
    print(w['id'], nm, tg.get('duration'), 'len', round(L), 'from', pts[0], 'to', pts[-1], 'n', len(pts))
json.dump({'src': 'OpenStreetMap contributors, ODbL', 'base': d.get('osm3s', {}).get('timestamp_osm_base', ''), 'routes': out}, open(sys.argv[2], 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
