# Pack the wall textures into atlas pages and add the index to the city pack.
import sys, os, json, pickle, gzip, struct, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city
from PIL import Image
src, dest_dir, pack_path = sys.argv[1], sys.argv[2], sys.argv[3]; SIZE = 4096; PAD = 3; Q = int(sys.argv[4]) if len(sys.argv) > 4 else 82
D = pickle.load(open(src, 'rb')); chunks = D['chunks']; chunks.sort(key=lambda c: -c['tex'].shape[0])
pages = []; cur = None; x = y = rowh = 0
def newpage():
    global cur, x, y, rowh
    cur = np.zeros((SIZE, SIZE, 3), np.uint8); pages.append(cur); x = y = rowh = 0
newpage()
for c in chunks:
    t = cv2.copyMakeBorder(c['tex'], PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE); h, w = t.shape[:2]
    if x + w > SIZE: x = 0; y += rowh; rowh = 0
    if y + h > SIZE: newpage()
    cur[y:y + h, x:x + w] = t; c['page'] = len(pages) - 1; c['px'] = x + PAD; c['py'] = y + PAD; c['pw'] = w - 2 * PAD; c['ph'] = h - 2 * PAD; x += w; rowh = max(rowh, h)
last_used = y + rowh; print('pages', len(pages), 'last page rows used', last_used)
os.makedirs(dest_dir, exist_ok=True)
for f in os.listdir(dest_dir):
    if f.startswith('f') and f.endswith('.webp'): os.remove(os.path.join(dest_dir, f))
names = []
for i, p in enumerate(pages):
    # empty pixels take the average colour so that mip levels do not darken the edges
    m = p.any(2); p[~m] = p[m].mean(0).astype(np.uint8) if m.any() else 128
    nm = 'f%d.webp' % i; Image.fromarray(cv2.cvtColor(p, cv2.COLOR_BGR2RGB)).save(os.path.join(dest_dir, nm), 'WEBP', quality=Q, method=6); names.append(nm); print(nm, os.path.getsize(os.path.join(dest_dir, nm)))
head, part, B, raw = city.load(pack_path); alt0 = head['alt0']
rec = np.array([[c['b'], c['r'], c['e'], c['t0'], c['t1'], c['ybot'] - alt0, c['ytop'] - alt0, c['page'], c['px'], c['py'], c['pw'], c['ph']] for c in chunks], '<f4')
blobs = [(k, part[k]) for k, _, _ in head['index'] if k != 'photo'] + [('photo', rec.tobytes())]
head['photo'] = dict(dir='levels/marseille/', pages=names, size=SIZE, ppm=D['ppm'], n=len(chunks)); head['index'] = []; off = 0
for k, v in blobs: head['index'].append([k, off, len(v)]); off += len(v)
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); out = struct.pack('<I', len(hj)) + hj + b''.join(v for _, v in blobs)
gz = gzip.compress(out, 9, mtime=0); open(pack_path, 'wb').write(gz); print('pack gz', len(gz), 'chunks', len(chunks))
