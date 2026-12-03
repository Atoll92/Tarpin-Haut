import json, sys
F = json.load(open(sys.argv[1])); mk = F['mark']; t0 = mk[0][1]
fr = [f for f in F['frames'] if f[0] >= t0]; s = sorted(f[1] for f in fr); n = len(s); pc = lambda p: s[min(n-1, int(n*p))]
lt = [l for l in F['lt'] if l[0] >= t0]
print(f"{sys.argv[1].split('/')[-1]}: frames {n} p50 {pc(.5)} p95 {pc(.95)} p99 {pc(.99)} worst {s[-1]:.0f} >50ms {sum(d>50 for d in s)} >100ms {sum(d>100 for d in s)} | longtasks {len(lt)} sum {round(sum(l[1] for l in lt))} max {max([l[1] for l in lt] or [0])} | texGPU MB start {(fr[0]+[0])[10]} max {max((f+[0])[10] for f in fr)} end {(fr[-1]+[0])[10]} | textures end {fr[-1][4]} heap end {fr[-1][7]} | frame() p95 {sorted((f[9] or {}).get('frame',0) for f in fr)[int(n*.95)]:.1f} mean {sum((f[9] or {}).get('frame',0) for f in fr)/n:.2f}")
