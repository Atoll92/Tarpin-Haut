# Unpack the 4096 px crops (rows 114..1421 of a 4096x2048 panorama) and rebuild full panoramas: sky colour carried up, black below.
import sys, json, struct, os, io, numpy as np, cv2
src, dst = sys.argv[1], sys.argv[2]; W, H, Y0 = 4096, 2048, 114
f = open(src, 'rb'); hl = struct.unpack('<I', f.read(4))[0]; head = json.loads(f.read(hl)); base = 4 + hl; n = 0
for it in head['items']:
    iid = it['id']; assert all(c in '0123456789abcdef-' for c in iid), iid
    f.seek(base + it['off']); data = f.read(it['len']); assert data[:2] == b'\xff\xd8'
    crop = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR); assert crop.shape[1] == W, crop.shape
    full = np.zeros((H, W, 3), np.uint8); full[Y0:Y0 + crop.shape[0]] = crop; full[:Y0] = cv2.blur(crop[:6], (31, 1)).mean(0, keepdims=True).astype(np.uint8)
    assert os.path.exists(os.path.join(dst, iid + '.jpg')), 'unknown id'
    cv2.imwrite(os.path.join(dst, iid + '.jpg'), full, [cv2.IMWRITE_JPEG_QUALITY, 92]); n += 1
print(n, 'panoramas replaced')
