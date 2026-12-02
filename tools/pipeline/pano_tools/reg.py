# Register panoramas on the LiDAR surface model by their skyline: position (x, y), camera height, heading.
import sys, json, numpy as np, cv2, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geo, sky
from scipy import ndimage as ndi
MNS, MNT = geo.rasters()      # cornices overhang and the 50 cm grid erodes roof edges: half a metre given back
HCAM = {'imajbox 360': 1.75, 'imajbox 360 HD': 1.75, 'Qoocam 3 Ultra': 2.0, 'Max': 1.8}      # checked on the pictures: the foot of the walls falls on the model's ground line
AZ = np.radians(np.arange(360.0)); R = np.concatenate([np.arange(1.0, 30, 0.5), np.arange(30, 80, 1.0), np.arange(80, 200, 2.0)])
DX, DY = np.sin(AZ)[:, None] * R[None], np.cos(AZ)[:, None] * R[None]           # grid bearings: 0 = north (y+), clockwise
def model(x, y, h):
    """Skyline elevation (deg) per grid bearing from (x, y), camera h metres above ground; NaN where the view leaves the map low."""
    px, py = x + DX, y + DY; inside = (np.abs(px) < geo.HALF - 1) & (np.abs(py) < geo.HALF - 1)
    z = geo.bil(MNS, px, py); zc = float(geo.bil(MNT, x, y)) + h
    sl = np.where(inside, (z - zc) / R[None], -9); el = np.degrees(np.arctan(sl.max(1)))
    el[(~inside[:, -1]) & (el < 6)] = np.nan
    return el
def register(img, x0, y0, az0, hs=(1.4, 1.8, 2.2, 2.6, 3.0, 3.4), span=4.0, hspan=8.0, hfine=0.2, el=None, pen=0.12):
    if el is None: el, _, _ = sky.skyline(img)
    import warnings; warnings.simplefilter('ignore', RuntimeWarning)
    obs_img = np.nanmean(np.asarray(el, np.float32)[: len(el) // 360 * 360].reshape(360, -1), 1)      # per degree of image azimuth, column 0 = heading - 180; NaN where unknown
    def obs_at(heads):                                                                                # observed skyline per grid bearing, one row per heading
        return np.stack([obs_img[np.round((np.arange(360.0) - hd + 180 - 0.5)).astype(int) % 360] if np.isnan(obs_img).any() else np.interp((np.arange(360.0) - hd + 180) % 360, np.arange(360.0) + 0.5, obs_img, period=360) for hd in heads])
    best = [99, x0, y0, hs[0], az0]
    def scan(xs, ys, hs_, heads):
        O = obs_at(heads); hp = 0.03 * np.minimum(np.abs(heads - az0), 12)
        for h in hs_:
            for x in xs:
                for y in ys:
                    mod = model(x, y, h); ok = ~np.isnan(mod)
                    if ok.sum() < 120: continue
                    c = np.nanmean(np.minimum(np.abs(O[:, ok] - mod[ok]), 10), 1) + pen * np.hypot(x - x0, y - y0) + hp; k = int(np.nanargmin(c))
                    if c[k] < best[0]: best[:] = [float(c[k]), x, y, h, float(heads[k])]
    step = 0.5 if hspan <= 10 else 1.0
    scan(np.arange(x0 - span, x0 + span + 0.01, 1.0), np.arange(y0 - span, y0 + span + 0.01, 1.0), hs, az0 + np.arange(-hspan, hspan + 0.01, step))
    _, bx, by, bh, bhd = best
    if step > 1: scan([bx], [by], [bh], bhd + np.arange(-2, 2.01, 0.5)); bhd = best[4]
    scan(np.arange(bx - 0.75, bx + 0.76, 0.25), np.arange(by - 0.75, by + 0.76, 0.25), (bh - hfine, bh, bh + hfine) if hfine else (bh,), bhd + np.arange(-0.75, 0.76, 0.25))
    c, x, y, h, hd = best; mod = model(x, y, h); o = obs_at([hd])[0]; res = o - mod; ok = ~np.isnan(res) & (np.abs(res) < 6)
    # leftover tilt of the camera: a sinusoid in the residual, in the frame of the picture (0 = straight ahead)
    rel = AZ - np.radians(hd); A = np.stack([np.cos(rel[ok]), np.sin(rel[ok]), np.ones(ok.sum())], 1); tilt = np.linalg.lstsq(A, res[ok], rcond=None)[0] if ok.sum() > 100 else np.zeros(3)
    m0 = model(x0, y0, 2.2); c0 = float(np.nanmean(np.minimum(np.abs(obs_at([az0])[0] - m0), 10)))
    return dict(x=float(x), y=float(y), h=float(h), head=float(hd), cost=float(c), cost0=c0, tilt=[float(t) for t in tilt], inl=float(ok.mean())), o, mod
if __name__ == '__main__':
    PIN = os.environ.get('PANO_IN', '/home/claude/pano_in'); meta = json.load(open(PIN + '/meta.json'))['items']; out = sys.argv[1]; done = json.load(open(out + '/done.json')) if os.path.exists(out + '/done.json') else {}; meta = [m for m in meta if m['id'] not in done]; part, parts = int(sys.argv[2]), int(sys.argv[3]); res = {}
    prior = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else None           # per collection: camera height and heading offset from a first pass
    for i, a in enumerate(meta):
        if i % parts != part: continue
        img = cv2.imread(PIN + '/%s.jpg' % a['id']); x0, y0 = geo.l93(a['lon'], a['lat']); az0 = a['az'] - geo.CONV; pro = a['model'].startswith('imajbox')
        r, o, mod = register(img, x0, y0, az0, hs=(HCAM.get(a['model'], 2.0),), span=4.0 if pro else 12.0, hspan=3.0 if pro else 30.0, hfine=0, pen=0.12 if pro else 0.04)
        r.update(x0=x0, y0=y0, az0=az0, col=a['col'], model=a['model'], t=a.get('t', '')); res[a['id']] = r
        if len(res) % 10 == 0: print(part, len(res), flush=True)
    json.dump(res, open('%s/reg_%d_%d.json' % (out, part, len(done)), 'w'))
