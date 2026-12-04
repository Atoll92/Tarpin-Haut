# Fetch Mapillary 360° panoramas of a district into a container of the façade recipe (the Panoramax format that bb6/unpack_pano.py reads:
# u32 header length, JSON header {items: [{id, lon, lat, az, t, col, model, fov, lic, prod, src, off, len}]}, then JPEGs, each the rows
# 114..1421 of a 4096 x 2048 equirectangular picture). 4 December 2026.
# What differs from Panoramax: the amateur 360° cameras on Mapillary in these districts (GoPro Max of Geovelo, on bikes, 2022) are not held
# level; Panoramax's copies of the same rides registered 0 of 181 at the Pointe Rouge. Mapillary's own reconstruction gives each picture
# its orientation (computed_rotation, angle-axis, world = east/north/up to the camera's frame of OpenSfM: x right, y down, z ahead); each
# panorama is resampled through it into a level picture whose middle column looks true north (az = 0). Without a rotation, the picture is
# kept as it came, its middle column at computed_compass_angle. LEVEL=0 keeps every picture as it came (for comparison).
# usage: fetch.py <survey.json> <container.bin> [spacing m = 10] [max MB = 280] [skip ids file]
#   one panorama per spacing metres (along everything, in capture order), the container closed once its size reaches max MB; the ids
#   written go to <container>.ids (for the next batch's skip file). No URL is written anywhere.
import sys, os, json, struct, math, shutil, time, datetime, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mly
from mly import rodrigues
src, dst = sys.argv[1], sys.argv[2]; SP = float(sys.argv[3]) if len(sys.argv) > 3 else 10.0; MAXB = float(sys.argv[4]) * 1e6 if len(sys.argv) > 4 else 280e6
skip = set(open(sys.argv[5]).read().split()) if len(sys.argv) > 5 and os.path.exists(sys.argv[5]) else set()
LEVEL = os.environ.get('LEVEL', '1') != '0'; ONLY = set(os.environ['ONLY'].split(',')) if os.environ.get('ONLY') else None
W, H, Y0, Y1 = 4096, 2048, 114, 1422
S = json.load(open(src)); items = [i for i in S['items'] if i.get('is_pano')]
items.sort(key=lambda i: ((i.get('sequence') or ''), i['captured_at']))
pick, cells = [], set(); BOX = mly.district_box(os.environ['REPO'], S['level']) if os.environ.get('REPO') else None      # REPO=<repo>: only inside the district's own box (its surface model is empty outside)
for i in items:                                                         # one per spacing: a grid of SP metres, the first picture in each cell
    if ONLY is not None and i['id'] not in ONLY: continue
    x, y = mly.l93(*(i.get('computed_geometry') or i['geometry'])['coordinates']); c = (int(x // SP), int(y // SP))
    if BOX and not (BOX[0] <= x <= BOX[2] and BOX[1] <= y <= BOX[3]): continue
    if c in cells and ONLY is None: continue
    cells.add(c)
    if i['id'] not in skip: pick.append(i)
if os.environ.get('PART'):                                            # PART=k/N: every N-th of the picks from the k-th (N fetches side by side, one container each)
    k_, n_ = (int(v) for v in os.environ['PART'].split('/')); pick = pick[k_::n_]
print(len(items), 'panoramas in the survey,', len(cells), 'cells of', SP, 'm,', len(pick), 'to fetch', flush=True)


def level(img, Rwc):
    """Resample an equirectangular picture through its world-to-camera rotation: output rows Y0..Y1 of a W x H level picture, middle column north."""
    h0, w0 = img.shape[:2]; cols = np.arange(W) + 0.5; rows = np.arange(Y0, Y1) + 0.5
    az = np.radians(cols / W * 360.0 - 180.0); el = np.radians(90.0 - rows / H * 180.0); A, E = np.meshgrid(az, el)
    d = np.stack([np.sin(A) * np.cos(E), np.cos(A) * np.cos(E), np.sin(E)], -1)           # east, north, up
    c = d @ Rwc.T                                                                           # camera frame: x right, y down, z ahead
    lon = np.arctan2(c[..., 0], c[..., 2]); lat = -np.arctan2(c[..., 1], np.hypot(c[..., 0], c[..., 2]))
    mx = ((lon / (2 * np.pi) + 0.5) * w0 - 0.5).astype(np.float32); my = ((0.5 - lat / np.pi) * h0 - 0.5).astype(np.float32)
    return cv2.remap(img, mx % w0, my, cv2.INTER_AREA if w0 < W else cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


FIELDS = 'id,thumb_original_url,computed_rotation,computed_compass_angle,compass_angle,computed_geometry,geometry,captured_at,make,model,creator,sequence,width,height'
stage = dst + '.stage'; os.makedirs(stage, exist_ok=True)          # one JPEG and one record a panorama, so that a run stopped half-way takes up where it was
head = [json.load(open(os.path.join(stage, f))) for f in sorted(os.listdir(stage)) if f.endswith('.json')]; done = {h['id'] for h in head}
nb = sum(h['len'] for h in head); nlev = 0; fails = 0; stats = []; MINFREE = float(os.environ.get('MINFREE_GB', 1.5)) * 1e9
for n, it in enumerate(pick):
    if nb >= MAXB: break
    if str(it['id']) in done: continue
    while shutil.disk_usage('/').free < MINFREE:                         # other work streams fill the disk now and then: wait rather than fill it
        print('waiting for disk space', round(shutil.disk_usage('/').free / 1e9, 2), 'GB free', flush=True); time.sleep(60)
    try:
        m = mly.graph(it['id'], fields=FIELDS); raw = os.path.join(stage, 'raw.jpg'); mly.fetch_image(m['thumb_original_url'], raw)
        img = cv2.imread(raw); os.remove(raw)
        if img is None or abs(img.shape[1] - 2 * img.shape[0]) > 4: raise RuntimeError('not an equirectangular picture %s' % (None if img is None else img.shape[:2]))
    except Exception as e:
        fails += 1; print('skip', it['id'], str(e)[:120], flush=True); continue
    lon, lat = (m.get('computed_geometry') or m['geometry'])['coordinates']; rot = m.get('computed_rotation')
    if LEVEL and rot:
        Rwc = rodrigues(rot); fwd = Rwc.T @ [0, 0, 1]; up = -(Rwc.T @ [0, 1, 0])
        stats.append((math.degrees(math.atan2(fwd[0], fwd[1])) % 360, m.get('computed_compass_angle'), math.degrees(math.acos(max(-1, min(1, up[2]))))))
        crop = level(img, Rwc); az = 0.0; nlev += 1
    else:
        crop = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)[Y0:Y1]; az = m.get('computed_compass_angle', m.get('compass_angle')) or 0.0
    ok, enc = cv2.imencode('.jpg', crop, [cv2.IMWRITE_JPEG_QUALITY, 90]); data = enc.tobytes()
    model = m.get('model') or '?'; model = 'Max' if model in ('GoPro Max', 'MAX') else model
    rec = dict(id=str(m['id']), lon=lon, lat=lat, az=az, t=datetime.datetime.fromtimestamp(m['captured_at'] / 1000, datetime.timezone.utc).isoformat(), col=m.get('sequence') or '',
               model=model, fov=360, lic='CC-BY-SA-4.0', prod=(m.get('creator') or {}).get('username', ''), src='mapillary', levelled=bool(LEVEL and rot), len=len(data))
    open(os.path.join(stage, rec['id'] + '.jpg'), 'wb').write(data); json.dump(rec, open(os.path.join(stage, rec['id'] + '.json'), 'w')); head.append(rec); nb += len(data)
    if n % 10 == 0: print(n, len(pick), round(nb / 1e6, 1), 'MB', flush=True)
off = 0
for h in head: h['off'] = off; off += h['len']
hj = json.dumps({'items': head, 'src': 'Mapillary (CC BY-SA 4.0)'}).encode()
with open(dst, 'wb') as f:
    f.write(struct.pack('<I', len(hj))); f.write(hj)
    for h in head: f.write(open(os.path.join(stage, h['id'] + '.jpg'), 'rb').read())
shutil.rmtree(stage)
open(dst + '.ids', 'w').write('\n'.join(sorted(skip | {h['id'] for h in head})))
if stats:
    s = np.array([[a, b if b is not None else np.nan, t] for a, b, t in stats], float); dh = (s[:, 0] - s[:, 1] + 180) % 360 - 180
    print('levelled', nlev, 'heading from rotation minus computed_compass_angle: median', round(float(np.nanmedian(dh)), 1), 'abs p90', round(float(np.nanpercentile(np.abs(dh), 90)), 1), '; tilt of the camera median', round(float(np.median(s[:, 2])), 1), 'p90', round(float(np.percentile(s[:, 2], 90)), 1))
print('written', len(head), 'panoramas,', round(nb / 1e6, 1), 'MB, failed', fails, '->', dst)
