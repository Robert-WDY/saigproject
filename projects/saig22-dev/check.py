from pathlib import Path
import pymupdf as fitz
import zipfile,io,csv,sys,subprocess,json,hashlib
from PIL import Image,ImageChops
dev=Path(__file__).resolve().parent
dst=dev.parent/'saig22'
spec={'PC':(148,100,3),'BG':(240,260,5),'MG':(65,65,3),'ART':(160,160,0)}
def mm(n):return n*25.4/72
def compare(a,b):assert len(a)==len(b) and max(abs(v-u) for v,u in zip(a,b))<.01,(a,b)
for task,theme in [('default','黎黄陂路'),('bagong','巴公房子')]:
 z=zipfile.ZipFile(dev/(task+'.zip'))
 assert z.testzip()==None and len(z.namelist())==13
 rows=list(csv.reader(io.StringIO(z.read('素材来源.csv').decode('utf-8-sig'))))[1:]
 assert len(rows)==12 and set(r[0] for r in rows)==set(z.namelist())-{'素材来源.csv'}
 seen=set()
 preview=Image.new('RGB',(1280,990),'#ddd')
 results=[]
 for n,row in enumerate(rows):
  name=row[0]
  assert row[1]==theme and all(row)
  code='-'.join(Path(name).stem.split('-')[:3]);seen.add(code)
  w,h,b=spec[code.split('-')[-1]]
  assert list(map(int,row[4:7]))==[w,h,b]
  raw=z.read(name);doc=fitz.open(stream=raw,filetype='pdf')
  assert len(doc)==1 and not doc.is_repaired and 'AI 生成' in doc.metadata['title'] and theme in doc.metadata['title']
  p=doc[0];T,B,M=p.trimbox,p.bleedbox,p.mediabox
  m=12 if b else 0
  compare([mm(T.width),mm(T.height)],[w,h])
  compare([mm(v) for v in [T.x0-B.x0,T.y0-B.y0,B.x1-T.x1,B.y1-T.y1]],[b]*4)
  compare([mm(M.width),mm(M.height)],[w+2*(b+m),h+2*(b+m)])
  imgs=p.get_image_info();assert len(imgs)==1
  img=imgs[0];compare(list(img['bbox']),list(B))
  ppi=min(img['width']*25.4/(w+2*b),img['height']*25.4/(h+2*b));assert ppi>=320
  marks=p.get_drawings();assert len(marks)==(8 if b else 0)
  if b:
   assert code in p.get_text() and 'AI GENERATED' in p.get_text()
   for mark in marks:
    _,a,c=mark['items'][0]
    assert abs(mm(abs(c-a))-5)<.01
    dx=min(abs(a.x-T.x0),abs(a.x-T.x1));dy=min(abs(a.y-T.y0),abs(a.y-T.y1))
    compare(sorted([mm(dx),mm(dy)]),[0,b+1])
    for block in p.get_text('blocks'):
     assert (fitz.Rect(block[:4]) & (mark['rect']+(-1,-1,1,1))).is_empty
  out=dev/'render'
  subprocess.run([sys.argv[1],'-singlefile','-scale-to','850','-png','-',str(out)],check=True,input=raw)
  im=Image.open(out.with_suffix('.png')).convert('RGB')
  # 内部右上角的标识区应同时有背景色与前景色
  sw=min(w,h)
  crop=im.crop(tuple(round(x) for x in [(m+b+w-.19*sw)*im.width/(w+2*m+2*b),(m+b+.06*sw)*im.height/(h+2*m+2*b),(m+b+w-.06*sw)*im.width/(w+2*m+2*b),(m+b+.11*sw)*im.height/(h+2*m+2*b)]))
  assert max(u-l for l,u in crop.getextrema())>90
  im.thumbnail((316,326))
  preview.paste(im,(320*(n%4)+(320-im.width)//2,330*(n//4)+(330-im.height)//2))
  results.append([code,w,h,b,round(ppi,2),len(marks),doc.metadata['title'],hashlib.sha256(raw).hexdigest()])
 assert seen=={'HK-0'+str(i)+'-'+key for i in [1,2,3] for key in spec}
 preview.save(dev/(task+'.jpg'),quality=93)
 print(theme,len(results),'PASS')
 if task=='default':
  assert z.read(rows[3][0])==(dev/'single.pdf').read_bytes()
  z.extractall(dst)
  with (dst/'印前核验.csv').open('w',encoding='utf-8-sig',newline='') as f:
   cw=csv.writer(f);cw.writerow(['编号','实测裁切宽mm（取整）','实测裁切高mm（取整）','四边各出血mm（取整）','最低有效ppi','裁切线数','PDF标题','SHA256']);cw.writerows(results)
assert len(fitz.open(dst/'一页说明.pdf'))==1
assert len(list((dst/'关键截图').glob('*.png')))==5


