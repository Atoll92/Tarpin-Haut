#!/usr/bin/env python3
# The chimney stacks and the roof housings of a district, read from its own pack (4 December 2026; game-src/58-toits-cheminees-lidar.js draws them).
# Nothing is downloaded: the pack's photograph (`ortho`), its surface model (`dsm`), its building numbers (`ids`), its outlines and its sun.
#
#   python3 tools/pipeline/toits/mktoits.py <repo> <district>... [--sheet DIR] [--dry]
#   python3 tools/pipeline/toits/mktoits.py <repo> all            every levels/global* that has a pack
#
# Writes levels/<district>/toits.bin: 'TOIT', u8 version (1), u8 0, u16 0, u32 count, then 8 bytes an item:
#   i16 x, i16 z   decimetres from the centre of the pack's frame (x east, z south: the engine's axes × S)
#   u8 yaw         bits 0-6: the long side's direction, yaw = v × pi / 128 (an object is its own half-turn); bit 7: 1 = a « probable » stack (below)
#   u8 length, u8 width   decimetres
#   u8 h           bits 0-6: height above the roof in steps of 5 cm; bit 7: 1 = a housing (a box), 0 = a chimney stack
#
# Why the photograph and not the surface model alone (the first brief): at the pack's 1.5 m cells a chimney of 0.5 × 1.2 m hardly moves a
# cell, and what stands 0.8 m over the 3 × 3 median of its building is, on contact sheets, mostly the corner of a set-back storey, a
# courtyard wall or the edge of a footprint (58 % of the 10 768 small blobs of the centre have three high neighbours: a plateau's corner).
# The photograph (0.40 m a pixel in the centre) shows each stack as a pale spot on the tiles with its shadow beside it, away from the sun.
#   stack    a pale spot (2 to 16 px, at most 2.8 m long) on a tiled roof (red over blue round it), roof all round within 1.2 m, a
#            shadow on its far side from the pack's sun, sunlit roof on its near side, and nothing else dark round that shadow (so the
#            copings of party walls and the steps between two roofs, whose shadow runs on, are left out). Height: what the surface
#            model saw there when it saw something (0.6 to 3.5 m over the roof round it), else the shadow's length × tan(sun's elevation).
#            The sun of the photograph is read from the picture itself (the commonest side on which the spots have their dark neighbour).
#            Direction: the spot's own long axis when it has one, else the nearest edge of the building's outline.
#   housing  on a flat building (60 % of its cells within 0.5 m of their median), a compact patch of 3 to 40 cells standing 1.6 to 4.5 m over
#            that level, off the footprint's edge: a lift or stair head. A box of the patch's extent along the building's longest edge.
#   probable a dark spot of 2 to 12 px alone on the tiles (nothing else dark within 1.8 m, roof all round), not within 2.3 m of a stack found
#            above: the shadow and sooty top of a stack whose render the photograph does not show pale, or a roof window. The stack is
#            set at the spot's sunny end. The engine draws them unless TOIT.probable is false.
# --sheet DIR writes <district>-souches.jpg and <district>-edicules.jpg: crops of the photograph round 48 random items, for the eye.
import sys, os, json, gzip, struct, io, math, random, collections
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
args = [a for a in sys.argv[1:] if not a.startswith('--')]; REPO = args[0]; DRY = '--dry' in sys.argv
SHEET = sys.argv[sys.argv.index('--sheet') + 1] if '--sheet' in sys.argv else None
if SHEET: args.remove(SHEET)
ids_ = args[1:]
if ids_ == ['all']: ids_ = sorted(d for d in os.listdir(os.path.join(REPO, 'levels')) if d.startswith('global') and (os.path.exists(os.path.join(REPO, 'levels', d, 'city.pack')) or os.path.exists(os.path.join(REPO, 'levels', d, 'city.pack.parts.json'))))

