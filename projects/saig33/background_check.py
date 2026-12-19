"""Synthetic prompts and fake image response. No real image API traffic."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys
home='https://projects.wuduoyi.cn/saig33/'
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page(viewport=dict(width=390,height=844),is_mobile=True)
 errors=[];calls=[];held=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(10000)
 if '--live' not in sys.argv:t.route(home,lambda r:r.fulfill(path=Path('index.html')))
 desc='湖边两人垂钓，水面泛起涟漪'
 def api(r):
  data=r.request.post_data_json
  if data['style']=='reply':r.fulfill(json={'replies':['十年后，你还想去钓鱼吗？']})
  elif data['style']=='drafts':r.fulfill(json=dict(scene=desc,drafts=dict(warm='我的家书',brief='短笺',plain='直白版')))
  else:
   held.append(r);calls.append(data)
 t.route(home+'api/*',api)
 t.route(home+'api/session',lambda r:r.fulfill(json={'token':'test-session'}))
 assert t.goto(home,timeout=60000).body()==Path('index.html').read_bytes()
 t.fill('#answer','周末和爸爸钓鱼');t.click('#continue');t.wait_for_selector('#question:not(.pending)')
 assert not calls
 t.click('#arrange');t.wait_for_selector('#letter')
 while not held:t.wait_for_timeout(20)
 assert calls==[dict(style='ink',source=desc,consent=True)]
 t.fill('#letter','我的手改稿')
 assert '正在绘制' in t.inner_text('#artBadge') and not t.is_visible('#print') and not t.is_visible('#cardPreview')
 t.click('#finish')
 assert t.is_visible('#waitingArt') and not t.is_visible('#confirmArt') and not t.is_visible('#seal')
 t.click('#back');assert t.input_value('#letter')=='我的手改稿'
 t.click('#finish')
 held.pop().fulfill(status=502,json={})
 t.wait_for_selector('#retryArt')
 assert not t.is_visible('#confirmArt')
 t.click('#retryArt')
 while not held:t.wait_for_timeout(25)
 image=base64.b64encode(Path('sample.jpg').read_bytes()).decode()
 held.pop().fulfill(json=dict(image=image))
 t.wait_for_selector('#confirmArt')
 assert t.inner_text('#artName')=='随信背景' and t.evaluate('selectedArt(activeArt()).automatic===true')
 t.click('#back');assert not t.is_visible('#print') and not t.is_visible('#confirmArt')
 t.select_option('#version','4');t.click('#finish')
 assert t.inner_text('#artName')=='随信背景'
 t.click('#flipPreview');assert t.is_visible('.postBody')
 assert t.inner_text('.postBody').find('短笺')>=0
 assert len(calls)==2 and not errors,errors
 for action in ('#useLocalArt','#stopAuto'):
  held.clear()
  t.goto(home,timeout=60000)
  t.fill('#answer','今天跟爸爸一起去钓鱼');t.click('#continue');t.wait_for_selector('#question:not(.pending)')
  t.click('#arrange');t.wait_for_selector('#letter')
  t.wait_for_selector('#artBadge.drawing')
  t.click('#finish');t.wait_for_selector('#waitingArt')
  assert t.is_visible('#useLocalArt') and t.is_visible('#stopAuto')
  t.click(action)
  if action=='#useLocalArt':
   assert t.is_visible('#pass') and '本机' in t.inner_text('#artName')
   t.fill('#pass','not-a-real-password')
  else:
   assert t.is_visible('#letter') and not t.is_visible('#confirmArt')
  if held:held.pop().fulfill(json=dict(image=image))
  t.wait_for_timeout(180)
  if action=='#useLocalArt':assert t.input_value('#pass')=='not-a-real-password' and t.inner_text('#artName')=='本机插画'
  assert not errors,errors
 print('PASS pending, failure, retry, actual image, return, switch, flip, skip and stop')
 b.close()
