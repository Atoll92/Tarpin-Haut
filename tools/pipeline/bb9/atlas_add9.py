# More wall textures for a district that already has some: the chunks of a new projection (project.py with REGION) packed into new
# atlas pages after the existing ones, their records added to the 'photo' part of the pack. A stretch of wall that already carries
# a photograph keeps it: a new chunk gives way when a record of the same building, ring and edge overlaps it. Written for the quays of
# the Vieux-Port (2 December 2026), whose first photographs came from the few professional panoramas and the new ones from the
# Qoocam 3 Ultra of the Région Sud. usage: atlas_add9.py <chunks.pkl> <repo>/levels/<level id> <city.pack>
import sys, os, json, pickle, gzip, struct, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools')); import city
from PIL import Image
src, dest_dir, pack_path = sys.argv[1], sys.argv[2], sys.argv[3]; SIZE = 4096; PAD = 3; LO = 1024
D = pickle.load(open(src, 'rb')); head, part, B, raw = city.load(pack_path); alt0 = head['alt0']; PH = head['photo']; assert abs(PH['ppm'] - D['ppm']) < 1e-6 and PH.get('lod') and PH['size'] == SIZE, (PH['ppm'], D['ppm'])
old = np.frombuffer(part['photo'], '<f4').reshape(-1, 12); have = {}
for r in old: have.setdefault((int(r[0]), int(r[1]), int(r[2])), []).append((float(r[3]), float(r[4])))
chunks = [c for c in D['chunks'] if not any(min(c['t1'], t1) - max(c['t0'], t0) > 0.02 for t0, t1 in have.get((c['b'], c['r'], c['e']), []))]
print('new chunks', len(D['chunks']), 'kept', len(chunks), 'on walls that had none; existing records', len(old), 'pages', len(PH['pages']))
cells = {}; first = len(PH['pages'])
for c in chunks: cells.setdefault((int(((c['x0'] + c['x1']) / 2 + 1650) // 400), int(((c['y0'] + c['y1']) / 2 + 1650) // 400)), []).append(c)
pages = []; info = []; DENSE = bool(os.environ.get('DENSE')); cur = None; x = y = rowh = 0      # DENSE=1: a page goes on into the next cell instead of starting a new one
for key in sorted(cells):                                                                              # (a few hundred metres of wall a district, as from Mapillary: one page each cell would be mostly empty)
    L = sorted(cells[key], key=lambda c: -c['tex'].shape[0])
    if not DENSE: cur = None; x = y = rowh = 0
    for c in L:
        t = cv2.copyMakeBorder(c['tex'], PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE); h, w = t.shape[:2]
        if cur is None or (x + w > SIZE and y + rowh + h > SIZE) or (x + w <= SIZE and y + h > SIZE):
            cur = np.zeros((SIZE, SIZE, 3), np.uint8); pages.append(cur); info.append([]); x = y = rowh = 0
        if x + w > SIZE: x = 0; y += rowh; rowh = 0
        cur[y:y + h, x:x + w] = t; c['page'] = first + len(pages) - 1; c['px'] = x + PAD; c['py'] = y + PAD; c['pw'] = w - 2 * PAD; c['ph'] = h - 2 * PAD; x += w; rowh = max(rowh, h); info[-1].append(((c['x0'] + c['x1']) / 2, (c['y0'] + c['y1']) / 2))
names, lows, pos = [], [], []
for i, p in enumerate(pages):
    m = p.any(2); p[~m] = p[m].mean(0).astype(np.uint8) if m.any() else 128; im = Image.fromarray(cv2.cvtColor(p, cv2.COLOR_BGR2RGB)); k = first + i
    im.save(os.path.join(dest_dir, 'f%d.webp' % k), 'WEBP', quality=88, method=5); im.resize((LO, LO), Image.LANCZOS).save(os.path.join(dest_dir, 'l%d.webp' % k), 'WEBP', quality=80, method=5); names.append('f%d.webp' % k); lows.append('l%d.webp' % k)
    P = np.array(info[i]); cx, cy = P.mean(0); pos.append([round(float(cx), 1), round(float(-cy), 1), round(float(np.hypot(P[:, 0] - cx, P[:, 1] - cy).max()), 1)])
print('pages added', len(pages), 'bytes', sum(os.path.getsize(os.path.join(dest_dir, n)) for n in names), 'low', sum(os.path.getsize(os.path.join(dest_dir, n)) for n in lows))
rec = np.array([[c['b'], c['r'], c['e'], c['t0'], c['t1'], c['ybot'] - alt0, c['ytop'] - alt0, c['page'], c['px'], c['py'], c['pw'], c['ph']] for c in chunks], '<f4').reshape(-1, 12)
part['photo'] = old.tobytes() + rec.tobytes(); PH['pages'] = PH['pages'] + lows; PH['hi'] = PH['hi'] + names; PH['pos'] = PH['pos'] + pos; PH['n'] = len(old) + len(chunks)
names_ = [k for k, _, _ in head['index']]; head['index'] = []; off = 0
for k in names_: head['index'].append([k, off, len(part[k])]); off += len(part[k])
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); open(pack_path, 'wb').write(gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(bytes(part[k]) for k in names_), 9, mtime=0))
print('records', PH['n'], 'length added m', round(sum(c['L'] for c in chunks)))