def pack(d):
    p = os.path.join(REPO, 'levels', d, 'city.pack')
    if os.path.exists(p): raw = gzip.decompress(open(p, 'rb').read())
    else:
        m = json.load(open(os.path.join(REPO, 'levels', d, 'city.pack.parts.json'))); raw = gzip.decompress(b''.join(open(os.path.join(REPO, 'levels', d, q['file']), 'rb').read() for q in m['parts']))
    hl = struct.unpack('<I', raw[:4])[0]; h = json.loads(raw[4:4 + hl]); return h, {k: raw[4 + hl + o:4 + hl + o + l] for k, o, l in h['index']}
def box(a, r):                                                              # mean over (2r+1)² by cumulative sums
    p = np.pad(a, ((r + 1, r), (r + 1, r)), mode='edge').astype(np.float64).cumsum(0).cumsum(1); s = 2 * r + 1
    return ((p[s:, s:] - p[:-s, s:] - p[s:, :-s] + p[:-s, :-s]) / (s * s)).astype(np.float32)
def comps(mask, eight):
    ys, xs = np.nonzero(mask); S = set(zip(ys.tolist(), xs.tolist())); seen = set(); out = []
    nb = ((1, 0), (-1, 0), (0, 1), (0, -1)) + (((1, 1), (-1, -1), (1, -1), (-1, 1)) if eight else ())
    for c in S:
        if c in seen: continue
        st = [c]; seen.add(c); b = []
        while st:
            y, x = st.pop(); b.append((y, x))
            for dy, dx in nb:
                q = (y + dy, x + dx)
                if q in S and q not in seen: seen.add(q); st.append(q)
        out.append(b)
    return out

