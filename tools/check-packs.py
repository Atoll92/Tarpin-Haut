"""Check every level cut in parts (levels/*/city.pack.parts.json): the parts have the sizes the manifest gives, add up to its total,
and put back together they are a whole gzip stream (its CRC checked). Run by the Pages workflow before deploying, and by hand after
touching a pack: a set of parts from two different versions loads as a corrupt level (2 December 2026, fbea37d: Marseille global
would not load on the site because three of its four parts had been put back to an older map)."""
import glob, gzip, json, os, sys
bad = 0
for man in sorted(glob.glob(os.path.join(sys.argv[1] if len(sys.argv) > 1 else '.', 'levels', '*', 'city.pack.parts.json'))):
    d = os.path.dirname(man); m = json.load(open(man)); buf = bytearray()
    try:
        for p in m['parts']:
            b = open(os.path.join(d, p['file']), 'rb').read()
            assert len(b) == p['size'] and len(buf) == p['offset'], f"{p['file']}: {len(b)} bytes at {len(buf)}, the manifest says {p['size']} at {p['offset']}"
            buf += b
        assert len(buf) == m['total'], f'{len(buf)} bytes in all, the manifest says {m["total"]}'
        gzip.decompress(bytes(buf))
        import hashlib; assert m.get('v') == hashlib.sha256(bytes(buf)).hexdigest()[:12], f"version {m.get('v')} is not that of the parts: run tools/split-pack.py again"
        print('ok  ', d, len(buf), m['v'])
    except Exception as e: bad += 1; print('BAD ', d, e)
sys.exit(1 if bad else 0)
