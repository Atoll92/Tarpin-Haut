# The city pack as the game reads it: buildings with their oriented rings and edge flags.
import gzip, json, struct, numpy as np
def load(path='/home/claude/drone/data/marseille.pack'):
    raw = gzip.decompress(open(path, 'rb').read()); hl = struct.unpack_from('<I', raw, 0)[0]; head = json.loads(raw[4:4 + hl]); part = {}
    for k, off, ln in head['index']: part[k] = raw[4 + hl + off:4 + hl + off + ln]
    CU = float(head.get('cu', 100)); coords = np.frombuffer(part['coords'], '<i2'); flags = np.frombuffer(part['flags'], np.uint8); ci = fi = 0; B = []
    for eave, base, floors, usage, lens in head['buildings']:
        rings = []
        for L in lens:
            r = [(coords[ci + 2 * k] / CU, coords[ci + 2 * k + 1] / CU, int(flags[fi + k])) for k in range(L)]; ci += 2 * L; fi += L; rings.append(r)
        B.append(dict(eave=eave + head['alt0'], base=base + head['alt0'], floors=floors, usage=usage, rings=rings))
    return head, part, B, raw
