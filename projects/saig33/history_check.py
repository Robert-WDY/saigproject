from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile
home='https://projects.wuduoyi.cn/saig33/'
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
 b=p.chromium.launch()
 t=b.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
 t.set_default_timeout(8000)
 t.set_default_navigation_timeout(60000)
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 if '--live' not in sys.argv:t.route(home,lambda r:r.fulfill(path=Path('index.html')))
 t.route('**/api/**',lambda r:r.abort())
 assert t.goto(home).body()==Path('index.html').read_bytes()
 c=t.click
 c('#help');c('#cloudAccess')
 t.fill('#answer','十年后我想去海边');t.press('#answer','Enter')
 t.fill('#answer','还想带上相机')
 c('#saveDraft');t.fill('#draftPass','example-draft-2026');t.fill('#draftAgain','example-draft-2026');c('#draftSubmit');t.wait_for_selector('#postDialog',state='hidden')
 t.reload()
 c('#historyLink');c('.reopen');t.fill('#draftPass','incorrect-draft');c('#draftSubmit')
 t.wait_for_selector('#draftError:text("口令不正确")')
 assert '还想带上相机' not in t.inner_text('body')
 t.fill('#draftPass','example-draft-2026');c('#draftSubmit');t.wait_for_selector('#postDialog',state='hidden')
 assert t.input_value('#answer')=='还想带上相机' and '海边' in t.inner_text('.mine')
 c('#help');c('#cloudAccess')
 c('#arrange')
 t.fill('#letter','我的手改稿')
 t.evaluate('draftQueue');t.reload();c('#historyLink');c('.reopen');t.fill('#draftPass','example-draft-2026');c('#draftSubmit');t.wait_for_selector('#postDialog',state='hidden')
 assert t.input_value('#letter')=='我的手改稿'
 c('#finish');t.fill('#pass','example-sealed-2026');t.fill('#again','example-sealed-2026');t.check('#consent')
 with t.expect_download() as d:c('#seal')
 f=Path(tmp)/'demo.html';d.value.save_as(f)
 t.wait_for_selector('#archiveStatus:text("已保存")')
 c('#historyLink');c('.reopen');t.fill('#archivePass','example-sealed-2026');c('#archiveOpen')
 t.wait_for_selector('#postContent summary');c('#postContent summary')
 assert '还想带上相机' in t.inner_text('#postContent details')
 c('#postClose');c('#historyLink')
 t.wait_for_selector('.reopen');t.wait_for_timeout(100)
 assert t.locator('.reopen').count()==1
 t.set_input_files('#oldFiles',str(f))
 t.wait_for_selector('#importStatus:text("跳过重复 1")')
 t.once('dialog',lambda d:d.accept());c('.removePost')
 t.wait_for_selector('#savedRows:text("还没有")')
 t.set_input_files('#oldFiles',str(f));t.wait_for_selector('#importStatus:text("导入 1")')
 c('.reopen');t.fill('#archivePass','example-sealed-2026');c('#archiveOpen');c('.flipCard')
 assert '我的手改稿' in t.inner_text('.postBody') and not errors,errors
 print('PASS reload, resume, original answers, versions, encrypted import, dedup')
 b.close()
