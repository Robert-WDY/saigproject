import pymupdf as pdf,sys,subprocess
from pathlib import Path
from PIL import Image
base=Path('saig22/街景明信片')
d=Path('saig22-dev')
overview=Image.new('RGB',(1260,1290),'#e6dfcd')
for i,n in enumerate(['梧桐晴日','窗边听雨','茶商的窗台','wish']):
 f=next(base.glob('*'+n+'.pdf')) if i<3 else d/'wish.pdf'
 doc=pdf.open(f);assert len(doc)==2 and not doc.is_repaired
 subprocess.run([sys.argv[1],'-scale-to','840','-png',str(f),str(d/'verify')],check=True)
 for j,p in enumerate(doc):
  t,b=p.trimbox,p.bleedbox
  got=[round(x*25.4/72,3) for x in [t.width,t.height,t.x0-b.x0,t.y0-b.y0,b.x1-t.x1,b.y1-t.y1]]
  img=p.get_image_info()[0]
  assert got==[148,100,3,3,3,3] and len(p.get_drawings())==8
  assert min(img['width']*25.4/154,img['height']*25.4/106)>320 and ('BACK' if j else 'FRONT') in p.get_text()
  assert all(abs(x-y)<.01 for x,y in zip(b,img['bbox']))
  if i<3:
   im=Image.open(d/f'verify-{j+1}.png');im.thumbnail((620,420));overview.paste(im,(j*630+(630-im.width)//2,i*430+5))
 print(n,'PASS')
overview.save(d/'check-pc.jpg',quality=94)
