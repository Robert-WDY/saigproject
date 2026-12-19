from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,base64,io,threading,functools,http.server
from PIL import Image
import pymupdf
tmp=Path('.build');out=Path('direct')
jobs=[json.loads((tmp/(k+'.json')).read_text('utf8')) for k in ['poster','menu']]
live='live' in sys.argv
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory='direct'))
threading.Thread(target=srv.serve_forever,daemon=True).start()
host='https://projects.wuduoyi.cn/saig20/' if live else 'http://127.0.0.1:'+str(srv.server_port)+'/'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 page=b.new_page(viewport={'width':1350,'height':920})
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
 def mock(r):
  path=r.request.url.split('/')[-1]
  if path=='image':
   j=next(j for j in jobs if j['id']==r.request.post_data_json['id'])
   return r.fulfill(body=(tmp/(j['kind']+'.img')).read_bytes(),content_type='image/png')
  if path=='create':
   j=next(j for j in jobs if j['kind']==r.request.post_data_json['kind'])
   return r.fulfill(json=j,status=202)
  r.fulfill(json={'items':jobs})
 if not live:page.route('**/api/*',mock)
 page.goto(host)
 page.set_default_timeout(55000 if live else 12000)
 if live:
  from smoke import token
 else:token='local-test'
 page.click('#auth')
 page.fill('#pass',token);page.click('#enter .red')
 page.wait_for_function("document.querySelector('#auth').textContent==='店主已登录'")
 for n,k in enumerate(['poster','menu']):
  if live:
   page.click('nav a[href="#history"]')
   page.locator('.job').filter(has_text=jobs[n]['brief']).first.get_by_text('查看成品',exact=True).click()
  else:
   page.click('nav a[href="#'+k+'"]')
   page.click('#'+k+' .go')
   page.click('nav a[href="#social"]')
   page.evaluate('window.scrollTo(0,800)')
   assert page.locator('header').bounding_box()['y']==0
   page.wait_for_function("state['"+k+"'].pages.length>0")
   page.click('nav a[href="#'+k+'"]')
   assert page.locator('#'+k+' textarea').input_value()==jobs[n]['brief']
  page.wait_for_selector('#'+k+' .save')
  page.wait_for_function("document.querySelector('#"+k+" .art img').naturalWidth===1800")
  with page.expect_download() as d:page.click('#'+k+' .save')
  d.value.save_as(out/(k+'.png'))
  assert Image.open(out/(k+'.png')).size==(1800,2546)
  page.screenshot(path=tmp/(k+'-screen.jpg'),quality=79)
  if not live:
   img=page.evaluate("""k=>{let c=document.createElement('canvas');c.width=690;c.height=976;let g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(document.querySelector('#'+k+' .art img'),0,0,690,976);return c.toDataURL('image/webp',.82)}""",k)
   (out/(k+'-demo.webp')).write_bytes(base64.b64decode(img.split(',')[1]))
  page.evaluate('window.print=()=>{}')
  page.evaluate("async k=>{window.print=()=>{};await printPages(k);const img=new Image();img.src=state[k].pages[0];await img.decode();document.querySelector('#paper').replaceChildren(img)}",k)
  doc=pymupdf.open(stream=page.pdf(prefer_css_page_size=True,print_background=True),filetype='pdf')
  print(k,len(doc),doc[0].rect)
  page.evaluate("document.querySelector('#paper').replaceChildren()")
  assert len(doc)==1
  page.set_viewport_size({'width':390,'height':844})
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  page.screenshot(path=tmp/(k+'-phone.jpg'),quality=80,full_page=True)
  page.set_viewport_size({'width':1350,'height':920})
 assert not errs,errs
 print('OK')

