"""Cut a large city.pack into parts of 12 MiB at most, beside a manifest the game reads (city.pack.parts.json), so that
no file of the site passes the limits of hosts and of git (GitHub refuses files over 100 MB, Pages and Cloud Run tools balk earlier).
   python3 tools/split-pack.py levels/global/city.pack      → city.pack.00 … and city.pack.parts.json beside it; the whole file is removed."""
import hashlib, json, pathlib, sys
PART = 12 * 1024 * 1024
src = pathlib.Path(sys.argv[1]); data = src.read_bytes(); d = src.parent
for old in d.glob(src.name + '.[0-9][0-9]'): old.unlink()
parts = []
for i, off in enumerate(range(0, len(data), PART)):
    name = f'{src.name}.{i:02d}'; (d / name).write_bytes(data[off:off + PART]); parts.append({'file': name, 'offset': off, 'size': len(data[off:off + PART])})
(d / (src.name + '.parts.json')).write_text(json.dumps({'total': len(data), 'v': hashlib.sha256(data).hexdigest()[:12], 'parts': parts}, indent=2))      # v: the parts are fetched with ?v=, a new map never mixes with a cached old one
if '--keep' not in sys.argv: src.unlink()
print(src, len(data), 'bytes in', len(parts), 'parts')
