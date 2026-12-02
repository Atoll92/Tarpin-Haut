# minimal GLB reader for the four car models (untrusted files: only numbers and PNG bytes are taken from them)
import json, struct, numpy as np
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def load(path):
    b = open(path, 'rb').read(); assert b[:4] == b'glTF'; jl = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + jl]); o = 20 + jl; bl = struct.unpack('<I', b[o:o + 4])[0]; BIN = b[o + 8:o + 8 + bl]
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; n = NC[a['type']]; dt = np.dtype(CT[a['componentType']]); st = v.get('byteStride') or dt.itemsize * n; off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.frombuffer(BIN, np.uint8, count=st * (a['count'] - 1) + dt.itemsize * n, offset=off)
        out = np.stack([np.frombuffer(raw[k * st:k * st + dt.itemsize * n].tobytes(), dt) for k in range(a['count'])]) if st != dt.itemsize * n else np.frombuffer(raw.tobytes(), dt).reshape(a['count'], n)
        return out.astype(np.float64) if dt.kind == 'f' else out
    def mat(n):
        if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
        M = np.eye(4)
        if 'scale' in n: M = np.diag(list(n['scale']) + [1]) @ M
        if 'rotation' in n:
            x, y, z, w = n['rotation']; R = np.eye(4); R[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]; M = R @ M
        if 'translation' in n: T = np.eye(4); T[:3, 3] = n['translation']; M = T @ M
        return M
    parts = []
    def walk(i, P, path):
        n = J['nodes'][i]; M = P @ mat(n); name = path + [n.get('name', '')]
        if 'mesh' in n:
            for pr in J['meshes'][n['mesh']]['primitives']:
                A = pr['attributes']; pos = acc(A['POSITION']); idx = acc(pr['indices']).reshape(-1).astype(np.int64) if 'indices' in pr else np.arange(len(pos)); uv = acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(pos), 2))
                w = (M @ np.c_[pos, np.ones(len(pos))].T).T[:, :3]; parts.append({'name': name, 'pos': w, 'uv': uv, 'idx': idx, 'mat': pr.get('material'), 'flip': np.linalg.det(M[:3, :3]) < 0})
        for c in n.get('children', []): walk(c, M, name)
    for r in J['scenes'][J.get('scene', 0)]['nodes']: walk(r, np.eye(4), [])
    def image(i): v = J['bufferViews'][J['images'][i]['bufferView']]; return BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    return J, parts, image
