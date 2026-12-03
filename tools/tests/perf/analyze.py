import json, sys, statistics as st
F = json.load(open(sys.argv[1]))
fr = F['frames']; mk = F['mark']
print('marks', [(m[0], round(m[1])) for m in mk])
t0 = mk[0][1] if mk else 0
dts = [f[1] for f in fr if f[0] >= t0]
s = sorted(dts); n = len(s)
pc = lambda p: s[min(n - 1, int(n * p))]
print(f'frames {n} mean {st.mean(s):.1f} p50 {pc(.5):.1f} p95 {pc(.95):.1f} p99 {pc(.99):.1f} max {s[-1]:.0f} ms ; >33ms {sum(d>33.4 for d in s)} >50 {sum(d>50 for d in s)} >100 {sum(d>100 for d in s)}')
lt = [l for l in F['lt'] if l[0] >= t0]
print('longtasks', len(lt), 'sum', round(sum(l[1] for l in lt)), 'max', max([l[1] for l in lt] or [0]))
# attribute each long task to the wrapped calls (depth 1-2 = outermost below frame) and gl calls within it
calls = F['calls']; gls = F['glCalls']
for a, d in sorted(lt, key=lambda l: -l[1])[:25]:
    inside = [c for c in calls if c[1] >= a - 1 and c[1] <= a + d and c[0] != 'frame' and c[3] >= 0]
    top = {}
    for c in inside:
        if c[3] <= 2: top[c[0]] = top.get(c[0], 0) + c[2]
    g = {}
    for c in gls:
        if c[1] >= a - 1 and c[1] <= a + d: g[c[0]] = g.get(c[0], 0) + c[2]
    sub = sorted([(c[0], c[2]) for c in inside if c[3] > 2 and c[2] > 15], key=lambda x: -x[1])[:6]
    rel = round(a - t0)
    print(f'LT t+{rel/1000:6.1f}s {d:6.0f}ms top {dict(sorted(((k, round(v)) for k, v in top.items()), key=lambda x: -x[1])[:5])} gl {dict((k, round(v)) for k, v in g.items() if v > 3)} sub {sub}')
# per-frame module costs: mean over frames
agg = {}; cnt = 0
for f in fr:
    if f[0] < t0 or not f[9]: continue
    cnt += 1
    for k, v in f[9].items(): agg.setdefault(k, []).append(v)
print('per-frame mean ms (over', cnt, 'frames):')
for k, v in sorted(agg.items(), key=lambda x: -sum(x[1]))[:30]:
    v2 = sorted(v); print(f'  {k:22s} mean {sum(v)/cnt:6.3f}  p99 {v2[int(len(v2)*.99)]:6.2f} max {v2[-1]:7.1f} n {len(v)}')
calls_r = [f[2] for f in fr if f[0] >= t0]; tris = [f[3] for f in fr if f[0] >= t0]
print('drawcalls mean/max', round(st.mean(calls_r)), max(calls_r), 'tris mean/max', round(st.mean(tris)), max(tris))
print('textures', [f[4] for f in fr[::max(1, len(fr)//12)]], 'geoms', [f[5] for f in fr[::max(1, len(fr)//12)]], 'progs', [f[6] for f in fr[::max(1, len(fr)//12)]], 'heapMB', [f[7] for f in fr[::max(1, len(fr)//12)]])
print('gl totals', {k: round(v) for k, v in F['gl'].items()}, 'final', F.get('info'), F.get('built'), 'q', F.get('q'), F.get('drs'))
