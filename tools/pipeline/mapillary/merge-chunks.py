# Merge the wall textures of several batches of one district (each a district9.sh run with NOATLAS=1, panoramas deleted after it) into
# one set for a single atlas run: cameras put end to end (chunk camera numbers shifted), the panorama records merged, and where two
# batches textured the same stretch of wall (building, ring, edge, same piece) the better placed camera's texture is kept (score sc).
# The disk only holds one batch of panoramas at a time; the atlas still gets every batch's walls at once (no half-empty page per batch).
# usage: merge-chunks.py <out dir> <batch run dir>...   writes <out>/out/chunks_c.pkl and <out>/pano/meta.json (what credits.py reads)
import sys, os, json, pickle
dst = sys.argv[1]; os.makedirs(os.path.join(dst, 'out'), exist_ok=True); os.makedirs(os.path.join(dst, 'pano'), exist_ok=True)
cams, best, meta, ppm, seen = [], {}, {}, None, set()
for d in sys.argv[2:]:
    D = pickle.load(open(os.path.join(d, 'out', 'chunks_c.pkl'), 'rb')); ppm = ppm or D['ppm']; assert abs(D['ppm'] - ppm) < 1e-6; off = len(cams); cams += D['cams']
    for m in json.load(open(os.path.join(d, 'pano', 'meta.json')))['items']: meta[m['id']] = m
    for c in D['chunks']:
        c = dict(c); c['cam'] += off; k = (c['b'], c['r'], c['e'], round(c['t0'], 4))
        if k not in best or c['sc'] > best[k]['sc']: best[k] = c
    print(d, 'chunks', len(D['chunks']), 'cameras', len(D['cams']))
chunks = list(best.values())
pickle.dump(dict(chunks=chunks, cams=cams, ppm=ppm), open(os.path.join(dst, 'out', 'chunks_c.pkl'), 'wb'), protocol=4)
json.dump({'items': list(meta.values())}, open(os.path.join(dst, 'pano', 'meta.json'), 'w'))
print('merged chunks', len(chunks), 'length m', round(sum(c['L'] for c in chunks)), 'cameras', len(cams))
