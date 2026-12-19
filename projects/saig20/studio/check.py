from playwright.sync_api import sync_playwright
from pathlib import Path
from smoke import token,host,post
import time,struct,json
tmp=Path('v2/.build')
with sync_playwright() as pw:
 b=pw.chromium.launch()
 pg=b.new_page(viewport={'width':1340,'height':920})
 pg.set_default_timeout(45000)
 errors=[]
 pg.on('pageerror',lambda e:errors.append(str(e)))
 for attempt in range(4):
  try:
   pg.goto(host+'/saig20/',wait_until='domcontentloaded')
   pg.locator('a[href="studio.html"]').click(timeout=5000)
   pg.wait_for_function('!!window.document.querySelector(".source .picked")')
   break
  except Exception as e:
   if attempt==3:raise
   time.sleep(1)
 pg.wait_for_function('!!asset')
 pg.screenshot(path=tmp/'webstudio.jpg',quality=85)
 for w in [390,320,930,1340]:
  pg.set_viewport_size({'width':w,'height':900})
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
 for txt,ref in [('雨天街边门头，藏青蓝','shop'),('微距一勺鱼籽酱','roe'),('木筷夹起面条','lift'),('暖光整碗','bowl')]:
  pg.locator('#brief').fill(txt)
  pg.wait_for_function('!!asset')
  assert pg.evaluate('picked.id')==ref
 print('four matches and layouts ok')
 pg.locator('#code').fill(token)
 pg.locator('#sync').click()
 pg.locator('.history button').first.wait_for()
 print('history',pg.locator('.history button').count())
 for i in [0,1]:
  pg.locator('.history button').nth(i).click()
  pg.wait_for_function('document.querySelector("#state").textContent.startsWith("已载入作品")')
  pg.wait_for_function('!!asset')
  print('mode',pg.locator('#state').text_content())
  pg.locator('#headline').fill('一筷子，趁热拌')
  for button in ['save','raw']:
   with pg.expect_download() as f:pg.locator('#'+button).click()
   file=tmp/f'test-{i}-{button}.png'
   f.value.save_as(file)
   print(file.name,struct.unpack('>II',file.read_bytes()[16:24]))
 pg.locator('#forget').click()
 assert pg.locator('#code').input_value()==''
 assert pg.locator('.history button').count()==0
 assert not errors,errors
 print('logout and redraw ok')
 html=tmp/'comp.html'
 html.write_text('<style>body{margin:0;display:flex;gap:6px}img{width:410px}</style><img src="test-1-save.png"><img src="test-0-save.png">')
 pg.set_viewport_size({'width':826,'height':547})
 pg.goto(html.resolve().as_uri())
 pg.screenshot(path='v2/云端重绘对照.jpg',quality=90)

