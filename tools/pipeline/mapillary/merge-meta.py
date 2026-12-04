# Merge the records written by flat.py runs side by side (<pano>/meta.json.<pid>) into <pano>/meta.json, and remove those files.
# usage: merge-meta.py <pano dir>
import sys, os, json, glob
d = sys.argv[1]; mp = os.path.join(d, 'meta.json'); items = json.load(open(mp))['items'] if os.path.exists(mp) else []; have = {i['id'] for i in items}; n0 = len(items)
for f in sorted(glob.glob(mp + '.*')):
    for i in json.load(open(f))['items']:
        if i['id'] not in have and os.path.exists(os.path.join(d, i['id'] + '.jpg')): have.add(i['id']); items.append(i)
    os.remove(f)
json.dump({'items': items}, open(mp, 'w')); print('records', n0, '->', len(items))