def district(d):
    h, part = pack(d); n = h['n']; cs = h['cs']; half = h['half']; CU = h.get('cu', 100)
    ids = np.frombuffer(part['ids'], '<u2').reshape(n, n); dsm = np.frombuffer(part['dsm'], '<u2').reshape(n, n).astype(np.float32) / 100
    im = Image.open(io.BytesIO(part['ortho'])).convert('RGB'); W0 = im.size[0]; mpp0 = 2 * half / W0
    if mpp0 < 0.36: im = im.resize((int(round(2 * half / 0.4)),) * 2, Image.LANCZOS)      # the rules below are written in pixels of 0.4 m
    W = im.size[0]; k = W / n; mpp = 2 * half / W; A = np.asarray(im)
    sun = h.get('sun') or {'az': 200, 'el': 55}; az = math.radians(sun['az'] + 180); SX, SY = math.sin(az), -math.cos(az); tanel = math.tan(math.radians(sun['el']))      # the shadow's way in the picture (x east, y south)
    # outlines, metres from the centre (x east, z south), and the longest edge of each building
    co = np.frombuffer(part['coords'], '<i2').astype(np.float32) / CU; rings = []; ci = 0
    for eave, base, floors, usage, lens in h['buildings']:
        rs = []
        for ln in lens: rs.append([(co[ci + 2 * j], -co[ci + 2 * j + 1]) for j in range(ln)]); ci += 2 * ln
        rings.append(rs)
    def edge_yaw(bi, x, z, longest=False):
        best = None
        for r in rings[bi]:
            for j in range(len(r)):
                a, b = r[j], r[(j + 1) % len(r)]; ex, ez = b[0] - a[0], b[1] - a[1]; L2 = ex * ex + ez * ez
                if L2 < 0.04: continue
                if longest: sc = -L2
                else: t = min(1, max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / L2)); sc = (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2
                if best is None or sc < best[0]: best = (sc, math.atan2(ez, ex))
        return best[1] if best else 0.0
    # same-building medians of the surface model
    def stack9(a, r): return np.stack([np.roll(np.roll(a, dr, 0), dc, 1) for dr in range(-r, r + 1) for dc in range(-r, r + 1)])
    si = stack9(ids, 1); inner = (si == ids[None]).all(0) & (ids > 0)
    s5 = stack9(dsm, 2); i5 = stack9(ids, 2) == ids[None]; med5 = np.nanmedian(np.where(i5, s5, np.nan), 0); del s5, i5
    max3 = stack9(dsm, 1).max(0)
    out = []; stats = collections.Counter()
    # ---- stacks, from the photograph
    T, M, R = 1024, 24, max(3, int(round(3.0 / mpp))); r12 = max(1, int(round(1.2 / mpp))); stacks = []
    def scan(probe):
        for ty in range(0, W, T):
            for tx in range(0, W, T):
                y0, x0, y1, x1 = max(0, ty - M), max(0, tx - M), min(W, ty + T + M), min(W, tx + T + M)
                rr = np.clip(((np.arange(y0, y1) + 0.5) / k).astype(int), 0, n - 1); cc = np.clip(((np.arange(x0, x1) + 0.5) / k).astype(int), 0, n - 1)
                roofm = (ids[np.ix_(rr, cc)] > 0).astype(np.float32)
                if roofm.sum() < 50: continue
                a = A[y0:y1, x0:x1].astype(np.float32); L = a.sum(2) / 3; rb = a[..., 0] - a[..., 2]
                Lm = box(L, R); rbm = box(rb, R); rf = box(roofm, r12)
                bright = (L - Lm > 7) & (rbm > 16) & (rb < rbm - 4) & (rf > 0.999)
                Hh, Ww = L.shape
                for b in comps(bright, True):
                    stats['spots'] += not probe
                    if len(b) > 16: continue
                    py = np.array([p[0] for p in b], np.float32); px = np.array([p[1] for p in b], np.float32); cy, cx = float(py.mean()), float(px.mean())
                    if not (ty <= cy + y0 < ty + T and tx <= cx + x0 < tx + T): continue
                    if max(float(L[p] - Lm[p]) for p in b) < (16 if len(b) < 2 else 11): stats['faint'] += not probe; continue
                    if len(b) >= 3:
                        w, v = np.linalg.eigh(np.cov(np.stack([px - cx, py - cy]))); ln = 4 * math.sqrt(max(w[1], 0.08)); wd = 4 * math.sqrt(max(w[0], 0.08)); yaw = math.atan2(v[1, 1], v[0, 1])
                    elif len(b) == 2: yaw = math.atan2(py[1] - py[0], px[1] - px[0]); ln, wd = 2.2, 1.2
                    else: yaw = 0.0; ln, wd = 1.3, 1.3
                    if ln * mpp > 2.8: stats['long'] += not probe; continue
                    if probe:                                                # which way do the shadows fall? the darkest of 16 directions round each spot
                        m0 = float(Lm[int(round(cy)), int(round(cx))]); best = (0, -1)
                        for q in range(16):
                            an = q * math.pi / 8; t = max(ln, wd) / 2 + 1.5; yy = int(round(cy + math.sin(an) * t)); xx = int(round(cx + math.cos(an) * t))
                            if 0 <= yy < Hh and 0 <= xx < Ww and roofm[yy, xx] == 1 and m0 - L[yy, xx] > best[0]: best = (m0 - float(L[yy, xx]), q)
                        if best[0] > 25: hist[best[1]] += 1
                        continue
                    ly, lx = int(round(cy)), int(round(cx)); m0 = float(Lm[ly, lx])
                    ext = abs(math.cos(yaw) * SX + math.sin(yaw) * SY) * ln / 2 + abs(-math.sin(yaw) * SX + math.cos(yaw) * SY) * wd / 2      # from the spot's centre to its edge, the shadow's way
                    def at(t, o=0.0):
                        yy = int(round(cy + SY * t + o * SX)); xx = int(round(cx + SX * t - o * SY)); return float(L[yy, xx]) if 0 <= yy < Hh and 0 <= xx < Ww else 255.0
                    sv = sorted(at(ext + t, o) for t in (0.8, 1.6, 2.4) for o in (-1, 0, 1)); fv = [at(-ext - t, o) for t in (1.5, 2.5) for o in (-1, 0, 1)]
                    if sv[2] > m0 - 22: stats['no shadow'] += 1; continue
                    if sum(fv) / len(fv) < m0 - 12: stats['dark before'] += 1; continue
                    sy, sx = cy + SY * (ext + 1.4), cx + SX * (ext + 1.4); nd = 0; off = False                 # round the shadow: roof, and no other dark thing
                    for q in range(12):
                        an = q * math.pi / 6; yy = int(round(sy + 4.2 * math.sin(an))); xx = int(round(sx + 4.2 * math.cos(an)))
                        if not (0 <= yy < Hh and 0 <= xx < Ww) or roofm[yy, xx] < 1: off = True; break
                        if L[yy, xx] < m0 - 15: nd += 1
                    if off: stats['edge'] += 1; continue
                    if nd > 2: stats['line'] += 1; continue
                    sl = 0
                    while sl < 8 and at(ext + 0.5 + sl) < m0 - 12: sl += 1
                    gy, gx = (cy + y0 + 0.5), (cx + x0 + 0.5); r, c = min(n - 1, int(gy / k)), min(n - 1, int(gx / k)); bi = int(ids[r, c]) - 1
                    if bi < 0: continue
                    xm, zm = gx * mpp - half, gy * mpp - half; lid = float(max3[r, c] - med5[r, c]) if np.isfinite(med5[r, c]) else 0
                    if 0.6 <= lid <= 3.5: hh = min(2.5, max(0.7, lid)); stats['height from the surface model'] += 1
                    else: hh = min(2.2, max(0.7, sl * mpp * tanel)); stats['height from the shadow'] += 1
                    if len(b) >= 4 and ln > 1.5 * wd: stats['own axis'] += 1
                    else: yaw = edge_yaw(bi, xm, zm); stats['axis of the nearest edge'] += 1
                    stacks.append((xm, zm, yaw, min(2.4, max(0.8, ln * mpp - 0.3)), 0.55, hh, len(b), 1))
                if probe: continue
                # a dark spot alone on the tiles, with no pale side the rule above could hold: a stack's shadow and its sooty top (or a roof window: « probable »)
                for b in comps((Lm - L > 30) & (rbm > 16) & (rf > 0.999), True):
                    if len(b) < 2 or len(b) > 12: continue
                    py = np.array([p[0] for p in b], np.float32); px = np.array([p[1] for p in b], np.float32); cy, cx = float(py.mean()), float(px.mean())
                    if not (ty <= cy + y0 < ty + T and tx <= cx + x0 < tx + T): continue
                    if max(py.max() - py.min(), px.max() - px.min()) + 1 > 2.4 / mpp: continue
                    m0 = float(Lm[int(round(cy)), int(round(cx))]); nd = 0; off = False
                    for q in range(12):
                        an = q * math.pi / 6; yy = int(round(cy + 4.4 * math.sin(an))); xx = int(round(cx + 4.4 * math.cos(an)))
                        if not (0 <= yy < Hh and 0 <= xx < Ww) or roofm[yy, xx] < 1: off = True; break
                        if L[yy, xx] < m0 - 15: nd += 1
                    if off or nd > 1: stats['dark spot not alone'] += 1; continue
                    along = float(((px - cx) * SX + (py - cy) * SY).max() - ((px - cx) * SX + (py - cy) * SY).min()) + 1      # the spot's length the shadow's way
                    ey, ex_ = cy - SY * (along / 2 + 0.6), cx - SX * (along / 2 + 0.6)                                        # the stack stands at its sunny end
                    gy, gx = (ey + y0 + 0.5), (ex_ + x0 + 0.5); r, c = min(n - 1, max(0, int(gy / k))), min(n - 1, max(0, int(gx / k))); bi = int(ids[r, c]) - 1
                    if bi < 0: continue
                    xm, zm = gx * mpp - half, gy * mpp - half; lid = float(max3[r, c] - med5[r, c]) if np.isfinite(med5[r, c]) else 0
                    hh = min(2.5, max(0.7, lid)) if 0.6 <= lid <= 3.5 else min(1.8, max(0.7, along * mpp * tanel * 0.7))
                    stacks.append((xm, zm, edge_yaw(bi, xm, zm), 0.9 if len(b) < 5 else 1.3, 0.55, hh, len(b), 0)); stats['probable (dark spot)'] += 1
    hist = [0] * 16; scan(True); q = max(range(16), key=lambda i: hist[i]); vx = sum(hist[(q + o) % 16] * math.cos((q + o) * math.pi / 8) for o in (-1, 0, 1)); vy = sum(hist[(q + o) % 16] * math.sin((q + o) * math.pi / 8) for o in (-1, 0, 1)); nrm = math.hypot(vx, vy) or 1
    clear = sum(hist) >= 60 and (hist[q] + hist[(q + 1) % 16] + hist[(q - 1) % 16]) > 0.3 * sum(hist)      # a third of the spots agree: the photograph's own sun (the pack's `sun` is the game's light, the same in every pack)
    if clear: SX, SY = vx / nrm, vy / nrm
    print(d, 'shadows fall towards %.0f deg in the picture (0 east, 90 south)' % (math.degrees(math.atan2(SY, SX)) % 360), 'measured' if clear else 'assumed', hist)
    if mpp <= 0.5: scan(False)
    else: print(d, 'photograph too coarse for stacks (%.2f m a pixel)' % mpp)
    stacks.sort(key=lambda s: (-s[7], -s[6])); kept = []; grid = {}
    for s in stacks:                                                         # two spots of one stack: the larger stays
        g = (int(s[0] // 1.5), int(s[1] // 1.5))
        if any((s[0] - o[0]) ** 2 + (s[1] - o[1]) ** 2 < (1.44 if s[7] else 5.3) for dx in (-2, -1, 0, 1, 2) for dz in (-2, -1, 0, 1, 2) for o in grid.get((g[0] + dx, g[1] + dz), ())): stats['double'] += 1; continue
        grid.setdefault(g, []).append(s); kept.append(s)
    stacks = kept
    # ---- housings, from the surface model
    boxes = []; flat = np.zeros(len(rings), bool); medb = np.zeros(len(rings), np.float32)
    if not rings: flat = np.zeros(1, bool); medb = np.zeros(1, np.float32)
    order = np.argsort(ids, axis=None, kind='stable'); sid = ids.ravel()[order]; sv_ = dsm.ravel()[order]; cuts = np.flatnonzero(np.diff(sid)) + 1; st_ = np.concatenate([[0], cuts]); en_ = np.concatenate([cuts, [sid.size]])
    for a_, b_ in zip(st_, en_):
        bi = int(sid[a_]) - 1
        if bi < 0 or b_ - a_ < 12: continue
        v = sv_[a_:b_]; m = float(np.median(v)); medb[bi] = m; flat[bi] = (np.abs(v - m) < 0.5).mean() >= 0.6
    lvl = np.where(ids > 0, medb[np.maximum(ids.astype(np.int64) - 1, 0)], 0); isflat = (ids > 0) & flat[np.maximum(ids.astype(np.int64) - 1, 0)]
    exb = dsm - lvl; cand = isflat & (exb > 1.6) & (exb < 4.5)
    for b in comps(cand, False):
        if len(b) < 3 or len(b) > 40: continue
        bi = int(ids[b[0]]) - 1
        if sum(1 for p in b if inner[p]) < 0.7 * len(b): stats['housing on an edge'] += 1; continue
        yaw = edge_yaw(bi, 0, 0, True); ca, sa = math.cos(yaw), math.sin(yaw)
        pts = [((p[1] + 0.5) * cs - half, (p[0] + 0.5) * cs - half) for p in b]; u = [x * ca + z * sa for x, z in pts]; v = [-x * sa + z * ca for x, z in pts]
        lu, lv = max(u) - min(u) + cs, max(v) - min(v) + cs
        if len(b) * cs * cs < 0.55 * lu * lv or max(lu, lv) > 4 * min(lu, lv) or max(lu, lv) > 9.5: stats['housing not compact'] += 1; continue
        mu, mv = (max(u) + min(u)) / 2, (max(v) + min(v)) / 2; hh = float(np.median([exb[p] for p in b]))
        if lv > lu: lu, lv = lv, lu; yaw += math.pi / 2
        boxes.append((mu * ca - mv * sa, mu * sa + mv * ca, yaw, min(25.5, lu - 0.4), min(25.5, lv - 0.4), min(6.3, hh), len(b), 1))
    # ---- write
    def rec(s, kind):
        yb = int(round((s[2] % math.pi) / math.pi * 128)) % 128 | (0 if kind or s[7] else 128)
        return struct.pack('<hhBBBB', int(round(s[0] * 10)), int(round(s[1] * 10)), yb, int(round(s[3] * 10)), int(round(s[4] * 10)), min(127, int(round(s[5] * 20))) | (128 if kind else 0))
    data = b'TOIT' + struct.pack('<BBHI', 1, 0, 0, len(stacks) + len(boxes)) + b''.join(rec(s, 0) for s in stacks) + b''.join(rec(s, 1) for s in boxes)
    p = os.path.join(REPO, 'levels', d, 'toits.bin')
    if not DRY:
        open(p, "wb").write(data)                                           # an empty district gets its 12 bytes: no 404 in the console
    print(d, 'photo %d px, %.2f m/px' % (W0, mpp0), '| stacks', len(stacks), '(sure %d, probable %d)' % (sum(1 for q in stacks if q[7]), sum(1 for q in stacks if not q[7])), '| housings', len(boxes), '| bytes', len(data), '| flat buildings', int(flat.sum()), 'of', len(rings), '|', dict(stats))
    if SHEET:
        os.makedirs(SHEET, exist_ok=True); random.seed(7)
        for name, sel, hm in (('souches', [q for q in stacks if q[7]], 7), ('souches-probables', [q for q in stacks if not q[7]], 7), ('edicules', boxes, 14)):
            sel = random.sample(sel, min(48, len(sel)))
            if not sel: continue
            sh = Image.new('RGB', (8 * 244, 6 * 258), 'white'); dr = ImageDraw.Draw(sh)
            for i, s in enumerate(sel):
                cx, cy = (s[0] + half) / mpp, (s[1] + half) / mpp; Rr = hm / mpp; z = 240 / (2 * Rr)
                cr = im.crop((int(cx - Rr), int(cy - Rr), int(cx + Rr), int(cy + Rr))).resize((240, 240), Image.BICUBIC); d2 = ImageDraw.Draw(cr); ca, sa = math.cos(s[2]), math.sin(s[2]); hl, hw = s[3] / 2 / mpp * z + 3, s[4] / 2 / mpp * z + 3
                d2.polygon([(120 + ca * a_ * hl - sa * b_ * hw, 120 + sa * a_ * hl + ca * b_ * hw) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))], outline=(255, 0, 0))
                x0, y0 = (i % 8) * 244, (i // 8) * 258; sh.paste(cr, (x0, y0)); dr.text((x0 + 2, y0 + 242), '%.1f x %.1f m, h %.1f m' % (s[3], s[4], s[5]), fill='black')
            sh.save(os.path.join(SHEET, '%s-%s.jpg' % (d, name)), quality=88)
    return len(stacks), len(boxes)

tot = [0, 0]
for d in ids_:
    a, b = district(d); tot[0] += a; tot[1] += b
print('total stacks', tot[0], 'housings', tot[1])
