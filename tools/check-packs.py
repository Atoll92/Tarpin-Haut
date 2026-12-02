"""Check every level cut in parts (levels/*/city.pack.parts.json): the parts have the sizes the manifest gives, add up to its total,
and put back together they are a whole gzip stream (its CRC checked). Run by the Pages workflow before deploying, and by hand after
touching a pack: a set of parts from two different versions loads as a corrupt level (2 December 2026, fbea37d: Marseille global
would not load on the site because three of its four parts had been put back to an older map)."""
import glob, gzip, hashlib, json, os, sys
# Every whole pack (levels/<district>/city.pack) is also locked by its hash in levels/packs.lock.json (2 December 2026: e0b7bc8, from
# another tool, put back old versions of three district packs, losing façades and the opening under a monument). A pack that changes on
# purpose is locked again with `python3 tools/check-packs.py --lock`, in the same commit.
args = [a for a in sys.argv[1:] if not a.startswith('--')]; ROOT = args[0] if args else '.'
LOCK = os.path.join(ROOT, 'levels', 'packs.lock.json')
packs = {os.path.relpath(f, ROOT): hashlib.sha256(open(f, 'rb').read()).hexdigest()[:16] for f in sorted(glob.glob(os.path.join(ROOT, 'levels', '*', 'city.pack')))}
packs.update({os.path.relpath(f, ROOT): json.load(open(f)).get('v') for f in sorted(glob.glob(os.path.join(ROOT, 'levels', '*', 'city.pack.parts.json')))})      # a level cut in parts is locked by its manifest's version
if '--lock' in sys.argv: json.dump(packs, open(LOCK, 'w'), indent=1); print('locked', len(packs), 'packs'); sys.exit(0)
bad = 0
lock = json.load(open(LOCK)) if os.path.exists(LOCK) else {}
for f, h in packs.items():
    if f in lock and lock[f] != h: bad += 1; print('BAD ', f, 'is not the locked version (an old copy pushed back?); if the change is meant: tools/check-packs.py --lock')
    elif f not in lock: print('new ', f, '(not locked yet: tools/check-packs.py --lock)')
for man in sorted(glob.glob(os.path.join(ROOT, 'levels', '*', 'city.pack.parts.json'))):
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
