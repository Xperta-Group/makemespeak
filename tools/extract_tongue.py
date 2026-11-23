import re, json, math, sys
from svgpathtools import parse_path
# Primeiro: git clone https://github.com/drammock/phonetics-teaching-assets  (pip install svgpathtools)
BASE='phonetics-teaching-assets/midsaggital_articulations/'
SX, SY = 2.07, 1.8
def M(x, y): return (52 + (150 - x) * SX, 105 + (y - 137) * SY)
def load(f):
  s=open(BASE+f, encoding='utf-8').read()
  ps=[parse_path(d) for d in re.findall(r'\sd="([^"]*)"',s)]
  info=[]
  for p in ps:
    pts=[p.point(t/3000) for t in range(3001)]
    xs=[q.real for q in pts]; ys=[q.imag for q in pts]
    info.append((min(xs),max(xs),min(ys),max(ys),pts))
  upper=[i for i in info if 105<i[2]<115 and i[3]<150][0][4]
  lower=[i for i in info if 115<i[2]<140 and i[3]>240 and i[0]>80][0][4]
  return upper, lower
def tongue(lower):
  pts=[(q.real,q.imag) for q in lower]
  cand=[(y,i) for i,(x,y) in enumerate(pts) if 134<x<151 and 148<y<178]
  y0,i0=max(cand)
  n=len(pts)
  # direction: tongue side has smaller x
  a=pts[(i0+15)%n]; b=pts[(i0-15)%n]
  step=1 if a[0]<b[0] else -1
  seg=[]; i=i0
  for _ in range(n):
    x,y=pts[i]; seg.append((x,y))
    if x<115 and y>=173.5 and len(seg)>50: break
    i=(i+step)%n
  return seg
def resample(seg, N=44):
  d=[0]
  for k in range(1,len(seg)): d.append(d[-1]+math.dist(seg[k],seg[k-1]))
  out=[]; j=0
  for k in range(N):
    t=d[-1]*k/(N-1)
    while j<len(d)-2 and d[j+1]<t: j+=1
    u=(t-d[j])/max(d[j+1]-d[j],1e-9)
    out.append((seg[j][0]+(seg[j+1][0]-seg[j][0])*u, seg[j][1]+(seg[j+1][1]-seg[j][1])*u))
  return out
REFS={'i':'vowels/svg/i.svg','u':'vowels/svg/u.svg','a':'vowels/svg/a.svg','E':'vowels/svg/ɛ.svg','I':'vowels/svg/ɪ.svg','U':'vowels/svg/ʊ.svg',
 'rest':'consonants/svg/neutral.svg','p':'consonants/svg/p.svg','f':'consonants/svg/f.svg','t':'consonants/svg/t.svg','d':'consonants/svg/d.svg','n':'consonants/svg/n.svg',
 's':'consonants/svg/s_laminal.svg','S':'consonants/svg/ʃ_laminal.svg','k':'consonants/svg/k.svg','nh':'consonants/svg/ɲ.svg','R':'consonants/svg/ʁ.svg'}
raw={k:resample(tongue(load(f)[1])) for k,f in REFS.items()}
def blend(a,b,t): return [(p[0]*(1-t)+q[0]*t,p[1]*(1-t)+q[1]*t) for p,q in zip(raw[a],raw[b])]
shapes={k:raw[k] for k in ['i','u','a','E','rest','p','f','t','n','s','S','k','nh','R']}
shapes['e']=blend('I','E',0.45)
shapes['o']=blend('U','a',0.3)
shapes['O']=blend('U','a',0.65)
shapes['6']=blend('a','rest',0.5)   # ɐ
shapes['1']=blend('I','U',0.5)      # ɨ
out={k:[[round(c,1) for c in M(*p)] for p in v] for k,v in shapes.items()}
# palate underside (neutral)
up=[(q.real,q.imag) for q in load(REFS['rest'])[0]]
pal=[]
for x in [x/2 for x in range(296,200,-4)]:
  ys=[y for (px,y) in up if abs(px-x)<0.3 and y<140]
  if ys: pal.append([round(c,1) for c in M(x,max(ys))])
json.dump({'shapes':out,'palate':pal},open('shapes.json','w'))
print(len(out), out['rest'][:3], out['rest'][-3:]); print('palate',pal[:3],pal[-3:])
