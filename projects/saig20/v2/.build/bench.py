from playwright.sync_api import sync_playwright
import time
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':390,'height':844})
 p.on('pageerror',lambda e:print('error',e))
 for page in ['','studio.html']:
  for i in range(3):
   try:
    t=time.monotonic()
    p.goto('https://projects.wuduoyi.cn/saig20/'+page,timeout=16000)
    if page:p.wait_for_function('!!asset')
    else:p.evaluate("Promise.all([...document.querySelectorAll('#posters img')].map(i=>i.decode()))")
    print(page or 'home',round(time.monotonic()-t,2),p.evaluate("performance.getEntriesByType('navigation')[0].encodedBodySize"),p.evaluate("performance.getEntriesByType('resource').map(r=>[r.name.slice(-20),r.encodedBodySize])"))
    break
   except Exception as e:print(str(e)[:80]);time.sleep(1)
  if not page:
   p.locator('#posters img').first.click()
   p.wait_for_function("document.querySelector('dialog img').naturalWidth==900")
   p.keyboard.press('Escape')
   for i in [1,2,3]:
    p.locator('nav button').nth(i).click()
    if i==2:p.locator('#dish0').wait_for()
    else:p.evaluate("Promise.all([...document.querySelectorAll('.active img')].map(i=>i.decode()))")
   print('HD menu editor social OK')
