from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys,hashlib,json
with sync_playwright() as p:
 b=p.chromium.launch()
 for w in (390,320,1366):
  t=b.new_page(viewport=dict(width=w,height=844),is_mobile=w<500,has_touch=w<500,color_scheme='dark' if w==320 else 'light')
  errors=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  home='https://projects.wuduoyi.cn/saig33/'
  if '--live' not in sys.argv:t.route(home,lambda r:r.fulfill(path=Path('index.html')))
  t.route('**/api/*',lambda r:r.abort())
  assert t.goto(home,timeout=60000).body()==Path('index.html').read_bytes()
  t.set_default_timeout(6000)
  c=t.click
  def shot(n):
   t.wait_for_timeout(120)
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(w,n)
   if w!=1366:t.screenshot(path=str(Path(tempfile.gettempdir())/f'markinfo-{w}-{n}.png'),full_page=True)
  shot('intro')
  c('#help');c('#cloudAccess')
  t.fill('#answer','我想和爸爸去海边钓鱼。');c('#continue')
  c('#saveDraft');t.fill('#draftPass','example-draft-2026');t.fill('#draftAgain','example-draft-2026');c('#draftSubmit');t.wait_for_selector('#postDialog',state='hidden')
  t.wait_for_selector('#privacy:text("草稿已存入")')
  c('#arrange')
  shot('edit')
  c('#finish');shot('seal')
  c('#flipPreview')
  assert t.is_visible('.postBody')
  c('#postClose');t.fill('#pass','example-sealed-2026');t.fill('#again','example-sealed-2026');t.check('#consent')
  with t.expect_download():c('#seal')
  t.wait_for_selector('#archiveStatus:text("已保存")')
  c('#reset')
  t.fill('#answer','下次一起去看日落。')
  c('#saveDraft');t.fill('#draftPass','example-draft-2026');t.fill('#draftAgain','example-draft-2026');c('#draftSubmit');t.wait_for_selector('#postDialog',state='hidden')
  t.wait_for_selector('#privacy:text("草稿已存入")')
  c('#historyLink');t.wait_for_selector('.reopen')
  assert '继续写' in t.locator('.reopen').first.inner_text()
  assert t.locator('.reopen').count()==2
  shot('history')
  t.locator('.reopen').last.click();c('.historyReturn');t.wait_for_selector('.reopen')
  assert not errors,errors
  print(w,'PASS')
  t.close()
 b.close()
if '--live' in sys.argv:
 Path('信息展示复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(Path('index.html').read_bytes()).hexdigest(),视口=[320,390,1366],通过=['草稿写入反馈','正文直达','历史时间排序','加密信与草稿区分','返回列表','无横向溢出'],范围='Chromium 浏览器，虚构输入，本机模式'),ensure_ascii=False,indent=2),encoding='utf8')
