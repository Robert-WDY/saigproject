from pathlib import Path
import os
from playwright.sync_api import sync_playwright
os.chdir(Path(__file__).parent)
url='https://projects.wuduoyi.cn/jiang-an/'
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chromium',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(15000)
 p.goto(url,timeout=35000)
 p.screenshot(path='手机首页.png')
 p.tap('#feature')
 p.wait_for_function("audio.currentTime>0.1")
 p.tap('#pause')
 assert p.evaluate('audio.paused')
 p.tap('#seek')
 assert p.evaluate('audio.currentTime>4')
 p.tap('#trackName')
 assert p.locator('#detail a').count()==1
 p.tap('#info .close');p.tap('#dismiss')
 p.tap('#shuffle')
 assert '明信片' in p.inner_text('#examples')
 p.tap('#lang');p.tap('#feature')
 p.wait_for_function("audio.currentTime>0 && audio.src.includes('-en.mp3')")
 p.tap('#dismiss');p.tap('#lang')
 p.tap('#browse');assert p.locator('.entry').count()==10
 p.locator('.play').first.tap()
 p.wait_for_function("audio.currentTime>0.1")
 p.tap('#keyboard')
 for q in ['巴公房子是哪年建成的？','那它在哪儿？']:
  p.fill('#q',q)
  with p.expect_response('**/api/chat',timeout=48000) as r:p.tap('#send')
  assert r.value.ok
  p.wait_for_selector('.pending',state='detached')
  print(p.locator('.exchange').last.inner_text(),flush=True)
 assert p.locator('.reply').count()==2
 p.tap('#mic')
 p.screenshot(path='多轮追问.png')
 p.locator('.cite').first.tap()
 assert p.locator('#detail a').count()==1
 p.screenshot(path='核对出处.png')
 p.tap('#info .close')
 p.tap('#return');assert p.is_visible('#cover')
 p.tap('#return');assert p.is_visible('#messages') and p.locator('.reply').count()==2
 p.tap('#share');p.screenshot(path='扫码入口.png');p.tap('#qr .close')
 for w in (320,375,390,430):
  p.set_viewport_size({'width':w,'height':844})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.reload()
 assert p.locator('.reply').count()==2
 d=b.new_page(viewport={'width':1360,'height':864})
 d.on('pageerror',lambda e:errors.append(str(e)))
 d.goto(url)
 d.screenshot(path='电脑扫码.png')
 for width in [320,360,390,430,768,834,1360]:
  d.set_viewport_size(dict(width=width,height=800))
  for _ in range(2):
   d.click('#lang')
   assert d.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 b.close()
 print('OK')
