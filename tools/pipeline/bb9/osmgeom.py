# The answer of the OpenStreetMap API (/api/0.6/map.json: nodes, and ways that only name their nodes) turned into what the pipeline
# reads (the shape of an Overpass « out geom » answer: each way carries its geometry). One input file holds several boxes.
# usage: osmgeom.py <marseille-bb9-osm.json> <work dir>   (writes <work dir>/<box>/osm/osm.json for every box of the file)
import sys, json, os
src = json.load(open(sys.argv[1]))
for k, d in src.items():
    N = {e['id']: e for e in d['elements'] if e['type'] == 'node'}; out = []
    for e in d['elements']:
        if e['type'] == 'node':
            if e.get('tags'): out.append(dict(type='node', id=e['id'], lat=e['lat'], lon=e['lon'], tags=e['tags']))
        elif e['type'] == 'way':
            g = [dict(lat=N[i]['lat'], lon=N[i]['lon']) for i in e.get('nodes', []) if i in N]
            if len(g) >= 2: out.append(dict(type='way', id=e['id'], nodes=e.get('nodes', []), geometry=g, tags=e.get('tags', {})))
        else: out.append(dict(type='relation', id=e['id'], members=e.get('members', []), tags=e.get('tags', {})))
    os.makedirs(f'{sys.argv[2]}/{k}/osm', exist_ok=True); json.dump(dict(elements=out), open(f'{sys.argv[2]}/{k}/osm/osm.json', 'w'))
    print(k, 'nodes', sum(1 for e in out if e['type'] == 'node'), 'ways', sum(1 for e in out if e['type'] == 'way'), 'roads', sum(1 for e in out if e['type'] == 'way' and 'highway' in e['tags']))
