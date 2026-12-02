import math, json, numpy as np
CX, CY = 893407.82, 6246335.64; HALF = 320; N = 1280; CS = 0.5; DIR = '/home/claude/geo_in2'
import os
if os.environ.get('GEO_CFG'):                                   # another level: its meta.json gives the frame
    _m = json.load(open(os.environ['GEO_CFG'])); CX, CY = _m['center']; HALF = _m['half']; N = _m['n']; CS = _m['cs']; DIR = os.path.dirname(os.environ['GEO_CFG'])
def l93(lon, lat):
    n = 0.7256077650532670; C = 11754255.426096; xs = 700000.0; ys = 12655612.049876; e = 0.0818191910428158
    phi = math.radians(lat); lam = math.radians(lon - 3.0)
    L = math.log(math.tan(math.pi / 4 + phi / 2) * ((1 - e * math.sin(phi)) / (1 + e * math.sin(phi))) ** (e / 2)); R = C * math.exp(-n * L); g = n * lam
    return xs + R * math.sin(g) - CX, ys - R * math.cos(g) - CY
CONV = 1.7284                      # grid convergence, degrees: grid bearing = true bearing - CONV
def rasters(d=None):
    d = d or DIR
    mns = np.fromfile(d + '/mns.f32', '<f4').reshape(N, N).astype(np.float64); mnt = np.fromfile(d + '/mnt.f32', '<f4').reshape(N, N).astype(np.float64); return mns, mnt
def bil(g, x, y):
    c = np.clip((np.asarray(x) + HALF) / CS - 0.5, 0, N - 1.001); r = np.clip((HALF - np.asarray(y)) / CS - 0.5, 0, N - 1.001); c0 = np.floor(c).astype(int); r0 = np.floor(r).astype(int); fc = c - c0; fr = r - r0
    return (g[r0, c0] * (1 - fc) + g[r0, c0 + 1] * fc) * (1 - fr) + (g[r0 + 1, c0] * (1 - fc) + g[r0 + 1, c0 + 1] * fc) * fr
