# Shared helpers for the Mapillary façade work (4 December 2026).
# The owner's token is read from ~/.config/tarpin/mapillary_token and handed to curl on its standard input (a config read from '-'),
# so it never appears on a command line, in a log or in a file of the repository. Python's SSL fails on the owner's Mac: curl fetches.
# Signed image URLs (thumb_*_url) carry parameters: they are passed to curl the same way and never written anywhere.
import os, json, zlib, struct, subprocess, math
TOKEN_FILE = os.path.expanduser('~/.config/tarpin/mapillary_token')
CX0, CY0 = 893107.82, 6247205.64                       # centre of the first district of Marseille global, Lambert-93 (as frame9.py)


def _token():
    return open(TOKEN_FILE).read().strip()


def _curl(url, out=None, auth=True, timeout=120):
    cfg = 'url = "%s"\n' % url.replace('"', '%22')
    if auth:
        cfg += 'header = "Authorization: OAuth %s"\n' % _token()
    cfg += 'silent\nshow-error\nfail\nlocation\nmax-time = %d\nretry = 3\nretry-delay = 2\n' % timeout
    if out:
        cfg += 'output = "%s"\n' % out
    p = subprocess.run(['curl', '-K', '-'], input=cfg.encode(), capture_output=True)
    if p.returncode != 0:                                # the message is cut before any query string: no signed parameter, no token
        raise RuntimeError('curl failed (%d): %s' % (p.returncode, p.stderr.decode(errors='replace')[:200].split('?')[0]))
    return p.stdout


def graph(path, **params):
    from urllib.parse import urlencode
    return json.loads(_curl('https://graph.mapillary.com/' + path + ('?' + urlencode(params) if params else '')))


def fetch_image(url, out):
    """An image URL the API gave (signed CDN link): no token sent with it."""
    _curl(url, out=out, auth=False, timeout=300)


def pack_head(path):
    """Header of a district pack, whole or cut in parts (city.pack.00…): its JSON head is at the front of the gzip stream."""
    f = path if os.path.exists(path) else path + '.00'
    d = zlib.decompressobj(16 + zlib.MAX_WBITS); raw = b''; fh = open(f, 'rb')
    while True:
        raw += d.decompress(fh.read(1 << 20))
        if len(raw) >= 4 and len(raw) >= 4 + struct.unpack_from('<I', raw, 0)[0]:
            break
    hl = struct.unpack_from('<I', raw, 0)[0]
    return json.loads(raw[4:4 + hl])


def frame(level_dir):
    """Centre (Lambert-93), half size (m) and header of a district's pack."""
    H = pack_head(os.path.join(level_dir, 'city.pack')); off = (H.get('district') or {}).get('off') or [0, 0]
    return CX0 + off[0], CY0 + off[1], H['half'], H


def district_box(repo, lid):
    """The district's own box (game-src/20-districts.js: game units of 4 m, x east, z south) in Lambert-93 metres: x0, y0, x1, y1.
    A pack's square frame is larger than the box, and its surface model is empty outside the box (a camera there sees no building)."""
    import re
    src = open(os.path.join(repo, 'game-src', '20-districts.js')).read()
    m = re.search(r"id: '%s', off: \[[^\]]*\], box: \[([^\]]*)\]" % re.escape(lid), src); b = [float(v) * 4 for v in m.group(1).split(',')]
    return CX0 + b[0], CY0 - b[3], CX0 + b[2], CY0 - b[1]


_N = 0.7256077650532670; _C = 11754255.426096; _XS = 700000.0; _YS = 12655612.049876; _E = 0.0818191910428158


def l93(lon, lat):
    phi = math.radians(lat); lam = math.radians(lon - 3.0)
    L = math.log(math.tan(math.pi / 4 + phi / 2) * ((1 - _E * math.sin(phi)) / (1 + _E * math.sin(phi))) ** (_E / 2)); R = _C * math.exp(-_N * L); g = _N * lam
    return _XS + R * math.sin(g), _YS - R * math.cos(g)


def l93_inv(x, y):
    """Lambert-93 to lon, lat (degrees)."""
    dx, dy = x - _XS, _YS - y; R = math.hypot(dx, dy); g = math.atan2(dx, dy); L = -math.log(R / _C) / _N
    phi = 2 * math.atan(math.exp(L)) - math.pi / 2
    for _ in range(12):
        phi = 2 * math.atan(((1 + _E * math.sin(phi)) / (1 - _E * math.sin(phi))) ** (_E / 2) * math.exp(L)) - math.pi / 2
    return math.degrees(g / _N) + 3.0, math.degrees(phi)


def rodrigues(v):
    """Angle-axis vector to a rotation matrix (computed_rotation: world to camera)."""
    import numpy as _np
    v = _np.asarray(v, float); t = _np.linalg.norm(v)
    if t < 1e-12: return _np.eye(3)
    k = v / t; K = _np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return _np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
