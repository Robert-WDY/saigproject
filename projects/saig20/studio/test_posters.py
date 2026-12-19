from smoke import post,token
from playwright.sync_api import sync_playwright
import time,sys
from PIL import Image
brief='画一张复古水彩海报，参考图片里碗的样式、配菜和颜色，清晨阳光落在老木桌上，主标题写「过早啦」，小字写「鱼籽炸酱面」。'
base='https://projects.wuduoyi.cn/saig20/'
assert post('create',kind='menu',ref='bowl',brief='测试')[0]==400
assert post('create',kind='poster',upload='aW1hZ2U=',ref='bowl',brief='测试')[0]==400
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1280,'height':864})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(base)
 p.set_default_timeout(12000)
 assert p.locator('figure').count()==2 and '菜单' not in p.locator('body').inner_text()
 p.screenshot(path='result/海报首页.jpg',quality=91)
 p.locator('.zoom').first.click();p.wait_for_selector('#big[open]');p.click('#back')
 p.click('#open')
 p.set_input_files('#file','v2/.build/ref-bowl.jpg')
 p.wait_for_selector('#remove')
 p.click('#remove')
 assert p.evaluate("upload.length")==0
 p.set_input_files('#file','v2/.build/ref-bowl.jpg')
 p.wait_for_selector('#remove');p.fill('#brief',brief)
 p.set_viewport_size({'width':390,'height':844})
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.screenshot(path='result/上传预览.jpg',quality=90)
 done=next((j for j in post('history')[1]['items'] if j['brief']==brief and j.get('upload') and j['status']!='error'),None)
 if done:p.evaluate('id=>remember(id)',done['id'])
 p.fill('#pass',token)
 p.click('#go')
 last=''
 for _ in range(100):
  text=p.locator('#status').inner_text()
  if text!=last:print(text);last=text
  if p.locator('#answer').is_visible() or not p.evaluate('busy'):break
  p.wait_for_timeout(3000)
 assert p.locator('#answer').is_visible(),(last,errors)
 p.screenshot(path='.build/upload-result.jpg')
 with p.expect_download() as save:p.click('#save')
 save.value.save_as('result/上传生成实测.png')
 assert Image.open('result/上传生成实测.png').size==(1440,2036)
 p.click('#again');p.wait_for_selector('#remove')
 assert p.input_value('#brief')==brief
 print('Result verified',[(x.get('upload'),x.get('mode'),x['status']) for x in post('history')[1]['items'] if x['brief']==brief],errors)
 b.close()
