#!/usr/bin/env python3
"""What build-district.sh needs from districts.json, as shell assignments (3 December 2026).
  python3 manifest.py <repo> <district id or key>  ->  ID=… NAME=… X0=… (shlex-quoted), eval'd by the driver
  python3 manifest.py <repo> --ids                   ->  the ids, in the recommended order"""
import sys, os, json, shlex, re
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = sys.argv[1]
M = json.load(open(os.path.join(HERE, 'districts.json')))
if sys.argv[2] == '--ids': print(' '.join(M['order'])); sys.exit(0)
q = sys.argv[2]; D = next((d for d in M['districts'] if q in (d['id'], d['key'])), None)
if not D: print('echo "unknown district %s; known: %s" >&2; exit 2' % (shlex.quote(q), ' '.join(d['id'] for d in M['districts']))); sys.exit(0)
b, f = D['box'], D['frame']; L = D['lambert_box']; est = D.get('estimate') or {}
def has_pack(i): p = os.path.join(REPO, 'levels', i); return os.path.exists(p + '/city.pack') or os.path.exists(p + '/city.pack.parts.json')
# the lamps' box: the converters' default grown to every district of the manifest that has a pack, and this one
lb = [-2650, -3000, 1800, 8150]
for d in M['districts'] + [dict(id=x['id'], box=x['box']) for x in M['built']]:
    if d['id'] == D['id'] or has_pack(d['id']): lb = [min(lb[0], d['box'][0]), min(lb[1], d['box'][1]), max(lb[2], d['box'][2]), max(lb[3], d['box'][3])]
area = (b[2] - b[0]) * (b[3] - b[1]) / 1e6; n5 = f['half'] * 4
peak = est.get('peak_disk_mb') or round(39 * area + 20.6 * n5 * n5 / 1e6 + 15)      # cal0: 111 MB raw for 2.85 km2, 420 MB with its work folder (N5 = 3816)
v = dict(ID=D['id'], KEY=D['key'], NAME=D['name'], X0=b[0], Z0=b[1], X1=b[2], Z1=b[3],
         LX0=L[0], LY0=L[1], LX1=L[2], LY1=L[3], OX=f['ox'], OY=f['oy'], HALF=f['half'], ORTHO=D['ortho'], CLIP=D.get('clip') or '',
         PEAK_MB=peak, PACK_EST_MB=est.get('pack_mb', ''), DJS=D['districts_js']['line'], LAMP_BOX=','.join('%g' % x for x in lb),
         JOINS=' '.join(j['id'] for j in D['joins']), JOINS_MISSING=' '.join(j['id'] for j in D['joins'] if not has_pack(j['id'])))
for k, x in v.items(): print('%s=%s' % (k, shlex.quote('%g' % x if isinstance(x, float) else str(x))))
