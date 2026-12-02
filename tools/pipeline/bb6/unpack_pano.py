# Unpack a Panoramax container (4096 px crops, rows 114..1421 of a 4096x2048 panorama) into full panoramas + meta.json.
import sys, json, struct, os, numpy as np, cv2
src, dst = sys.argv[1], sys.argv[2]; W, H, Y0 = 4096, 2048, 114
f = open(src, 'rb'); hl = struct.unpack('<I', f.read(4))[0]; head = json.loads(f.read(hl)); base = 4 + hl; n = 0
mp = dst + '/meta.json'; items = json.load(open(mp))['items'] if os.path.exists(mp) else []; have = {i['id'] for i in items}
for it in head['items']:
    iid = it['id']; assert all(c in '0123456789abcdef-' for c in iid), iid
    f.seek(base + it['off']); data = f.read(it['len']); assert data[:2] == b'\xff\xd8'
    crop = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR); assert crop is not None and crop.shape[1] == W, iid
    full = np.zeros((H, W, 3), np.uint8); full[Y0:Y0 + crop.shape[0]] = crop; full[:Y0] = cv2.blur(crop[:6], (31, 1)).mean(0, keepdims=True).astype(np.uint8)
    cv2.imwrite(os.path.join(dst, iid + '.jpg'), full, [cv2.IMWRITE_JPEG_QUALITY, 92]); n += 1
    if iid not in have: have.add(iid); items.append({k: v for k, v in it.items() if k not in ('off', 'len')})
json.dump({'items': items}, open(mp, 'w')); print(n, 'panoramas,', len(items), 'in all')
