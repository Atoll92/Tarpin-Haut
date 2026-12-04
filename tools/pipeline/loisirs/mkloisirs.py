# levels/global/loisirs.json: the data of game-src/60-loisirs.js (paragliders over the calanques, the horses of the hippodrome Borély,
# the surfers of the plage de l'Huveaune, the Grande Roue of the Escale Borély).
#   usage: mkloisirs.py <levels folder> <overpass answer.json> <out.json> [--png relief.png]
# The Overpass answer (OpenStreetMap, ODbL): leisure=pitch + sport=free_flying (the take-offs), attraction=big_wheel, over 43.19–43.30 N, 5.30–5.50 E.
# Metres of the frame of Marseille global (x east, z south, from its centre), altitudes in metres (NGF, as the packs).
#   relief   the ground of the calanques on a 25 m grid (the districts' own ground model inside their boxes, their 20 m context beyond),
#            u16 decimetres, base64: the paragliders plan and fly on it whatever districts are built
#   sites    the free-flying take-offs of OpenStreetMap inside the relief
#   piste    the centre line of the sand track of the hippodrome, traced on the packs' aerial photograph, with the ground's altitude
#   roue     the wheel: centre of its base, altitude, direction of its plane
#   surf     the line-up and the shore of the plage de l'Huveaune, traced on the photograph
import sys, gzip, struct, json, glob, os, base64, numpy as np
from pyproj import Transformer
L, osmf, outf = sys.argv[1:4]
def load(d):
    p = f'{L}/{d}/city.pack'
    b = open(p, 'rb').read() if os.path.exists(p) else b''.join(open(f, 'rb').read() for f in sorted(glob.glob(p + '.[0-9][0-9]')))
    raw = gzip.decompress(b); hl = struct.unpack_from('<I', raw, 0)[0]; H = json.loads(raw[4:4 + hl]); I = {k: (o, n) for k, o, n in H['index']}
    return H, (lambda k: raw[4 + hl + I[k][0]: 4 + hl + I[k][0] + I[k][1]])
T = Transformer.from_crs(4326, 2154, always_xy=True); cx, cy = T.transform(5.378697, 43.297838)      # the centre of Marseille global (its pack's lonlat)
def xz(lon, lat): x, y = T.transform(lon, lat); return x - cx, cy - y
X0, Z0, X1, Z1, CS = -4300, 6400, 1500, 10800, 25
nx, nz = (X1 - X0) // CS, (Z1 - Z0) // CS; R = np.full((nz, nx), np.nan); gx = X0 + (np.arange(nx) + 0.5) * CS; gz = Z0 + (np.arange(nz) + 0.5) * CS
packs = {}
def pack(d):
    if d not in packs:
        H, part = load(d); n = H['n']; off = H.get('district', {}).get('off', [0, 0]); C = H['ctx']
        packs[d] = dict(H=H, ox=off[0], oz=-off[1], dtm=np.frombuffer(part('dtm'), '<u2').reshape(n, n) / 100 + H['zmin'], ctx=np.frombuffer(part('ctx'), '<u2').reshape(C['n'], C['n']) / 10 + C['zmin'])
    return packs[d]
def ground(d, x, z):                                                           # the district's own ground at a point (bilinear), None outside its box
    P = pack(d); H = P['H']; S = H['S']; b = H['box']; lx, lz = x - P['ox'], z - P['oz']
    if not (b[0] * S <= lx <= b[2] * S and b[1] * S <= lz <= b[3] * S): return None
    n = H['n']; fc = min(max((lx + H['half']) / H['cs'] - 0.5, 0), n - 1.001); fr = min(max((lz + H['half']) / H['cs'] - 0.5, 0), n - 1.001); c, r = int(fc), int(fr); a, bb = fc - c, fr - r; D = P['dtm']
    return float((D[r, c] * (1 - a) + D[r, c + 1] * a) * (1 - bb) + (D[r + 1, c] * (1 - a) + D[r + 1, c + 1] * a) * bb)
for d in ['global-cal1', 'global-cal2', 'global-cal0', 'global-ile1', 'global-s5']:      # the 20 m context first (the first pack that covers a cell)
    P = pack(d); C = P['H']['ctx']; m = C['n']
    for r in range(nz):
        rr = int((gz[r] - P['oz'] + C['half']) / C['cs'])
        if not 0 <= rr < m: continue
        cc = ((gx - P['ox'] + C['half']) / C['cs']).astype(int); ok = (cc >= 0) & (cc < m) & np.isnan(R[r]); R[r, ok] = P['ctx'][rr, cc[ok]]
