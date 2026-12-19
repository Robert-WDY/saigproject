import pymupdf as pdf,sys,csv
from pathlib import Path
root=Path(sys.argv[1])
d=root/'29'
expected=[(6000,3000,30),(4000,2400,30),(1200,2000,5),(1200,2000,5),(800,2000,5),(200,100,3),(90,130,3),(210,297,3),(1000,600,5),(400,300,3)]
out=[['文件','页码','净尺寸mm','出血框mm','外页mm','UserUnit','八条裁线','最大测量误差mm','类型']]
k=25.4/72
files=sorted((d/'印刷/成品PDF').glob('*.pdf'))
if len(sys.argv)>2:files=sorted(Path(sys.argv[2]).glob('*.pdf'))
assert len(files)==10
for i,(f,(w,h,b)) in enumerate(zip(files,expected),1):
 doc=pdf.open(f);assert len(doc)==(2 if i in [6,8] else 1)
 assert f.name.startswith('M%02d_'%i) and f'_{w}x{h}mm_出血{b}mm_' in f.name
 for p in doc:
  unit=doc.xref_get_key(p.xref,'UserUnit');u=1 if unit[0]=='null' else float(unit[1]);o=b+12
  errs=[]
  for box,mult,tr in [(p.rect,1,(0,0,w+2*o,h+2*o)),(p.bleedbox,u,(12,12,w+2*b+12,h+2*b+12)),(p.trimbox,u,(o,o,w+o,h+o))]:
   errs.extend(abs(a*k*mult-z) for a,z in zip(box,tr))
  lines=[tuple(x*k for pt in dr['items'][0][1:] for x in pt) for dr in p.get_drawings() if len(dr['items'])==1 and dr['items'][0][0]=='l']
  for x,dx in [(o,-1),(o+w,1)]:
   for y,dy in [(o,-1),(o+h,1)]:
    for correct in [(x+dx*(b+1),y,x+dx*(b+7),y),(x,y+dy*(b+1),x,y+dy*(b+7))]:
     errs.append(min(max(abs(a-z) for a,z in zip(line,correct)) for line in lines))
  assert max(errs)<.002,(i,max(errs))
  assert not p.get_images() and not p.get_fonts()
  out.append([f.name,p.number+1,f'{w}×{h}',f'{w+2*b}×{h+2*b}',f'{w+2*o}×{h+2*o}',u,'通过',round(max(errs),6),'矢量路径'])
  if i==6 and p.number==0 and len(sys.argv)==2:p.get_pixmap(matrix=pdf.Matrix(2.2,2.2)).save(d/'5-裁切线与工艺.png')
with (d/('逐页测量.csv' if len(sys.argv)==2 else '桌面Python逐页测量.csv')).open('w',encoding='utf-8-sig',newline='') as fd:csv.writer(fd).writerows(out)
print('verified',len(out)-1,'pages',max(i[-2] for i in out[1:]))
