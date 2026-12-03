# Small copies of the three big pictures of the pack, for the light build on phones (decoding an 8192 px picture takes 270 MB before it can be shrunk):
# ortho_m (4096 px JPEG), road_m and paint_m (2048 px PNG).
import sys, os, io, json, gzip, struct
sys.path.insert(0, os.environ.get('PANO_TOOLS', '/home/claude/pano_tools')); os.environ.setdefault('GEO_CFG', os.environ.get('BB8_WORK', '/home/claude/bb8/a') + '/in/meta.json')
import city
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
pack = sys.argv[1]; head, part, B, _ = city.load(pack)
def enc(im, fmt, **kw): b = io.BytesIO(); im.save(b, fmt, **kw); return b.getvalue()
o = Image.open(io.BytesIO(part['ortho'])).convert('RGB'); part['ortho_m'] = enc(o.resize((4096, 4096), Image.LANCZOS), 'JPEG', quality=86, optimize=True); del o
r = Image.open(io.BytesIO(part['roadmask'])).convert('RGB'); part['road_m'] = enc(r.resize((2048, 2048), Image.BOX), 'PNG', optimize=True); del r
p = Image.open(io.BytesIO(part['paintmask'])).convert('L'); part['paint_m'] = enc(p.resize((2048, 2048), Image.BOX), 'PNG', optimize=True); del p
names = [k for k, _, _ in head['index'] if k not in ('ortho_m', 'road_m', 'paint_m')] + ['ortho_m', 'road_m', 'paint_m']; head['index'] = []; off = 0
for k in names: head['index'].append([k, off, len(part[k])]); off += len(part[k])
hj = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); z = gzip.compress(struct.pack('<I', len(hj)) + hj + b''.join(bytes(part[k]) for k in names), 9, mtime=0); open(pack, 'wb').write(z)
print('lite copies MB', {k: round(len(part[k]) / 1e6, 2) for k in ('ortho_m', 'road_m', 'paint_m')}, 'pack gz MB', round(len(z) / 1e6, 1))
