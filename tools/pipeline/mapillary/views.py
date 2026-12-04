# Views to look at the walls a façade run textured: the N places with the most new wall, each seen from the camera that took the longest
# stretch there, lifted a little and stepped back, as the CAMS list of tools/tests/k44.py ([name, x, z, y, look x, look z, look y, fov] in
# metres of the district's frame, x east, z south, y above the pack's alt0).
# usage: views.py <work>/out/chunks_c.pkl <city.pack> [N = 4] [prefix = v]   prints the JSON
import sys, os, json, pickle, gzip, struct, collections, numpy as np
D = pickle.load(open(sys.argv[1], 'rb')); raw = gzip.decompress(open(sys.argv[2], 'rb').read()); hl = struct.unpack_from('<I', raw, 0)[0]; alt0 = json.loads(raw[4:4 + hl])['alt0']
N = int(sys.argv[3]) if len(sys.argv) > 3 else 4; pre = sys.argv[4] if len(sys.argv) > 4 else 'v'
cell = collections.defaultdict(list)
for c in D['chunks']: cell[(int((c['x0'] + c['x1']) / 2 // 60), int((c['y0'] + c['y1']) / 2 // 60))].append(c)
out = []
for k, L in sorted(cell.items(), key=lambda kv: -sum(c['L'] for c in kv[1]))[:N]:
    cam = collections.Counter(c['cam'] for c in L).most_common(1)[0][0]; cm = D['cams'][cam]; S = [c for c in L if c['cam'] == cam]
    mx = float(np.mean([(c['x0'] + c['x1']) / 2 for c in S])); my = float(np.mean([(c['y0'] + c['y1']) / 2 for c in S])); mz = float(np.mean([(c['ybot'] + c['ytop']) / 2 for c in S]))
    dx, dy = cm['x'] - mx, cm['y'] - my; d = max(np.hypot(dx, dy), 1.0); back = 1.0 + 10.0 / d          # from the camera's side, a little further back
    px, py = mx + dx * back, my + dy * back
    out.append(['%s%d' % (pre, len(out)), round(px, 1), round(-py, 1), round(cm['z'] + 3.0 - alt0, 1), round(mx, 1), round(-my, 1), round(mz - alt0, 1), 70])
print(json.dumps(out))
