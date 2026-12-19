from playwright.sync_api import sync_playwright
from pathlib import Path
import pymupdf as pdf,sys,struct
tmp=Path('v2/.build')
online='live' in sys.argv
base='https://projects.wuduoyi.cn/saig20/' if online else (tmp/'styles').resolve().as_uri()+'/'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1350,'height':940})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(base+'menu.html')
 for n in (1,5,35):
  p.fill('#list','\n'.join(('# 面食\n' if i%6==0 else '')+f'菜品{i} {10+i}.5 元/碗' for i in range(n)))
  for i in range(4):
   p.locator('#styles button').nth(i).click()
   doc=pdf.open(stream=p.pdf(prefer_css_page_size=True,print_background=True),filetype='pdf')
   assert len(doc)==p.locator('svg').count(),(n,i,len(doc),p.locator('svg').count())
   text=''.join(x.get_text() for x in doc)
   assert all(f'菜品{k}' in text and f'{10+k}.5元/碗' in text for k in range(n)),text[:80]
   if n==35:print('pages',i,len(doc))
 p.fill('#list','# 炸酱面\n鱼籽炸酱面 18 元/碗\n牛肉面 20 碗\n# 烧梅\n财鱼烧梅 12 元/份')
 p.locator('#styles button').first.click()
 with p.expect_download() as dl:p.click('#png')
 dl.value.save_as(tmp/'menu-sample.png')
 print(struct.unpack('>II',(tmp/'menu-sample.png').read_bytes()[16:24]))
 p.set_viewport_size({'width':390,'height':845})
 assert p.evaluate('document.documentElement.scrollWidth<=390')
 p.goto(base+'studio.html')
 if not online: p.wait_for_timeout(300)
 else:p.wait_for_function('!!asset')
 assert p.locator('#save').is_disabled() and p.locator('#art option').count()==6
 print('errors',errors)
 assert not errors
 if online:
  from smoke import token
  p.fill('#code',token)
  p.click('#sync')
  p.locator('.history button').first.click()
  p.wait_for_function("document.querySelector('#state').textContent.startsWith('已选历史图')",timeout=60000)
  assert p.locator('#save').is_disabled()
  p.locator('canvas').screenshot(path=tmp/'art-preview.jpg',quality=88)
  print('history OK')

