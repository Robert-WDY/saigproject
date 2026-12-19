from pathlib import Path
import zipfile, tempfile, shutil, struct, zlib, hashlib,json,os
from playwright.sync_api import sync_playwright
base=Path("交付包")
for file in [*base.glob("02*/*.png"),*base.glob("01*/*.png")]:
 data=file.read_bytes()
 if b'iTXtAIGC\0' not in data:
  id='SAIG20-'+hashlib.sha256(data).hexdigest()[:16]
  obj={"AIGC":{"Label":"1","ContentProducer":"OpenAI","ProduceID":id,"ReservedCode1":"","ContentPropagator":"","PropagateID":"","ReservedCode2":""}}
  chunk=b'iTXtAIGC\0\0\0\0\0'+json.dumps(obj,separators=(',',':')).encode()
  file.write_bytes(data[:33]+struct.pack('>I',len(chunk)-4)+chunk+struct.pack('>I',zlib.crc32(chunk))+data[33:])
shutil.copy('.build/social.png','六图预览.png')
out=Path("SAIG-20-陶仙居.zip")
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for f in sorted(base.rglob('*')):
  if f.is_file(): z.write(f,'陶仙居-20/'+f.relative_to(base).as_posix())
print(out.stat().st_size)
with tempfile.TemporaryDirectory(dir='.build') as tmp,zipfile.ZipFile(out) as z:
 assert not z.testzip()
 print('files',len(z.namelist()))
 z.extractall(tmp)
 root=Path(tmp).resolve()/'陶仙居-20'
 assert len(list(root.glob('04*/关键截图/*.png')))==5
 with sync_playwright() as pl:
  b=pl.chromium.launch()
  tab=b.new_page(offline=True) if False else b.new_page()
  tab.context.set_offline(True)
  tab.goto((root/'index.html').as_uri())
  tab.evaluate('Promise.all([...document.images].filter(e=>e.src).map(i=>i.decode()))')
  tab.locator('nav button').nth(4).click()
  tab.context.grant_permissions(['clipboard-read','clipboard-write'])
  for name in ['title','body','dp']:
   tab.locator('button[onclick*="'+name+'"]').click()
   tab.wait_for_function("document.querySelector('#toast').textContent==='已复制'",timeout=2000)
   clip=tab.evaluate("navigator.clipboard.readText()")
   print(name,len(clip),len(tab.locator('#'+name).text_content()));assert clip.splitlines()==tab.locator('#'+name).text_content().splitlines()
   tab.evaluate("document.querySelector('#toast').textContent=''")
  print('offline assets and copying ok')
  for f in root.glob('01*/*.png'):
   tab.goto(f.as_uri())
   print(f.name,tab.evaluate('[document.images[0].naturalWidth,document.images[0].naturalHeight]'))
  b.close()


