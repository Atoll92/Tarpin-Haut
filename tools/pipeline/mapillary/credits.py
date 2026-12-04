# The credits of a district's façade pages made from Mapillary (CC BY-SA 4.0): which contributors' pictures were really used on the walls
# (the chunks kept after cull9.py), written to levels/<district>/mapillary-credits.json, merged with what an earlier run wrote.
# usage: credits.py <work dir> <repo>/levels/<level id> [first page] [pages]   (the atlas pages this run added: f<first>.webp … )
import sys, os, json, pickle, collections
W, dest = sys.argv[1], sys.argv[2]; first = int(sys.argv[3]) if len(sys.argv) > 3 else None; npg = int(sys.argv[4]) if len(sys.argv) > 4 else 0
D = pickle.load(open(os.path.join(W, 'out', 'chunks_c.pkl'), 'rb')); meta = {m['id']: m for m in json.load(open(os.path.join(W, 'pano', 'meta.json')))['items']}
used = collections.Counter(D['cams'][c['cam']]['id'] for c in D['chunks']); length = collections.Counter()
for c in D['chunks']: length[D['cams'][c['cam']]['id']] += c['L']
p = os.path.join(dest, 'mapillary-credits.json'); old = json.load(open(p)) if os.path.exists(p) else {}
imgs = {i['id']: i for i in old.get('images', [])}
for pid, n in used.items():
    m = meta[pid]
    if m.get('src') != 'mapillary': continue
    imgs[pid] = dict(id=pid, contributor=m.get('prod', ''), captured=m.get('t', '')[:10], stretches=n, metres=round(length[pid], 1), url='https://www.mapillary.com/app/?pKey=%s' % pid)
by = collections.Counter(); bym = collections.Counter()
for i in imgs.values(): by[i['contributor']] += 1; bym[i['contributor']] += i['metres']
pages = sorted(set(old.get('pages', [])) | ({'f%d.webp' % (first + k) for k in range(npg)} if first is not None else set()))
out = dict(source='Mapillary', licence='CC BY-SA 4.0', licence_url='https://creativecommons.org/licenses/by-sa/4.0/',
           note='Façade pages of this district made from these Mapillary pictures (resampled, cut and packed into atlas pages): CC BY-SA 4.0, by the contributors below.',
           pages=pages, contributors=[dict(username=u, images=n, metres=round(bym[u])) for u, n in by.most_common()], images=sorted(imgs.values(), key=lambda i: i['id']))
json.dump(out, open(p, 'w'), indent=1, ensure_ascii=False); print('credits', p, [(u, n) for u, n in by.most_common()], 'images', len(imgs))
