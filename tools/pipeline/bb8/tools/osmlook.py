import json, math, sys
n=0.7256077650532670; C=11754255.426096; xs=700000; ys=12655612.049876; lon0=math.radians(3); e=0.0818191910428158
def l93(lon, lat):
    la=math.radians(lat); L=math.log(math.tan(math.pi/4+la/2)*((1-e*math.sin(la))/(1+e*math.sin(la)))**(e/2)); R=C*math.exp(-n*L); g=n*(math.radians(lon)-lon0)
    return xs+R*math.sin(g), ys-R*math.cos(g)
CX, CY = 893107.82, 6247205.64
d = json.load(open(sys.argv[1])); els = d['elements'] if isinstance(d, dict) else d
print(len(els))
nodes = {e_['id']: e_ for e_ in els if e_['type']=='node'}
def pos(e_):
    if e_['type']=='node': return l93(e_['lon'], e_['lat'])
    if e_['type']=='way':
        ps=[nodes[i] for i in e_.get('nodes', []) if i in nodes]
        if not ps: return None
        xy=[l93(p['lon'],p['lat']) for p in ps]; return sum(p[0] for p in xy)/len(xy), sum(p[1] for p in xy)/len(xy)
    return None
keys = ('tourism','historic','leisure','amenity','man_made','natural','building','bridge','place')
seen=set()
for e_ in els:
    t=e_.get('tags') or {}
    nm=t.get('name')
    if not nm: continue
    k=[(kk,t[kk]) for kk in keys if kk in t]
    if not k: continue
    v = dict(k)
    want = v.get('tourism') in ('attraction','museum','viewpoint','artwork') or 'historic' in v or v.get('leisure') in ('park','stadium','sports_centre','marina','beach_resort','water_park','garden','pitch','track') or v.get('natural') in ('beach','peak','cape','bay') or v.get('man_made') in ('lighthouse','tower','pier','breakwater') or v.get('amenity') in ('place_of_worship','hospital','university','theatre','fountain') or v.get('bridge')
    if not want: continue
    p=pos(e_)
    if not p: continue
    x,y=p[0]-CX,p[1]-CY
    if (nm, round(x/40), round(y/40)) in seen: continue
    seen.add((nm, round(x/40), round(y/40)))
    reg = 'a' if (-1650<=x<=250 and -3400<=y<=-1650) else 'b' if (-1650<=x<=50 and -4300<=y<-3400) else 'c' if (50<x<=1750 and -4300<=y<-3400) else '-'
    if reg=='-': continue
    print(reg, round(x), round(y), e_['type'], e_['id'], nm, k[:3])
