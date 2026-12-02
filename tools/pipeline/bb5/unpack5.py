# Marseille BB, fifth data set: the frame of bb4 plus an annex on its WEST edge for the MUCEM, the Fort Saint-Jean and the harbour mouth:
# x in [-1650, -1200], y in [-800, 150] (metres, frame of bb3). Everything else is copied from bb4/in.
import sys, json, os, shutil, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
old, raw, dst = '/home/claude/bb4/in', '/home/claude/bb5/raw', '/home/claude/bb5/in'; d50 = dst + '50'
HALF, N5, AG = 1650, 6600, 3; N = N5 // AG; AX = [-1650, -800, -1200, 150]; W, H = (AX[2] - AX[0]) * 2, (AX[3] - AX[1]) * 2
c0, c1, r0, r1 = int((AX[0] + HALF) * 2), int((AX[2] + HALF) * 2), int((HALF - AX[3]) * 2), int((HALF - AX[1]) * 2); assert (c1 - c0, r1 - r0) == (W, H) == (900, 1900)
step = sys.argv[1] if len(sys.argv) > 1 else 'all'
if step in ('all', 'dem'):
    mnt = np.load(old + '/mnt50.npy'); a = np.fromfile(raw + '/mnt_a', '<f4').reshape(H, W); bad_t = (a < -1000) | ~np.isfinite(a); a[bad_t] = 0; mnt[r0:r1, c0:c1] = a
    np.save(dst + '/mnt50.npy', mnt); mnt.astype('<f4').tofile(d50 + '/mnt.f32'); mnt.reshape(N, AG, N, AG).mean((1, 3)).astype('<f4').tofile(dst + '/mnt.f32'); t = a.copy(); del mnt
    mns = np.load(old + '/mns50.npy'); s = np.fromfile(raw + '/mns_a', '<f4').reshape(H, W); bad_s = (s < -1000) | ~np.isfinite(s); s[bad_s] = t[bad_s]; mns[r0:r1, c0:c1] = np.maximum(s, t)
    np.save(dst + '/mns50.npy', mns); mns.astype('<f4').tofile(d50 + '/mns.f32'); mns.reshape(N, AG, N, AG).max((1, 3)).astype('<f4').tofile(dst + '/mns.f32'); del mns
    print('dem done, nodata', float(bad_t.mean()), float(bad_s.mean()))
    for f in ('ctx_mns.f32', 'ctx_mnt.f32', 'ctx_ortho.jpg'): shutil.copy(old + '/' + f, dst + '/' + f)
if step in ('all', 'photo'):
    O = Image.open(old + '/ortho_full.jpg').convert('RGB'); assert O.size == (13200, 13200); a = Image.open(raw + '/ortho_a').convert('RGB'); assert a.size == (W * 2, H * 2)
    O.paste(a, (int((AX[0] + HALF) * 4), int((HALF - AX[3]) * 4))); O.save(dst + '/ortho_full.jpg', quality=92); O.resize((8192, 8192), Image.LANCZOS).save(dst + '/ortho.jpg', quality=94); del O
    C = Image.open(old + '/cls.png').convert('RGB'); assert C.size == (3300, 3300); C.paste(Image.open(raw + '/cls_a').convert('RGB'), (AX[0] + HALF, HALF - AX[3])); C.save(dst + '/cls.png'); print('photo done')
if step in ('all', 'vec'):
    for kname in sorted(set(f for f in os.listdir(raw) if f.startswith('bdtopo_')) | set(f for f in os.listdir(old) if f.startswith('bdtopo_'))):
        a = json.load(open(old + '/' + kname))['features'] if os.path.exists(old + '/' + kname) else []; b = json.load(open(raw + '/' + kname))['features'] if os.path.exists(raw + '/' + kname) else []; seen = set(); out = []
        for ft in a + b:
            if ft['id'] in seen: continue
            seen.add(ft['id']); out.append(ft)
        json.dump({'type': 'FeatureCollection', 'features': out}, open(dst + '/' + kname, 'w')); print(kname, len(a), '+', len(b), '->', len(out))
    a = json.load(open(old + '/ban.json')); b = [[float(p['x']), float(p['y']), str(p.get('numero') or ''), p.get('rep') or '', p.get('nom_voie') or ''] for p in (f['properties'] for f in json.load(open(raw + '/ban_raw.json'))['features'])]; seen = set(); out = []
    for r in a + b:
        key = (round(r[0], 1), round(r[1], 1), r[2], r[3])
        if key not in seen: seen.add(key); out.append(r)
    json.dump(out, open(dst + '/ban.json', 'w')); print('ban', len(a), '+', len(b), '->', len(out))
    M = json.load(open(old + '/meta.json')); M['annex'] = [M['data2'], AX]; M['fetched'] = '2026-11-29'; json.dump(M, open(dst + '/meta.json', 'w')); json.dump(dict(M, n=N5, cs=0.5), open(d50 + '/meta.json', 'w')); print('meta done')
if step in ('osm',):
    oo = json.load(open('/home/claude/bb4/osm/osm.json')); nn = json.load(open('/home/claude/bb5/dl/osm-bb5.json')); seen = set(); el = []; S_, W_, N_, E_ = 43.2898, 5.3568, 43.3008, 5.3655; drop = 0
    for e in oo['elements']: seen.add((e['type'], e['id'])); el.append(e)
    for e in nn['elements']:
        key = (e['type'], e['id'])
        if key in seen: continue
        b = e.get('bounds')
        if e['type'] != 'node' and (not b or b['minlat'] < S_ - 0.02 or b['maxlat'] > N_ + 0.02 or b['minlon'] < W_ - 0.03 or b['maxlon'] > E_ + 0.03): drop += 1; continue      # ways and relations that only pass through (ferry lines, boundaries)
        if e['type'] == 'node' and not e.get('tags'): continue
        if e['type'] == 'relation':
            for m in e.get('members', []): m.pop('geometry', None) if len(json.dumps(m.get('geometry', []))) > 200000 else None
        seen.add(key); el.append(e)
    oo['elements'] = el; json.dump(oo, open('/home/claude/bb5/osm/osm.json', 'w')); print('osm', len(el), 'dropped far-reaching', drop)
