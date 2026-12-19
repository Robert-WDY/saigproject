from playwright.sync_api import sync_playwright
import requests,concurrent.futures
base='https://projects.wuduoyi.cn/saig20/'
def probe(name):
 for _ in range(3):
  try:
   with requests.get(base+name,headers={'Range':'bytes=0-31'},stream=True,timeout=15) as r:
    assert r.status_code in [200,206],r.status_code
    data=next(r.iter_content(16))
    if name.endswith('pdf'):assert data.startswith(b'%PDF')
    if name.endswith('zip'):assert data.startswith(b'PK')
    print(name,r.status_code,r.headers.get('Content-Range') or r.headers.get('Content-Length'))
    return
  except Exception as err:print(err)
 raise AssertionError(name)
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
 list(pool.map(probe,['print20.pdf','print1.pdf','print2.pdf','food.pdf','final20.zip','talk.html']))
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':390,'height':844})
 p.on('pageerror',lambda e:print('ERROR',e))
 p.goto(base,wait_until='domcontentloaded')
 p.wait_for_selector('#result',timeout=10000)
 assert p.locator('#result img').count()==9
 p.locator('#result .six20').scroll_into_view_if_needed()
 p.evaluate("Promise.all([...document.querySelectorAll('#result img')].map(im=>im.decode()))")
 print('public images loaded',p.locator('header').bounding_box()['y'])
 for k in ['poster','menu','social','result']:
  p.click('nav a[href="#'+k+'"]')
  p.wait_for_selector('#'+k,timeout=7000)
  print(k,p.locator('nav .on').inner_text())
 b.close()
