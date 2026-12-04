# Flat (perspective) Mapillary photographs made usable by the façade recipe, which only knows 360° panoramas (4 December 2026).
# Each photograph is resampled, through Mapillary's own reconstruction (computed_rotation: world east/north/up to the camera's frame of
# OpenSfM, x right, y down, z ahead; camera_parameters: focal over the larger side, k1, k2 radial), into a level equirectangular picture of
# W x W/2 whose middle column looks true north (az = 0), black where the photograph does not reach. Beside it:
#   <id>.cov.png   what the photograph covers, 1 degree a pixel (360 x 180, white = seen), read by project.py so that a wall is only
#                  textured from a photograph that sees it;
#   <id>.el.npy    its skyline, 1 440 bearings of the picture (as sky.skyline gives it), NaN where the photograph does not see the sky line
#                  (outside it, or a wall cut by its top edge), read by regflat.py.
# The pictures and the records go straight into a work folder's pano/ (meta.json as unpack_pano.py writes it); nothing is kept in the
# repository. Thumbnails of 2 048 px (thumb_2048_url) are enough: 2 048 px over a 65-80° view is 26-31 px a degree, more than the 11 of a
# 4 096 px panorama.
# usage: flat.py <repo> <survey.json> <work>/pano [spacing m = 6] [max MB = 250]   env: PART=k/N, USERS=a,b (only those contributors),
#        MINQ=0.5 (Mapillary's quality_score), SINCE=2016 (year)
import sys, os, json, math, shutil, time, tempfile, datetime, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pano_tools'))
import mly, sky
from mly import rodrigues
repo, src, dst = sys.argv[1], sys.argv[2], sys.argv[3]; SP = float(sys.argv[4]) if len(sys.argv) > 4 else 6.0; MAXB = float(sys.argv[5]) * 1e6 if len(sys.argv) > 5 else 250e6
W = int(os.environ.get('WIDE', 8192)); H = W // 2; os.makedirs(dst, exist_ok=True)
S = json.load(open(src)); BOX = mly.district_box(repo, S['level']); USERS = set(os.environ['USERS'].split(',')) if os.environ.get('USERS') else None
SINCE = int(os.environ.get('SINCE', 0)); MINQ = float(os.environ.get('MINQ', 0))
items = [i for i in S['items'] if not i.get('is_pano') and (USERS is None or (i.get('creator') or {}).get('username') in USERS)]
items.sort(key=lambda i: ((i.get('sequence') or ''), i['captured_at'])); pick, cells = [], set()
NEAR = None
if os.environ.get('WORK'):                                             # WORK=<work dir of frame9.py>: only photographs with a building within 30 m (a village among hills)
    from scipy import ndimage as ndi
    gm = json.load(open(os.path.join(os.environ['WORK'], 'in15', 'meta.json'))); ids = np.load(os.path.join(os.environ['WORK'], 'out', 'stage1.npz'))['ids']
    NEAR = (ndi.distance_transform_edt(ids == 0) * gm['cs'] < 30, gm)
