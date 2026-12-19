from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as pdf
import xml.etree.ElementTree as ET
from PIL import Image, ImageChops
from urllib.parse import unquote
import re,hashlib,io,os
r=Path(__file__).resolve().parent
os.chdir(r)
def clean(text):return re.sub(r'\s','',text)
def rules(text):
 assert 'AI生成' in clean(text) and not re.search('最正宗|第一|最好|顶级|全网最|功效|补脑|养胃|降脂|增强免疫|治愈|绝对|保证',clean(text))
def sizes(t,b,w,h,extra):
 for n,m in zip([t.width,t.height,*[abs(a-c) for a,c in zip(t,b)]],[w,h]+[extra]*4):
  assert abs(n*25.4/72-m)<.02
def unique(keys):assert len(set(keys))==12
def reject(fn,*args):
 try:fn(*args)
 except AssertionError:return
 raise AssertionError('missed negative case')
files=sorted(Path('印刷').glob('*.pdf'))
assert len(files)==6
for f in files:
 with pdf.open(f) as d:
  assert len(d)==1
  p=d[0];t=p.trimbox;b=p.bleedbox
  w,h=(420,594) if f.stem.startswith('A2') else (297,420)
  extra=3 if '-bleed' in f.stem else 0
  sizes(t,b,w,h,extra)
  reject(sizes,t+(-2,0,0,0),b,w,h,extra)
  txt=p.get_text(clip=t)
  rules(txt);assert '鱼籽炸酱面' in txt and '陶仙居' in txt
  assert p.get_fonts() and all(font[1]!='n/a' or (font[2]=='Type3' and '/CharProcs' in d.xref_object(font[0])) for font in p.get_fonts())
  info=p.get_image_info()
  if w==420:assert not info and len(p.get_drawings())>50
  else:
   assert len(info)==1
   im=info[0];rect=pdf.Rect(im['bbox']);dpi=min(im['width']*72/rect.width,im['height']*72/rect.height)
   assert dpi>=300
  pix=p.get_pixmap(matrix=pdf.Matrix(.5,.5),alpha=True)
  for x,y in [(2,pix.height//2),(pix.width-3,pix.height//2),(pix.width//2,2),(pix.width//2,pix.height-3)]:assert pix.pixel(x,y)[3]>245
  print('PASS',f.name,w,h,'bleed',extra,'vector' if w==420 else round(dpi,1))
assert Image.open('印刷/A3-单品菜单.png').size==(3508,4961)
svg=sorted(Path('可编辑').glob('*.svg'));assert len(svg)==18
def svg_text(f):
 root=ET.parse(f).getroot()
 return ''.join(v.text or '' for v in root.iter('{http://www.w3.org/2000/svg}text'))
for f in svg:rules(svg_text(f))
reject(rules,'陶仙居');reject(rules,'AI 生成 第 一');reject(rules,'AI 生成 养胃')
assert len(list(Path('图文').glob('*.png')))==12
keys=[];errors=[]
with sync_playwright() as pl:
 b=pl.chromium.launch()
 pg=b.new_page(offline=True,viewport={'width':1080,'height':1440})
 pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.on('request',lambda req:errors.append(req.url) if req.url.startswith(('http:','https:')) else None)
 for f in sorted(Path('可编辑').glob('0*.svg')):
  pg.goto(f.resolve().as_uri());pg.evaluate('document.fonts.ready')
  assert pg.locator('text').filter(has_text='AI 生成').is_visible()
  im=Image.open(Path('图文')/(f.stem[:2]+('-正文' if '正文' in f.name else '-封面')+'.png')).convert('RGB')
  assert im.size==(1080,1440)
  keys.append(hashlib.sha256(im.tobytes()).digest())
  assert not ImageChops.difference(im,Image.open(io.BytesIO(pg.screenshot())).convert('RGB')).getbbox(),f
 unique(keys);reject(unique,keys[:11]+[keys[0]])
 print('PASS 18 SVG labels, 12 unique 1080x1440 PNG exact render matches; rejected duplicate, missing label, unsafe copy and 2pt trim shifts')
 pg.goto((r/'说明.html').as_uri());pg.pdf(path='一页说明.pdf',prefer_css_page_size=True,print_background=True)
 with pdf.open('一页说明.pdf') as d:assert len(d)==1 and '五分钟' in d[0].get_text()
 pg.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText: async t=>window.testText=t}})")
 for width in (1440,390):
  pg.set_viewport_size({'width':width,'height':930})
  pg.goto((r/'index.html').as_uri())
  for href in pg.locator('a').evaluate_all('els=>els.map(e=>e.getAttribute("href"))'):assert Path(unquote(href)).is_file()
  for i in range(8):
   pg.locator('nav button').nth(i).click()
   assert pg.locator('section.show').count()==1
   assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth && Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)'),(i,width)
   if width==1440 and i in [0,1,3,5,7]:pg.screenshot(path=f'截图/{i+1}.png',full_page=True)
   if 1<=i<=6:
    txt=Path(f'图文/{i:02}-文案.txt').read_text('utf8')
    rules(txt);assert '#陶仙居' in txt and len(txt)>80
    button=pg.locator('section.show button');button.click()
    assert pg.evaluate('window.testText')==txt
    for a in pg.locator('section.show a[download]').all():
     with pg.expect_download(timeout=3000) as dl:a.click()
     assert dl.value.path().read_bytes()==Path(a.get_attribute('href')).read_bytes()
  print('PASS',width,'8 views, 6 clipboard payloads (mock), 18 real downloads')
 b.close()
 assert not errors,errors
 print('PASS A4 one page, five screenshots, offline')

