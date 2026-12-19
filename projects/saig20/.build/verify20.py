from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,http.server,threading,shutil,functools,hashlib,zipfile,json,time,os
tmp=Path('.build')
online='--remote' in sys.argv
if online:
 url='https://projects.wuduoyi.cn/saig20/'
 label='remote'
else:
 label='local'
 d=tmp/'preview-web'
 shutil.copytree(tmp/'public',d,dirs_exist_ok=True)
 for key,f in json.loads((tmp/'deploy20/downloads.json').read_text(encoding='utf8')).items():
  shutil.copy(Path('交付包')/f,d/key)
 srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(d)))
 threading.Thread(target=srv.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{srv.server_port}/'
with sync_playwright() as pl:
 b=pl.chromium.launch()
 errors=[]
 ctx=b.new_context(viewport={'width':1366,'height':840},permissions=['clipboard-read','clipboard-write'])
 pg=ctx.new_page()
 pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.on('requestfailed',lambda r:print('request failed',r.url,r.failure))
 pg.set_default_timeout(42000)
 started=time.time()
 for attempt in range(5):
  try:
   resp=pg.goto(url,wait_until='domcontentloaded',timeout=20000)
   assert resp.status==200,resp.status
   break
  except Exception as e:
   if attempt==2:raise
   print(e);time.sleep(1.5)
 print('HTML',round(time.time()-started,2),pg.title())
 def show(i):
  pg.locator('nav button').nth(i).click()
  pg.evaluate('Promise.all([...document.querySelectorAll("section.active img")].filter(i=>i.offsetWidth).map(i=>{i.loading="eager";return i.decode()}))')
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
 def snap(k,full=False):
  pg.screenshot(path=tmp/(label+k+'.jpg'),type='jpeg',quality=83,full_page=full)
 show(0)
 print('poster',round(time.time()-started,2))
 snap('pc')
 pg.locator('aside img').first.click()
 assert pg.locator('dialog').is_visible()
 pg.keyboard.press('Escape')
 show(1)
 show(2)
 pg.locator('input').nth(1).fill('18')
 pg.locator('input').nth(1).fill('20')
 pg.locator('input').nth(2).fill('')
 assert pg.locator('#price0').text_content()=='20' and not pg.locator('#dish1').text_content()
 pg.evaluate('document.querySelector("svg image").getAttributeNS("http://www.w3.org/1999/xlink","href").length>2000000')
 with pg.expect_download() as dl:pg.locator('#save').click()
 dl.value.save_as(tmp/(label+'-menu.svg'))
 assert '>20</text>' in (tmp/(label+'-menu.svg')).read_text(encoding='utf8')
 pg.pdf(path=tmp/(label+'-menu.pdf'),prefer_css_page_size=True,print_background=True)
 import pymupdf as pdf
 doc=pdf.open(tmp/(label+'-menu.pdf'))
 print('printed',len(doc),doc[0].rect,doc[0].get_text()[:110])
 assert len(doc)==1 and '20' in doc[0].get_text()
 pg.locator('#reset').click()
 assert pg.locator('#dish1').text_content()=='牛肉炸酱面'
 show(3)
 show(4)
 for name in ['title','body','dp']:
  pg.locator('button[onclick*="'+name+'"]').click()
  pg.wait_for_function("document.querySelector('#toast').textContent==='已复制'",timeout=3000)
  assert pg.evaluate('navigator.clipboard.readText()').splitlines()==pg.locator('#'+name).text_content().splitlines()
  pg.evaluate("document.querySelector('#toast').textContent=''")
 for w in [390,320,1024]:
  pg.set_viewport_size({'width':w,'height':844})
  for i in range(5):
   show(i)
   if w==390:snap('mobile'+str(i),True)
 pg.set_viewport_size({'width':390,'height':844})
 pg.goto(url+'talk.html')
 pg.locator('#start').click()
 pg.wait_for_function("document.querySelector('time').textContent==='04:59'")
 pg.locator('#start').click()
 snap('talk')
 pg.locator('#reset').click()
 assert pg.locator('time').text_content()=='05:00'
 assert pg.evaluate('document.images[0].naturalWidth')>300
 assert not errors,errors
 print('all tests passed',url)
 b.close()


