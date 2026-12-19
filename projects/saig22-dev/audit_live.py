from pathlib import Path
from zipfile import ZipFile
import csv,json,pymupdf as pdf,io,hashlib,sys
from PIL import Image
dev=Path(__file__).resolve().parent
for which in sys.argv[1:]:
 z=ZipFile(dev/which/'sample.zip')
 assert z.testzip() is None and len(z.namelist())==14
 data=json.loads(z.read('取材记录.json'))
 rows=list(csv.reader(io.StringIO(z.read('素材来源.csv').decode('utf-8-sig'))))
 assert len(rows)==13 and {r[0] for r in rows[1:]}=={f for f in z.namelist() if f.endswith('.pdf')}
 assert len({c['sha256'] for c in data['cards']})==3
 sheet=Image.new('RGB',(1200,870),'#ddd')
 for n,r in enumerate(rows[1:]):
  name=r[0];doc=pdf.open(stream=z.read(name),filetype='pdf')
  w,h,b={'PC':(148,100,3),'BG':(240,260,5),'MG':(65,65,3),'ART':(148,100,0)}[name.split('-')[2]]
  assert not doc.is_repaired and len(doc)==(2 if name.split('-')[2]=='PC' else 1)
  for j,p in enumerate(doc):
   T,B=p.trimbox,p.bleedbox
   assert [round(x*25.4/72,2) for x in (T.width,T.height,T.x0-B.x0,T.y0-B.y0,B.x1-T.x1,B.y1-T.y1)]==[w,h,b,b,b,b]
   assert len(p.get_drawings())==(8 if b else 0)
   assert 'AI GENERATED' in p.get_text() or not b
   a=p.get_image_info()[0]
   assert all(abs(x-y)<.01 for x,y in zip(a['bbox'],B))
   if j==0:
    scale=min(294/T.width,280/T.height)
    pix=p.get_pixmap(matrix=pdf.Matrix(scale,scale),clip=T)
    im=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
    sheet.paste(im,((n%4)*300+(300-im.width)//2,(n//4)*290+(290-im.height)//2))
 sheet.save(dev/which/'check.jpg',quality=90)
 print(which,len(rows)-1,'PDF / 15 pages PASS',data['start'],data['end'],[r[-1] for r in rows[1:5]])

