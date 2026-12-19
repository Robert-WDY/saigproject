"""No cloud use. Exercise prompt insertion, automatic artwork, sealing and reopening."""
import sys,tempfile,hashlib,json
from pathlib import Path
from playwright.sync_api import sync_playwright
home='https://projects.wuduoyi.cn/saig33/'
live='--live' in sys.argv
results=[]
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
 b=p.chromium.launch()
 for w in (390,1366):
  m=w==390
  t=b.new_page(viewport=dict(width=w,height=844),is_mobile=m,has_touch=m,color_scheme='dark' if m else 'light')
  t.set_default_timeout(9000)
  errors=[];calls=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  t.route('**/api/*',lambda r:(calls.append(r.request.url),r.abort()))
  if not live:t.route(home,lambda r:r.fulfill(path=Path('index.html')))
  assert t.goto(home,timeout=90000).body()==Path('index.html').read_bytes()
  click=t.click
  def check(label,ok):
   assert ok,(label,errors)
   results.append(f'{w} {label}')
  def shot(name):
   if m:t.screenshot(path=name+'.png',full_page=True)
  ideas=[]
  for i in range(6):
   click('#inspire')
   ideas.append(t.inner_text('#spark'))
   assert t.is_visible('#spark')
  check('提示连续六次不重复、不自动输入',len(set(ideas))==6 and not t.input_value('#answer'))
  shot('点击提示')
  click('#spark')
  check('点提示填入并聚焦',t.input_value('#answer')==ideas[-1] and t.evaluate("document.activeElement.id==='answer'"))
  click('#answer')
  for _ in range(3):
   old=t.input_value('#answer')
   click('#inspire')
   check('直接切换整句',old!=t.input_value('#answer')==t.inner_text('#spark') and not calls)
  t.fill('#answer','今天，明天。')
  t.evaluate("$('answer').setSelectionRange(3,3)")
  click('#inspire')
  check('换提示预览保留手写稿',t.input_value('#answer')=='今天，明天。')
  click('#spark')
  check('点击替换全文',t.input_value('#answer')==t.inner_text('#spark'))
  t.fill('#answer','茶'*219);click('#spark')
  check('长草稿也仅保留一条',t.input_value('#answer')==t.inner_text('#spark'))
  click('#help');click('#cloudAccess')
  t.fill('#answer','钓鱼');click('#continue');click('#inspire')
  check('后续提示接住爱好','钓鱼' in t.inner_text('#spark'))
  click('#spark');click('#arrange')
  check('校对不展示插图',not t.is_visible('#print') and not t.is_visible('#cardPreview'))
  t.fill('#letter','十年后我想去海边摄影。')
  check('改稿后匹配内容',t.evaluate("selectedArt(activeArt()).plan.kind==='camera'"))
  t.select_option('#version','1')
  check('版本各有对应配图',t.evaluate("selectedArt(activeArt()).plan.kind==='fishing'"))
  t.select_option('#version','0')
  click('#finish')
  check('封存沿用当前卡片',t.is_visible('#confirmArt') and t.evaluate("selectedArt(activeArt()).plan.kind==='camera'"))
  shot('随文卡片')
  check('初始留空',not t.input_value('#pass') and not t.input_value('#again'))
  check('正式页无测试填充',not t.locator('#fillSeal,#fillVerify').count())
  t.fill('#pass','Mark2036Test');t.fill('#again','Mark2036Test');t.check('#consent');click('#seal')
  check('禁止手动使用公开口令','公开测试口令' in t.inner_text('#error'))
  t.uncheck('#consent')
  t.fill('#pass','example-fill-only');t.fill('#again','example-fill-only')
  shot('私人口令')
  click('#seal')
  check('未确认不能封存','勾选' in t.inner_text('#error'))
  t.check('#consent')
  with t.expect_download() as dl:click('#seal')
  f=Path(tmp)/f'test{w}.html'
  dl.value.save_as(f)
  click('#makeCard');click('#testCard')
  for kind in ['试读','下载文件']:
   if kind=='下载文件':t.goto(f.as_uri())
   check(kind+'初始留空',not t.input_value('#pwd'))
   check(kind+'无公开口令快捷键',not t.locator('#fillRead').count())
   t.fill('#pwd','example-fill-only')
   click('#read');click('.flipCard')
   check(kind+'确认后正确解锁',t.inner_text('#story')=='十年后我想去海边摄影。')
  check('无联网及报错',not errors and not calls)
  t.close()
 b.close()
print(len(results),'passed')
if live:Path('提示与卡片复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(Path('index.html').read_bytes()).hexdigest(),通过=results),ensure_ascii=False,indent=2),encoding='utf8')
