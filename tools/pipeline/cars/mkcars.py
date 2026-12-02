# The cars of the streets: four low-poly models from Sketchfab (CC BY 4.0, see vendor/cars/CREDITS.md) turned into what the game loads.
# usage: python3 -I mkcars.py <folder with the four .glb> <out folder (vendor/cars)> [preview folder]
# Out: cars.json (per model: positions in metres, +Z forward, +Y up, wheels on y = 0, centred; uvs inside the model's row of the atlas, first column; triangles)
#      cars.webp (the atlas: one row per model, one column per paint of CAR_COLORS in src/07-city.js; cells of 256 px)
# Each model is brought to the real size of the car (length, width, height), its front found from where the roof sits (behind the middle
# on a hatchback), and its paint recoloured: the pixels of the body colour take each of the ten paints, keeping their light and shade.
import sys, io, json, colorsys, pathlib, numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import glb
from PIL import Image
SRC, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); PRE = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
PAINTS = [0xe9e9e6, 0xd8d9db, 0x1c1d20, 0x5a5e64, 0x9aa0a6, 0x7a1d1d, 0x1f3b66, 0xb9b2a2, 0x2e4a3a, 0xc4c7cc]      # CAR_COLORS, same order
CELL = 256
def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = a.max(-1); mn = a.min(-1); d = mx - mn; h = np.zeros_like(mx); m = d > 1e-6
    h = np.where(m & (mx == r), ((g - b) / np.where(m, d, 1)) % 6, h); h = np.where(m & (mx == g), (b - r) / np.where(m, d, 1) + 2, h); h = np.where(m & (mx == b), (r - g) / np.where(m, d, 1) + 4, h); return h * 60, np.where(mx > 0, d / np.where(mx > 0, mx, 1), 0), mx
soft = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
def m_yellow(a, h, s, v, X, Y): return soft(s, 0.35, 0.55) * soft(v, 0.2, 0.35) * (np.abs(h - 48) < 20)
def m_blue(a, h, s, v, X, Y): return soft(s, 0.18, 0.34) * (np.abs(h - 245) < 48) * soft(v, 0.08, 0.16)      # the blue of the body, and the violet the sky leaves on its bonnet
def m_silver(a, h, s, v, X, Y): return (X < 0.61) * (1 - soft(s, 0.14, 0.24)) * soft(v, 0.42, 0.56) * (1 - soft(v, 0.94, 0.985))
def m_grey(a, h, s, v, X, Y): d = np.abs(a - np.array([0.42, 0.42, 0.42])).max(-1); return (1 - soft(d, 0.07, 0.13)) * (1 - soft(s, 0.06, 0.12))
MODELS = [   # file, name, author, page, real length/width/height (m), parts kept (None: all), paint mask, how much of the photo's light and shade the paint keeps (1: all), how much shine
    ('1998_renault_clio_low_poly.glb', '1998 Renault Clio Low Poly', 'Schafter', 'https://sketchfab.com/3d-models/212ee06a46d84f5db75af96e8f30007e', (3.77, 1.64, 1.42), None, m_blue, 0.45, 0.15),      # its photo carries a bright sky on the bonnet and the roof: the light is flattened
    ('peugeot_206_1999_v2.glb', 'Peugeot 206 1999 V2', 'LEON elenaisakova248', 'https://sketchfab.com/3d-models/bc00b4937b544e739a440d013d196bd1', (3.83, 1.65, 1.43), None, m_silver, 1, 0.6),
    ('nouvelle_peugeot_208_-_lowpoly.glb', 'Nouvelle Peugeot 208 - lowpoly', 'Gruny', 'https://sketchfab.com/3d-models/3d4a1578573645de9a2915e93b7edcf7', (4.05, 1.75, 1.43), ['Circle.000', 'Cube.004', 'Cube.003', 'Plane.000', 'Sphere.001'], m_yellow, 1, 0.6),      # the file holds the car twice: the first one
    ('renault_megane_i_ps_1_low-poly.glb', 'Renault Megane I (PS 1 Low-poly)', 'aleko2144', 'https://sketchfab.com/3d-models/79157fd9f60c42138807d2c42c60228c', (4.13, 1.70, 1.42), ['Object_3'], m_grey, 1, 0.6)]
