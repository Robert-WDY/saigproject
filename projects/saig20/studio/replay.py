from smoke import token
from playwright.sync_api import sync_playwright
import time
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1280,'height':950})
 p.on('pageerror',lambda e:print(str(e)))
 p.goto('https://projects.wuduoyi.cn/saig20/studio.html')
 p.wait_for_function('!!asset')
 p.fill('#brief','俯拍整碗鱼籽炸酱面，青绿和朱红的复古版画，木刻刀痕，背景简洁。')
 p.select_option('#art',index=2)
 p.fill('#code',token)
 from smoke import post
 job=post('history')[1]['items'][0]
 assert job['style']==2 and job['status']=='done'
 p.route('**/api/create',lambda r:r.fulfill(json=job,status=202))
 p.click('#paint')
 for i in range(110):
  p.wait_for_timeout(2400)
  if p.locator('#transfer').is_enabled():break
  if i%10==0:print(p.locator('#state').inner_text())
  if i>24:break
 print(p.locator('#state').inner_text())
 assert p.locator('#transfer').is_enabled()
 with p.expect_popup() as pop:p.click('#transfer')
 tab=pop.value
 tab.wait_for_selector('svg image')
 tab.fill('#list','# 炸酱面\n鱼籽炸酱面\n牛肉炸酱面\n猪肉炸酱面\n# 烧梅\n财鱼烧梅\n香菇烧梅')
 tab.evaluate("document.querySelector('header').remove()")
 tab.set_viewport_size({'width':1200,'height':1040})
 tab.wait_for_timeout(500)
 tab.locator('svg').first.screenshot(path='v2/版画菜单示例.png')
 print('transfer ok')

