# Unpack a panoramax container: u32 header length, JSON header, concatenated JPEGs. Writes images and merges meta.json.
import sys, json, struct, os
src, dst = sys.argv[1], sys.argv[2]
f = open(src, 'rb'); hl = struct.unpack('<I', f.read(4))[0]; head = json.loads(f.read(hl)); base = 4 + hl
mp = os.path.join(dst, 'meta.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {'items': []}
have = {m['id'] for m in meta['items']}
for it in head['items']:
    iid = it['id']; assert all(c in '0123456789abcdef-' for c in iid), iid
    f.seek(base + it['off']); data = f.read(it['len']); assert data[:2] == b'\xff\xd8', 'not a jpeg'
    open(os.path.join(dst, iid + '.jpg'), 'wb').write(data)
    if iid not in have: meta['items'].append({k: v for k, v in it.items() if k not in ('off', 'len')})
if 'all' in head: meta['all'] = head['all']
json.dump(meta, open(mp, 'w')); print(len(head['items']), 'images,', len(meta['items']), 'total')
