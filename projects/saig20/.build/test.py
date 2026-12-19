from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as pdf, subprocess,struct,xml.etree.ElementTree as ET
root=Path('交付包').resolve()
tmp=Path('.build').resolve()
ss=root/'04_演示'/'关键截图'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 pg=b.new_page(viewport={'width':1440,'height':960})
 errors=[]
 pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.goto((tmp/'guide.html').as_uri())
 pg.pdf(path=root/'一页说明.pdf',prefer_css_page_size=True,print_background=True)
 subprocess.run(['pdftoppm','-singlefile','-scale-to','1100','-png',str(root/'一页说明.pdf'),str(tmp/'guide')],check=True)
 print('guide',len(pdf.open(root/'一页说明.pdf')))
 pg.goto((root/'index.html').as_uri())
 names=['双海报','两版菜单','菜单编辑','六图轮播','发布文案']
 def show(i):
  pg.locator('nav button').nth(i).click()
  pg.evaluate('document.fonts.ready')
  pg.evaluate("Promise.all(Array.from(document.images).filter(i=>i.src).map(i=>i.decode()))")
 for i,k in enumerate(names):
  show(i)
  print(k,pg.evaluate('[document.body.scrollHeight,document.documentElement.scrollWidth]'))
  pg.screenshot(path=ss/f'{i+1:02}-{k}.png',full_page=True)
  if i==0:
   pg.locator('aside img').first.click()
   assert pg.locator('dialog').is_visible()
   pg.keyboard.press('Escape')
  if i==2:
   pg.locator('input').nth(1).fill('23.5')
   pg.locator('input').nth(2).fill('')
   assert pg.locator('#price0').text_content()=='23.5' and not pg.locator('#dish1').text_content()
   with pg.expect_download() as dl:pg.locator('#save').click()
   dl.value.save_as(tmp/'example.svg')
   assert '23.5' in ''.join(ET.parse(tmp/'example.svg').getroot().itertext())
   pr=pdf.open(stream=pg.pdf(print_background=True,prefer_css_page_size=True),filetype='pdf')
   print('print',len(pr),pr[0].rect)
   assert len(pr)==1 and '23.5' in pr[0].get_text()
   pg.locator('#reset').click()
   assert pg.locator('#dish1').text_content()=='牛肉炸酱面' and pg.locator('#price0').text_content()==''
 assert not errors,errors
 assert all((root/i).exists() for i in pg.locator('a').evaluate_all('els=>els.map(e=>e.getAttribute("href"))'))
 pg.set_viewport_size({'width':390,'height':844})
 for i in range(5):
  show(i)
  assert pg.evaluate('document.documentElement.scrollWidth')<=390
 print('mobile ok')
 for f in sorted((root/'01_门店印刷').rglob('*.pdf')):
  d=pdf.open(f)
  assert len(d)==1
  w,h=(420,594) if f.name.startswith('A2') else (297,420)
  assert abs(d[0].trimbox.width*25.4/72-w)<0.01 and abs(d[0].trimbox.height*25.4/72-h)<0.01
  assert abs(d[0].rect.width*25.4/72-w-(6 if '出血' in f.name else 0))<0.01
  assert 'AI生成示意图' in ''.join(d[0].get_text().split())
 for f in (root/'03_可编辑源文件').glob('*.svg'):
  text=''.join(ET.parse(f).getroot().itertext())
  assert text.count('AI 生成示意图')>=2 and '第一' not in text and '最' not in text
 for f in (root/'02_小红书').glob('*.png'):
  assert struct.unpack('>II',f.read_bytes()[16:24])==(1080,1440)
 def gallery(files,name,n,w):
  pg.set_viewport_size({'width':w,'height':30})
  f=tmp/(name+'.html')
  f.write_text('<style>body{margin:0;display:grid;grid-template-columns:repeat('+str(n)+',1fr);gap:6px;background:#ddd}img{width:100%}</style>'+''.join('<img src="'+i.resolve().as_uri()+'">' for i in files))
  pg.goto(f.as_uri())
  pg.screenshot(path=tmp/(name+'.png'),full_page=True)
 gallery(sorted(ss.glob('*.png')),'shots',2,1320)
 gallery(sorted((root/'02_小红书').glob('*.png')),'social',3,1080)
 gallery(sorted(tmp.glob('p?_?.png')),'check',4,1280)
 print('complete',errors)