for d in ['global-cal0', 'global-cal1', 'global-cal2', 'global-ile1', 'global-s5']:      # then each district's own ground, the mean of a 25 m cell
    P = pack(d); H = P['H']; S = H['S']; b = H['box']; n = H['n']; k = int(round(CS / H['cs']))
    for r in range(nz):
        lz = gz[r] - P['oz']
        if not (b[1] * S <= lz - CS / 2 and lz + CS / 2 <= b[3] * S): continue
        r0 = int((lz - CS / 2 + H['half']) / H['cs'])
        for c in range(nx):
            lx = gx[c] - P['ox']
            if not (b[0] * S <= lx - CS / 2 and lx + CS / 2 <= b[2] * S): continue
            c0 = int((lx - CS / 2 + H['half']) / H['cs']); R[r, c] = P['dtm'][r0:r0 + k, c0:c0 + k].mean()
R = np.nan_to_num(R, nan=0.0); R[R < 0.6] = 0
osm = json.load(open(osmf))['elements']; sites = []; roue = None
for e in osm:
    t = e.get('tags', {}); g = e.get('geometry')
    if not g: continue
    pts = np.array([xz(p['lon'], p['lat']) for p in g])
    if t.get('sport') == 'free_flying':
        x, z = pts[:-1].mean(0)
        if X0 + 200 < x < X1 - 200 and Z0 + 200 < z < Z1 - 200: sites.append({'nom': t.get('name', ''), 'x': round(float(x), 1), 'z': round(float(z), 1), 'alt': round(float(R[int((z - Z0) / CS), int((x - X0) / CS)]), 1)})
    if t.get('attraction') == 'big_wheel':
        # the outline is a platform and a long thin bar: the wheel's plane is the bar (the outline's longest direction)
        c = (pts[:-1].min(0) + pts[:-1].max(0)) / 2; q = pts[:-1] - pts[:-1].mean(0); w, v = np.linalg.eigh(q.T @ q); d = v[:, 1]; span = (q @ d).max() - (q @ d).min()
        roue = {'x': round(float(c[0]), 1), 'z': round(float(c[1]), 1), 'dir': [round(float(d[0]), 4), round(float(d[1]), 4)], 'empreinte': round(float(span), 1)}
def alt(x, z):
    for d in ['global-s4', 'global-s6', 'global-s2', 'global-s3']:
        g = ground(d, x, z)
        if g is not None: return round(g, 2)
    return 2.0
if roue: roue['alt'] = alt(roue['x'], roue['z'])
# the sand track, clockwise on the map from its north end (traced on the photographs of global-s2, -s3, -s4, -s6 at 0.5 m a pixel)
PISTE = [(60, 4186), (100, 4191), (135, 4207.5), (165, 4235), (212.5, 4300), (262.5, 4400), (302.5, 4500), (330, 4560), (337.5, 4610), (330, 4655), (300, 4700), (250, 4725), (200, 4730), (150, 4715), (120, 4687.5),
         (80, 4600), (36, 4500), (0, 4400), (-29, 4300), (-42.5, 4250), (-32.5, 4215), (0, 4192.5), (30, 4186)]
out = {'src': 'Relief: IGN LiDAR HD and RGE ALTI through the packs (Licence Ouverte 2.0). Take-offs and wheel: © OpenStreetMap contributors (ODbL). Track and surf: traced on the BD ORTHO (IGN).',
       'relief': {'x0': X0, 'z0': Z0, 'cs': CS, 'nx': int(nx), 'nz': int(nz), 'h': base64.b64encode(np.round(R * 10).astype('<u2').tobytes()).decode()},
       'sites': sites, 'roue': roue,
       'piste': {'pts': [[x, z, alt(x, z)] for x, z in PISTE], 'large': 22, 'arrivee': [62, 4560]},
       'surf': {'large': [-345, 4340, -328, 4460], 'rive': [-232, 4335, -205, 4455], 'plage': [[-205, 4300], [-196, 4400], [-178, 4460]]}}
json.dump(out, open(outf, 'w'), separators=(',', ':'))
print('relief', nx, 'x', nz, 'max', round(float(R.max()), 1), 'sites', [(s['nom'], s['x'], s['z'], s['alt']) for s in sites], 'roue', roue, 'piste alt', [p[2] for p in out['piste']['pts']], os.path.getsize(outf), 'bytes')
if '--png' in sys.argv:
    from PIL import Image, ImageDraw
    im = Image.fromarray(np.clip(R / R.max() * 255, 0, 255).astype(np.uint8)).convert('RGB').resize((nx * 4, nz * 4), Image.NEAREST); d = ImageDraw.Draw(im)
    for s in sites: px, pz = (s['x'] - X0) / CS * 4, (s['z'] - Z0) / CS * 4; d.ellipse([px - 5, pz - 5, px + 5, pz + 5], outline=(255, 0, 0), width=2); d.text((px + 8, pz - 6), s['nom'], fill=(255, 255, 0))
    im.save(sys.argv[sys.argv.index('--png') + 1])