for i in items:
    x, y = mly.l93(*(i.get('computed_geometry') or i['geometry'])['coordinates'])
    if not (BOX[0] <= x <= BOX[2] and BOX[1] <= y <= BOX[3]): continue
    if NEAR is not None:
        g = NEAR[1]; r = int((g['half'] - (y - g['center'][1])) / g['cs']); c = int((x - g['center'][0] + g['half']) / g['cs'])
        if not (0 <= r < g['n'] and 0 <= c < g['n']) or not NEAR[0][r, c]: continue
    if datetime.datetime.fromtimestamp(i['captured_at'] / 1000, datetime.timezone.utc).year < SINCE: continue
    c = (int(x // SP), int(y // SP), int(((i.get('computed_compass_angle') or 0) % 360) // 45))      # one a cell and a direction of eight
    if c in cells: continue
    cells.add(c); pick.append(i)
if os.environ.get('PART'):
    k_, n_ = (int(v) for v in os.environ['PART'].split('/')); pick = pick[k_::n_]
print(len(items), 'flat pictures,', len(pick), 'to fetch', flush=True)
FIELDS = 'id,thumb_2048_url,computed_rotation,camera_parameters,camera_type,computed_geometry,geometry,captured_at,make,model,creator,sequence,width,height,quality_score'
mp = os.path.join(dst, 'meta.json'); meta = json.load(open(mp))['items'] if os.path.exists(mp) else []; have = {m['id'] for m in meta}
cols = np.arange(W) + 0.5; rows = np.arange(H) + 0.5; AZ = np.radians(cols / W * 360.0 - 180.0); EL = np.radians(90.0 - rows / H * 180.0)
nb = 0; nfail = 0; nskip = 0


def project(img, R, f, k1, k2):
    """The photograph in the level frame: picture and coverage. Done on the rows and columns the photograph can reach."""
    h0, w0 = img.shape[:2]; sz = max(h0, w0); fwd = R.T @ [0, 0, 1]; az_f = math.atan2(fwd[0], fwd[1]); el_f = math.asin(max(-1, min(1, fwd[2])))
    half = math.atan(math.hypot(w0, h0) / 2 / sz / f) + 0.1
    c0 = int(((az_f - half) / (2 * math.pi) + 0.5) * W); c1 = int(((az_f + half) / (2 * math.pi) + 0.5) * W) + 1; cc = np.arange(c0, c1) % W
    r0 = max(0, int((0.5 - (el_f + half) / math.pi) * H)); r1 = min(H, int((0.5 - (el_f - half) / math.pi) * H) + 1)
    A, E = np.meshgrid(AZ[cc], EL[r0:r1]); d = np.stack([np.sin(A) * np.cos(E), np.cos(A) * np.cos(E), np.sin(E)], -1) @ R.T
    z = d[..., 2]; zs = np.where(z > 1e-3, z, 1e-3); xn, yn = d[..., 0] / zs, d[..., 1] / zs; r2 = xn * xn + yn * yn; dd = 1 + k1 * r2 + k2 * r2 * r2
    u = f * dd * xn * sz + w0 / 2 - 0.5; v = f * dd * yn * sz + h0 / 2 - 0.5
    ok = (z > 1e-3) & (u >= 0) & (u <= w0 - 1) & (v >= 0) & (v <= h0 - 1) & (r2 < 1.5)
    out = np.zeros((H, W, 3), np.uint8); cov = np.zeros((H, W), bool)
    part = cv2.remap(img, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT); part[~ok] = 0
    out[r0:r1][:, cc] = part; cov[r0:r1][:, cc] = ok
    return out, cov


def skyline(out, cov):
    """sky.skyline on the picture with the zenith side of each column filled with that column's highest seen colour (so the sky of the
    photograph reaches the top), NaN where the column is not seen or where the first non-sky is the photograph's own top edge."""
    small = cv2.resize(out, (1440, 720), interpolation=cv2.INTER_AREA); cs = cv2.resize(cov.astype(np.uint8), (1440, 720), interpolation=cv2.INTER_NEAREST) > 0
    seen = cs.any(0); top = np.argmax(cs, 0); fill = small.copy()
    for c in np.where(seen)[0]:
        t = top[c] + 2
        if t < 720: fill[:t, c] = small[t, c]
    bot = 719 - np.argmax(cs[::-1], 0)
    for c in np.where(seen)[0]: fill[bot[c] - 1:, c] = (40, 40, 40)
    fill[:, ~seen] = (40, 40, 40); el, _, _ = sky.skyline(fill, W=1440)
    topel = 90.0 - (top + 0.0) / 720 * 180.0; el = el.astype(np.float32)
    el[~seen | (el >= topel - 1.5) | (el <= -30)] = np.nan
    return el


tmpd = tempfile.mkdtemp(prefix='mlyf-', dir=dst)
for n, it in enumerate(pick):
    pid = 'f' + str(it['id'])
    if pid in have: continue
    if nb >= MAXB: break
    while shutil.disk_usage('/').free < float(os.environ.get('MINFREE_GB', 1.5)) * 1e9:     # wait rather than fill the disk
        print('waiting for disk space', flush=True); time.sleep(60)
    try:
        m = mly.graph(it['id'], fields=FIELDS)
        if m.get('camera_type') not in ('perspective', None) or not m.get('computed_rotation') or not m.get('camera_parameters') or float(m.get('quality_score') or 1) < MINQ: nskip += 1; continue
        raw = os.path.join(tmpd, 'raw.jpg'); mly.fetch_image(m['thumb_2048_url'], raw); img = cv2.imread(raw); os.remove(raw)
        if img is None: raise RuntimeError('no picture')
    except Exception as e:
        nfail += 1; print('skip', it['id'], str(e)[:100], flush=True); continue
    cp = m['camera_parameters']; f, k1, k2 = (cp + [0, 0, 0])[:3]; R = rodrigues(m['computed_rotation'])
    out, cov = project(img, R, f, k1, k2); el = skyline(out, cov)
    cv2.imwrite(os.path.join(dst, pid + '.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 92]); nb += os.path.getsize(os.path.join(dst, pid + '.jpg'))
    cv2.imwrite(os.path.join(dst, pid + '.cov.png'), (cv2.resize(cov.astype(np.uint8), (360, 180), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8))
    np.save(os.path.join(dst, pid + '.el.npy'), el)
    lon, lat = (m.get('computed_geometry') or m['geometry'])['coordinates']
    meta.append(dict(id=pid, lon=lon, lat=lat, az=0.0, t=datetime.datetime.fromtimestamp(m['captured_at'] / 1000, datetime.timezone.utc).isoformat(), col=m.get('sequence') or '',
                     model='flat ' + ((m.get('make') or '') + ' ' + (m.get('model') or '')).strip(), fov=round(math.degrees(2 * math.atan(0.5 / f))), lic='CC-BY-SA-4.0', prod=(m.get('creator') or {}).get('username', ''),
                     src='mapillary', levelled=True, flat=True, sky=int(np.isfinite(el).sum())))
    if n % 10 == 0: print(n, len(pick), round(nb / 1e6, 1), 'MB', flush=True); json.dump({'items': meta}, open(mp + '.%d' % os.getpid(), 'w'))
os.rmdir(tmpd)
json.dump({'items': meta}, open(mp + '.%d' % os.getpid(), 'w'))
print('written', len(meta), 'records,', round(nb / 1e6, 1), 'MB; failed', nfail, 'no reconstruction or poor', nskip, '; records in', mp + '.%d' % os.getpid(), '(merge with merge-meta.py)')
