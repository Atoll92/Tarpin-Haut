# A district of bb9: wall textures packed by 400 m cells, each page in two sizes: a small one always loaded, the full one fetched when the drone is near.
# The atlas of bb8 with the level's folder read from the arguments. usage: atlas9.py <chunks.pkl> <repo>/levels/<level id> <city.pack>
import sys, os, json, pickle, gzip, struct, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools')); import city
from PIL import Image
src, dest_dir, pack_path = sys.argv[1], sys.argv[2], sys.argv[3]; SIZE = 4096; PAD = 3; LO = 1024
D = pickle.load(open(src, 'rb')); chunks = D['chunks']; cells = {}
for c in chunks: cells.setdefault((int(((c['x0'] + c['x1']) / 2 + 1650) // 400), int(((c['y0'] + c['y1']) / 2 + 1650) // 400)), []).append(c)
pages = []; info = []; DENSE = bool(os.environ.get('DENSE')); cur = None; x = y = rowh = 0      # DENSE=1: a page goes on into the next cell (few walls a district: no half-empty pages)
for key in sorted(cells):
    L = sorted(cells[key], key=lambda c: -c['tex'].shape[0])
    if not DENSE: cur = None; x = y = rowh = 0
    for c in L:
        t = cv2.copyMakeBorder(c['tex'], PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE); h, w = t.shape[:2]
        if cur is None or (x + w > SIZE and y + rowh + h > SIZE) or (x + w <= SIZE and y + h > SIZE):
            cur = np.zeros((SIZE, SIZE, 3), np.uint8); pages.append(cur); info.append([]); x = y = rowh = 0
        if x + w > SIZE: x = 0; y += rowh; rowh = 0
        cur[y:y + h, x:x + w] = t; c['page'] = len(pages) - 1; c['px'] = x + PAD; c['py'] = y + PAD; c['pw'] = w - 2 * PAD; c['ph'] = h - 2 * PAD; x += w; rowh = max(rowh, h); info[-1].append(((c['x0'] + c['x1']) / 2, (c['y0'] + c['y1']) / 2))
os.makedirs(dest_dir, exist_ok=True)
for f in os.listdir(dest_dir):
    if f[0] in 'fl' and f.endswith('.webp'): os.remove(os.path.join(dest_dir, f))
names, lows, pos = [], [], []
for i, p in enumerate(pages):
    m = p.any(2); p[~m] = p[m].mean(0).astype(np.uint8) if m.any() else 128; im = Image.fromarray(cv2.cvtColor(p, cv2.COLOR_BGR2RGB))
    im.save(os.path.join(dest_dir, 'f%d.webp' % i), 'WEBP', quality=88, method=5); im.resize((LO, LO), Image.LANCZOS).save(os.path.join(dest_dir, 'l%d.webp' % i), 'WEBP', quality=80, method=5); names.append('f%d.webp' % i); lows.append('l%d.webp' % i)
    P = np.array(info[i]); cx, cy = P.mean(0); pos.append([round(float(cx), 1), round(float(-cy), 1), round(float(np.hypot(P[:, 0] - cx, P[:, 1] - cy).max()), 1)])
print('pages', len(pages), 'bytes', sum(os.path.getsize(os.path.join(dest_dir, n)) for n in names), 'low', sum(os.path.getsize(os.path.join(dest_dir, n)) for n in lows))
head, part, B, raw = city.load(pack_path); alt0 = head['alt0']
rec = np.array([[c['b'], c['r'], c['e'], c['t0'], c['t1'], c['ybot'] - alt0, c['ytop'] - alt0, c['page'], c['px'], c['py'], c['pw'], c['ph']] for c in chunks], '<f4')
blobs = [(k, part[k]) for k, _, _ in head['index'] if k != 'photo'] + [('photo', rec.tobytes())]
head['photo'] = dict(dir='levels/%s/' % os.path.basename(os.path.normpath(dest_dir)), pages=lows, hi=names, pos=pos, lod=True, size=SIZE, ppm=D['ppm'], n=len(chunks)); head['index'] = []; off = 0
for k, v in blobs: head['index'].append([k, off, len(v)]); off += len(v)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); out = struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs)
open(pack_path, 'wb').write(gzip.compress(out, 9, mtime=0)); print('chunks', len(chunks), 'length m', round(sum(c['L'] for c in chunks)))
