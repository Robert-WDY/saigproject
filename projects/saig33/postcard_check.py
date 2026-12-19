from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,hashlib,json
home='https://projects.wuduoyi.cn/saig33/'
checks=[]
with sync_playwright() as p:
 b=p.chromium.launch()
 for w in [390,1366]:
  t=b.new_page(viewport=dict(width=w,height=850),is_mobile=w==390,has_touch=w==390)
  t.set_default_timeout(7500)
  t.set_default_navigation_timeout(60000)
  errors=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  if '--live' not in sys.argv:t.route(home+'*',lambda r:r.fulfill(path=Path('index.html')))
  t.route('**/api/**',lambda r:r.abort())
  def check(label,cond):
   assert cond,(label,errors)
   checks.append(str(w)+' '+label)
  def shot(name):
   if w==390:t.screenshot(path=name+'.png')
  assert t.goto(home+'?postcards=1').body()==Path('index.html').read_bytes()
  click=t.click
  check('案例入口打开三张卡',t.locator('.sampleTabs button').count()==3)
  for i in range(3):
   t.locator('.sampleTabs button').nth(i).click()
   t.wait_for_timeout(280)
   check('正面图像',t.is_visible('.postFront') and not t.is_visible('.postBack'))
   if not i:shot('案例正面')
   click('.flipCard');t.wait_for_timeout(320)
   check('背面正文',len(t.inner_text('.postBody'))>45)
   if not i:shot('案例背面')
  click('#postClose')
  click('#help');click('#cloudAccess')
  text='我想和爸爸去钓鱼。'
  t.fill('#answer',text);t.press('#answer','Enter')
  check('首句回车直接发送',t.inner_text('.mine')==text)
  click('#arrange');click('#finish');click('#cardPreview');click('.flipCard')
  check('校对翻面',t.inner_text('.postBody')==t.text_content('#preview'))
  click('#postClose');t.fill('#pass','example-sealed-2026');t.fill('#again','example-sealed-2026');t.check('#consent')
  with t.expect_download():click('#seal')
  t.wait_for_selector('#archiveStatus:text("已保存")')
  t.goto(home)
  click('#historyLink');click('.reopen')
  check('重开后仍上锁',text not in t.inner_text('body'))
  t.fill('#archivePass','bad');click('#archiveOpen');t.wait_for_selector('#archiveError:text("无法打开")')
  t.fill('#archivePass','example-sealed-2026');click('#archiveOpen');click('.flipCard')
  check('解锁还原正文','爸爸' in t.inner_text('.postBody'))
  click('#postClose');click('#historyLink')
  t.once('dialog',lambda d:d.accept());click('.removePost')
  t.wait_for_selector('#savedRows:text("还没有")')
  check('删除历史并检查无异常',not errors)
  click('#postClose')
  click('#help');click('#cloudAccess')
  t.fill('#answer','一封很长的信。');t.press('#answer','Enter');click('#arrange')
  t.fill('#letter','很久没写信了。'*185+'信末。')
  click('#finish');click('#cardPreview');click('.flipCard')
  check('长信可滚到末尾',t.eval_on_selector('.postBody',"(el)=>{el.scrollTop=el.scrollHeight;return el.scrollTop>0 && el.scrollWidth<=el.clientWidth+1 && el.textContent.endsWith('信末。')}"))
  click('#postClose');t.fill('#pass','example-sealed-2026');t.fill('#again','example-sealed-2026');t.uncheck('#keepArchive');t.check('#consent')
  with t.expect_download():click('#seal')
  click('#historyLink');t.wait_for_selector('#savedRows:text("还没有")')
  check('未勾选不保留历史',not t.locator('.reopen').count() and not errors)
  t.close()
 b.close()
print(len(checks),'passed')
if '--live' in sys.argv:Path('明信片复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(Path('index.html').read_bytes()).hexdigest(),通过=checks),ensure_ascii=False,indent=2),encoding='utf8')
