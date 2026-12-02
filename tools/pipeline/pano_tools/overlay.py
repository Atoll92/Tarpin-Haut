# Draw the walls of the model (ground line green, eave line red) on a panorama with its fitted pose.
import sys; sys.path.insert(0, '/home/claude/pano_tools')
import json, cv2, numpy as np, geo, city
head, part, B, _ = city.load('/home/claude/drone/data/marseille.pack.orig'); MNS, MNT = geo.rasters(); R = json.load(open('/home/claude/pano_out/reg_final.json'))
def draw(pid, hover=None, W=2048):
    r = R[pid]; h = hover if hover is not None else r['h']; img = cv2.resize(cv2.imread('/home/claude/pano_in/%s.jpg' % pid), (W, W // 2)); cz = float(geo.bil(MNT, r['x'], r['y'])) + h
    a, bb = np.radians(r['tilt_use'][0]), np.radians(r['tilt_use'][1]); hd = np.radians(r['head'])
    def proj(x, y, z):
        dx, dy, dz = x - r['x'], y - r['y'], z - cz; fx = dx * np.cos(hd) - dy * np.sin(hd); fy = dx * np.sin(hd) + dy * np.cos(hd)
        fy, dz = fy * np.cos(a) - dz * np.sin(a), fy * np.sin(a) + dz * np.cos(a); fx, dz = fx * np.cos(bb) - dz * np.sin(bb), fx * np.sin(bb) + dz * np.cos(bb)
        return ((np.degrees(np.arctan2(fx, fy)) + 180) % 360) / 360 * W, (90 - np.degrees(np.arctan2(dz, np.hypot(fx, fy)))) / 180 * (W // 2)
    for b in B:
        for ring in b['rings']:
            for j in range(len(ring)):
                ax, ay, fl = ring[j]; bx, by, _ = ring[(j + 1) % len(ring)]
                if fl & 3 or np.hypot((ax + bx) / 2 - r['x'], (ay + by) / 2 - r['y']) > 45: continue
                t = np.linspace(0, 1, 30); xs, ys = ax + (bx - ax) * t, ay + (by - ay) * t; g = geo.bil(MNT, xs, ys)
                for zz, col in ((g, (0, 255, 0)), (np.full(30, b['eave']), (0, 0, 255))):
                    u, v = proj(xs, ys, zz)
                    for k in range(29):
                        if abs(u[k] - u[k + 1]) < W / 4: cv2.line(img, (int(u[k]), int(v[k])), (int(u[k + 1]), int(v[k + 1])), col, 2)
    return img
if __name__ == '__main__':
    ids = sys.argv[2].split(','); hover = float(sys.argv[3]) if len(sys.argv) > 3 else None
    cv2.imwrite(sys.argv[1], np.concatenate([draw(i, hover)[200:800] for i in ids], 0))
