# Add the Mapillary Ladybug panoramas to the panorama set: cap at the zenith filled with sky colour, records in the common format, skyline registration.
import sys; sys.path.insert(0, '/home/claude/pano_tools')
import json, cv2, numpy as np, datetime, geo, sky, reg
items = [i for i in json.load(open('/home/claude/mly_in/meta.json'))['items'] if i.get('model') == 'Ladybug' and i.get('pano')]
print(len(items), 'Ladybug panoramas;', sorted({(i.get('creator') or {}).get('username') for i in items}), sorted({datetime.datetime.fromtimestamp(i['captured_at'] / 1000, datetime.timezone.utc).strftime('%Y-%m') for i in items}))
meta = json.load(open('/home/claude/pano_in/meta.json')); have = {m['id'] for m in meta['items']}; R = json.load(open('/home/claude/pano_out/reg_final.json')); reg.HCAM['Ladybug'] = float(sys.argv[1]) if len(sys.argv) > 1 else 2.6
out = {}; CAP = np.load('/home/claude/mly_out/ladybug_mask.npy')
for n, it in enumerate(items):
    pid = 'm' + str(it['id']); img = cv2.imread('/home/claude/mly_in/%s.jpg' % it['id']); H, W = img.shape[:2]
    capf = cv2.resize(CAP, (W, H), interpolation=cv2.INTER_NEAREST) > 0; capf[H // 2:] = False; cap = capf.sum(0)                 # rows hidden by the mount, per column
    rows = np.minimum(cap + 4, H - 1); colr = cv2.blur(img[rows, np.arange(W)][None], (41, 1))[0]; img = np.where(capf[..., None], colr[None], img)
    cv2.imwrite('/home/claude/pano_in/%s.jpg' % pid, img, [cv2.IMWRITE_JPEG_QUALITY, 93])
    lon, lat = (it.get('computed_geometry') or it['geometry'])['coordinates']; az = it.get('computed_compass_angle', it.get('compass_angle')) or 0.0
    t = datetime.datetime.fromtimestamp(it['captured_at'] / 1000, datetime.timezone.utc).isoformat(); x0, y0 = geo.l93(lon, lat)
    rec = dict(id=pid, src='mapillary', lon=lon, lat=lat, az=az, t=t, col=it['sequence'], fov=360, model='Ladybug', lic='CC-BY-SA-4.0', prod=(it.get('creator') or {}).get('username', ''), x=x0, y=y0)
    if pid not in have: meta['items'].append(rec); have.add(pid)
    el, _, _ = sky.skyline(img); capel = 90.0 - cv2.resize(cap.astype(np.float32)[None], (len(el), 1), interpolation=cv2.INTER_AREA)[0] / H * 180.0
    el = np.where((capel < 89.5) & (el > capel - 3.0), np.nan, el)                                                        # roofline hidden by the mount: unknown there
    r, o, mod = reg.register(None, x0, y0, az - geo.CONV, hs=(reg.HCAM['Ladybug'],), span=5.0, hspan=6.0, hfine=0, el=el, pen=0.1)
    r.update(x0=x0, y0=y0, az0=az - geo.CONV, col=it['sequence'], model='Ladybug', t=t, pro=True, ok=bool(r['cost'] < 4.6), tilt_use=[0.0, 0.0]); out[pid] = r
    if n % 10 == 0: print(n, round(r['cost'], 2), round(r['x'] - x0, 1), round(r['y'] - y0, 1), round(r['head'] - r['az0'], 1), [round(t_, 1) for t_ in r['tilt']], flush=True)
c = np.array([r['cost'] for r in out.values()]); print('cost pct', np.round(np.percentile(c, [25, 50, 75, 90]), 2), 'ok', sum(r['ok'] for r in out.values()), 'shift med', round(float(np.median([np.hypot(r['x'] - r['x0'], r['y'] - r['y0']) for r in out.values()])), 1), 'dhead med', round(float(np.median([r['head'] - r['az0'] for r in out.values()])), 1), 'tilt med', np.round(np.median([r['tilt'][:2] for r in out.values()], 0), 2))
R = {k: v for k, v in R.items() if not k.startswith('m')}; R.update(out); json.dump(R, open('/home/claude/pano_out/reg_final2.json', 'w')); json.dump(meta, open('/home/claude/pano_in/meta.json', 'w'))