atlas = Image.new('RGB', (CELL * len(PAINTS), CELL * len(MODELS))); out = []
for row, (f, name, author, page, (L, W, H), keep, mask, gam, shn) in enumerate(MODELS):
    J, parts, image = glb.load(str(SRC / f)); parts = [p for p in parts if keep is None or any(k in p['name'] for k in keep)]
    P = np.concatenate([p['pos'] for p in parts]); UV = np.concatenate([p['uv'] for p in parts]); I = []; o = 0
    for p in parts: I.append(p['idx'] + o); o += len(p['pos'])
    I = np.concatenate(I); ext = P.max(0) - P.min(0)
    if ext[0] > ext[2]: P = np.stack([-P[:, 2], P[:, 1], P[:, 0]], 1)                         # the length goes along z
    P -= np.array([(P[:, 0].max() + P[:, 0].min()) / 2, P[:, 1].min(), (P[:, 2].max() + P[:, 2].min()) / 2]); ext = P.max(0) - P.min(0)
    P *= np.array([W / (2 * np.percentile(np.abs(P[:, 0]), 90)), H / ext[1], L / ext[2]])                  # the width is that of the body: door mirrors stick out of it
    roof = P[:, 1] > 0.72 * H
    if P[roof, 2].mean() > 0: P[:, 0] *= -1; P[:, 2] *= -1                                    # the roof of a hatchback sits behind the middle: the front is the other end, and it goes to +z
    im = Image.open(io.BytesIO(image(0))).convert('RGB').resize((CELL, CELL), Image.LANCZOS); a = np.asarray(im, np.float64) / 255; h, s, v = hsv(a); Y, X = np.mgrid[0:CELL, 0:CELL] / CELL
    m = mask(a, h, s, v, X, Y); lum = a @ np.array([0.299, 0.587, 0.114]); ref = np.median(lum[m > 0.6]) if (m > 0.6).sum() > 50 else 0.5
    for col, c in enumerate(PAINTS):
        t = np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255]) / 255; k = (np.clip(lum / ref, 0.3, 1.9) ** gam)[..., None]; shine = np.clip(lum / ref - 1.35, 0, 1)[..., None] * shn
        re = np.clip(t * np.minimum(k, 1.25) + shine, 0, 1); b = a * (1 - m[..., None]) + re * m[..., None]; atlas.paste(Image.fromarray((b * 255).round().astype(np.uint8)), (col * CELL, row * CELL))
    uv = np.stack([np.clip(UV[:, 0], 0.002, 0.998) / len(PAINTS), (row + np.clip(UV[:, 1], 0.002, 0.998)) / len(MODELS)], 1)
    out.append({'name': name, 'author': author, 'page': page, 'licence': 'CC BY 4.0', 'size': [L, W, H], 'p': [round(float(x), 3) for x in P.reshape(-1)], 'uv': [round(float(x), 5) for x in uv.reshape(-1)], 'i': [int(x) for x in I]})
    print(name, '· verts', len(P), 'tris', len(I) // 3, '· paint pixels', round(float((m > 0.5).mean()) * 100, 1), '% · ref lum', round(float(ref), 2), '· roof mean z', round(float(P[roof, 2].mean()), 2))
    if PRE:
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
        fig, ax = plt.subplots(1, 2, figsize=(9, 3)); ax[0].scatter(P[:, 2], P[:, 1], s=2); ax[0].set_aspect('equal'); ax[0].set_title(name + ' · side (front = +z, right)'); ax[1].scatter(P[:, 0], P[:, 2], s=2); ax[1].set_aspect('equal'); ax[1].set_title('top'); fig.savefig(PRE / f'side_{row}.png', dpi=70); plt.close(fig)
OUT.mkdir(parents=True, exist_ok=True); atlas.save(OUT / 'cars.webp', quality=88, method=6); json.dump({'paints': len(PAINTS), 'models': out}, open(OUT / 'cars.json', 'w'), separators=(',', ':'))
print('atlas', atlas.size, (OUT / 'cars.webp').stat().st_size, 'bytes · cars.json', (OUT / 'cars.json').stat().st_size, 'bytes')
if PRE: atlas.resize((1280, 512)).save(PRE / 'atlas.png')
