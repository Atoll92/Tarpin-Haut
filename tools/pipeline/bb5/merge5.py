# Add the wall textures of the west annex to those of bb4: old chunks whose middle falls in the new region give way.
import pickle, sys
R = [-1650, -800, -1150, 150]
old = pickle.load(open('/home/claude/bb4/out/chunks.pkl', 'rb')); new = pickle.load(open('/home/claude/bb5/out/chunks_annex.pkl', 'rb'))
mid = lambda c: ((float(c['x0']) + float(c['x1'])) / 2, (float(c['y0']) + float(c['y1'])) / 2); inr = lambda c: R[0] <= mid(c)[0] <= R[2] and R[1] <= mid(c)[1] <= R[3]
keep = [c for c in old['chunks'] if not inr(c)]; off = len(old['cams'])
for c in new['chunks']: c['cam'] += off
out = dict(chunks=keep + new['chunks'], cams=list(old['cams']) + list(new['cams']), ppm=old['ppm'])
pickle.dump(out, open('/home/claude/bb5/out/chunks.pkl', 'wb'), protocol=4); print('old', len(old['chunks']), 'kept', len(keep), 'new', len(new['chunks']))
