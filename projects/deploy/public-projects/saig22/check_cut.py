from pathlib import Path
from zipfile import ZipFile
import pymupdf as pdf,subprocess
d=Path('../../../saig22-dev')
for screen in [1400,390]:
 for i in range(4):
  path=d/f'cut-{screen}-{i}.pdf'
  doc=pdf.open(path)
  p=doc[0]
  mm=tuple(round(a*25.4/72,3) for a in (p.rect.width,p.rect.height))
  assert mm==((78,52) if i==0 else (65,65))
  assert b'W n' in p.read_contents() and p.get_images()[0][1]
  pm=p.get_pixmap(matrix=pdf.Matrix(2,2),alpha=True)
  assert pm.pixel(1,1)[-1]==(255 if i==3 else 0)
  assert pm.pixel(pm.width//2,pm.height//2)[-1]==255
  if i==0:assert pm.pixel(1,pm.height//2)[-1]==0
  print(screen,i,mm)
  if screen==1400:subprocess.run(['pdftoppm','-r','96','-png','-singlefile',str(path),str(d/f'proof{i}')],check=True)
with ZipFile(d/'magnet.zip') as z:
 assert z.testzip()==None and '刀线.svg' in z.namelist()
 for name,mm in [('印刷.pdf',71),('成品.pdf',65)]:
  f=pdf.open('pdf',z.read(name))
  assert round(f[0].rect.width*25.4/72,3)==mm
with ZipFile(d/'batchOne.zip') as z:
 assert z.testzip()==None and len([k for k in z.namelist() if k.startswith('成品/')])==3
print('PDF checks passed')
