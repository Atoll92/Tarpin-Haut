import math
n=0.7256077650532670; C=11754255.426096; xs=700000; ys=12655612.049876; lon0=math.radians(3); e=0.0818191910428158
def inv(x, y):
    R=math.hypot(x-xs, y-ys); g=math.atan((x-xs)/(ys-y)); lon=lon0+g/n; L=-math.log(R/C)/n
    la=2*math.atan(math.exp(L))-math.pi/2
    for _ in range(8): la=2*math.atan(((1+e*math.sin(la))/(1-e*math.sin(la)))**(e/2)*math.exp(L))-math.pi/2
    return math.degrees(lon), math.degrees(la)
CX, CY = 893107.82, 6247205.64
for k, b in dict(a=[-1650,-3400,250,-1650], b=[-1650,-4300,50,-3400], c=[50,-4300,1750,-3400]).items():
    cs=[inv(CX+x, CY+y) for x in (b[0], b[2]) for y in (b[1], b[3])]
    print(k, [round(min(c[0] for c in cs),5), round(min(c[1] for c in cs),5), round(max(c[0] for c in cs),5), round(max(c[1] for c in cs),5)])
