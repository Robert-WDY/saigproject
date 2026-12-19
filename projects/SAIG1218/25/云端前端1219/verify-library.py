import sys,time,io,csv,json,hashlib,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url='https://projects.wuduoyi.cn/saig25/'
live='live' in sys.argv
out=Path('样图库验收' if live else '样图库预览')
out.mkdir(exist_ok=True)
def stub(route):
 f=route.request.url[len(url):].split('?')[0] or 'index.html'
 if (Path('web')/f).is_file():route.fulfill(path=Path('web')/f)
 else:route.continue_()
def shot(label):
 p.screenshot(path=out/(label+'.png'))
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('[innerWidth,document.documentElement.scrollWidth]')
def wait(expr,t=120):
 start=time.time()
 while not p.evaluate(expr):
  if time.time()-start>t:raise ValueError(expr,p.inner_text('body')[:350])
  p.wait_for_timeout(120)
def ready(n):wait('items.length==='+str(n)+' && !busy && !loading && items.every(r=>r.done&&!r.err)')
def click(s):p.click('#'+s)
def reload():
 p.reload(wait_until='domcontentloaded')
 wait('restored',10)
 assert p.is_hidden('#storageWarning')
def setup(mobile):
 global p,posts
 posts=[]
 p=b.new_page(viewport={'width':390,'height':844} if mobile else {'width':1366,'height':850},is_mobile=mobile,has_touch=mobile)
 p.set_default_timeout(18000)
 p.on('dialog',lambda d:d.accept())
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:posts.append(r.url) if r.method=='POST' else None)
 p.on('response',lambda r:print('HTTP',r.status,r.url,flush=True) if r.status>=400 else None)
 if not live:p.route(url+'**',stub)
 p.goto(url,wait_until='domcontentloaded')
 wait('restored',10)
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch()
 try:
  setup(False)
  wait('document.querySelector(".sample img").naturalWidth>0',15)
  p.wait_for_timeout(600)
  shot('01-首页')
  p.locator('.sample img').first.drag_to(p.locator('#dropzone'))
  wait('drafts.length===1',4)
  p.locator('.sample').nth(1).click()
  wait('drafts.length===2',4)
  reload()
  print(posts,p.evaluate('drafts.map(x=>x.meta.file)'));assert not posts and p.evaluate('drafts.length===2')
  shot('02-选图')
  click('resetDraft')
  p.click('[data-group=A]')
  click('pickGroup')
  assert not posts
  click('startCheck')
  ready(4)
  print('quick',p.inner_text('#tour'),flush=True)
  shot('03-工作台')
  assert len(posts)==4 and p.evaluate('items[0].implicit.found')
  click('tourNext')
  assert 'A04' in p.inner_text('#recName')
  click('btnWriteCopy')
  p.wait_for_selector('#copyResult',timeout=45000)
  reload()
  assert p.is_visible('#copyResult')
  click('btnReimportCopy')
  ready(5)
  assert p.evaluate('items[4].visible.found && items[4].implicit.found')
  click('inspectNext')
  p.fill('#regSource','本次演示登记')
  reload()
  assert p.input_value('#regSource')=='本次演示登记' and len(posts)==6
  click('history')
  assert p.locator('#logs article').count()==5
  shot('04-历史')
  click('historyBack')
  click('viewOriginal')
  click('viewCopy')
  click('addMore')
  p.evaluate("""async()=>{const d=new DataTransfer();const f=await (await fetch('sceneB03.jpg')).blob();d.items.add(new File([f],'测试外部拖放.jpg',{type:f.type}));document.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:d}))}""")
  reload()
  assert p.evaluate("drafts[0].file.name==='测试外部拖放.jpg' && items.length===5")
  click('resumeBtn')
  click('btnClear')
  reload()
  assert p.evaluate('!items.length && drafts.length===1 && readChecks().length===5')
  click('startCheck');ready(1)
  assert len(posts)==7
  print('desktop passed',flush=True)
  setup(True)
  p.wait_for_timeout(800);shot('05-手机')
  p.set_input_files('#fileInput',['web/sceneB05.jpg','web/sceneB06.jpg'])
  p.locator('.sample').first.tap()
  reload()
  assert not posts and p.evaluate('drafts.length===3')
  shot('06-手机待检')
  click('startCheck');ready(3)
  shot('07-手机结果')
  reload()
  assert len(posts)==3
  print('mobile passed',flush=True)
  if live:
   setup(False)
   click('guide');click('tryDemo')
   wait('standards.length===20',20)
   click('pickGroup')
   assert not posts
   click('startCheck');ready(20)
   print('standard',p.inner_text('#tour'),flush=True)
   shot('08-标准自测')
   click('tourNext')
   assert '17_' in p.inner_text('#recName')
   click('btnWriteCopy');p.wait_for_selector('#copyResult',timeout=45000)
   click('btnReimportCopy');ready(21)
   click('inspectNext')
   for k in ['ckFont','ckPortrait','ckOriginal','ckArchive']:p.check('#'+k)
   click('finish')
   with p.expect_download() as dl:click('btnExportCsv')
   dl.value.save_as(out/'演示登记.csv')
   with (out/'演示登记.csv').open(encoding='utf-8-sig') as f:assert len(list(csv.DictReader(f)))==21
   click('btnPrintReport')
   p.pdf(path=out/'演示自查单.pdf',print_background=True,prefer_css_page_size=True)
  assert not errors,errors
  print('passed',flush=True)
 finally:
  print('errors',errors,flush=True)
  p.screenshot(path=out/'last.png')
  b.close()

