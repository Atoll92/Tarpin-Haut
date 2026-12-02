# split the two-box IGN container into raw_a / raw_b (names without prefix + box.json)
import sys, json, struct, os
f = open(sys.argv[1], 'rb'); hl = struct.unpack('<I', f.read(4))[0]; head = json.loads(f.read(hl)); base = 4 + hl
for k in ('a', 'b'):
    d = sys.argv[2] + '/raw_' + k; os.makedirs(d, exist_ok=True); json.dump(head['boxes'][k], open(d + '/box.json', 'w'))
for e in head['index']:
    k, name = e['name'][0], os.path.basename(e['name'][2:]); assert k in 'ab' and e['name'][1] == '_' and name and not name.startswith('.')
    f.seek(base + e['off']); open(sys.argv[2] + '/raw_' + k + '/' + name, 'wb').write(f.read(e['len'])); print(k, name, e['len'])
print(head['center'], head['boxes'], head['fetched'])
