# The frame the façade stage needs (registration and projection), rebuilt from a published pack alone: no raw IGN data is fetched.
# The pack carries its surface model, ground model and building numbers at 1.5 m (parts dsm, dtm, ids: u16; heights = value / 100 + zmin,
# absolute). Written out as the working folders reg9.py and project.py read:
#   <work>/in15/  meta.json (centre in Lambert-93, half, n, cs), mns.f32, mnt.f32      to register by (GEO_CFG=<work>/in15/meta.json)
#   <work>/in15v/ the same with the surface model eroded by one cell                    to project by: at 1.5 m the roof edges overhang
#                                                                                        the walls by a cell and hide them from every camera
#   <work>/in/cls.png   an all-grey classification (no bridge known)
#   <work>/out/stage1.npz   ids
# First done by hand for the quays of the Vieux-Port (2 December 2026); this is that, kept. usage: frame9.py <city.pack> <work dir>
import sys, os, json, gzip, struct, numpy as np
from scipy import ndimage as ndi
from PIL import Image
CX0, CY0 = 893107.82, 6247205.64                                  # the centre of the first district of Marseille global, Lambert-93
pack, W = sys.argv[1], sys.argv[2]
raw = gzip.decompress(open(pack, 'rb').read()); hl = struct.unpack_from('<I', raw, 0)[0]; H = json.loads(raw[4:4 + hl]); P = {k: raw[4 + hl + o:4 + hl + o + n] for k, o, n in H['index']}
n, cs, half = H['n'], H['cs'], H['half']; off = (H.get('district') or {}).get('off') or [0, 0]
g = lambda k: np.frombuffer(P[k], '<u2').reshape(n, n)
mns = g('dsm') / 100.0 + H['zmin']; mnt = g('dtm') / 100.0 + H['zmin']; ids = g('ids').astype(np.int32)
meta = dict(center=[CX0 + off[0], CY0 + off[1]], half=half, n=n, cs=cs)
for d, s in (('in15', mns), ('in15v', ndi.grey_erosion(mns, size=(3, 3)))):
    os.makedirs(os.path.join(W, d), exist_ok=True); json.dump(meta, open(os.path.join(W, d, 'meta.json'), 'w')); s.astype('<f4').tofile(os.path.join(W, d, 'mns.f32')); mnt.astype('<f4').tofile(os.path.join(W, d, 'mnt.f32'))
os.makedirs(os.path.join(W, 'in'), exist_ok=True); os.makedirs(os.path.join(W, 'out'), exist_ok=True); os.makedirs(os.path.join(W, 'reg'), exist_ok=True); os.makedirs(os.path.join(W, 'pano'), exist_ok=True)
Image.fromarray(np.full((2 * int(half), 2 * int(half), 3), 128, np.uint8)).save(os.path.join(W, 'in', 'cls.png'))
np.savez_compressed(os.path.join(W, 'out', 'stage1.npz'), ids=ids)
print(H['name'], 'centre', meta['center'], 'half', half, 'n', n, 'buildings', len(H['buildings']), 'height range', round(float(mnt.min()), 1), round(float(mns.max()), 1), 'built cells', int((ids > 0).sum()))
