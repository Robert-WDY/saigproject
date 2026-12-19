import sys,time,io,csv,json,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
url='https://projects.wuduoyi.cn/saig25/'
live='live' in sys.argv
out=Path('验收' if live else '预览')
out.mkdir(exist_ok=True)
def stub(route):
 f=route.request.url[len(url):].split('?')[0] or 'index.html'
 if f in ['app.js','index.html','style.css','river.svg','mobile.png']:route.fulfill(path=Path('web')/f)
 else:route.continue_()
def shot(label):
 p.screenshot(path=out/(label+'.png'))
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('[innerWidth,document.documentElement.scrollWidth]')
def wait(expr,t=155):
 start=time.time()
 while not p.evaluate(expr):
  if time.time()-start>t:raise ValueError(expr,p.inner_text('body')[:350])
  p.wait_for_timeout(150)
def ready(n):wait('items.length==='+str(n)+' && !busy && !loading')
def click(s):p.click('#'+s)
def setup(mobile):
 global p
 p=b.new_page(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':940},is_mobile=mobile,has_touch=mobile)
 p.set_default_timeout(12000)
 p.on('dialog',lambda d:d.accept())
 p.on('pageerror',lambda e:print('ERROR',e,flush=True))
 p.on('response',lambda r:print('HTTP',r.status,r.url,flush=True) if r.status>=400 else None)
 if not live:p.route(url+'**',stub)
 p.goto(url)
 p.wait_for_timeout(400)
with sync_playwright() as pw:
 b=pw.chromium.launch()
 setup(False)
 shot('01-首页')
 p.set_viewport_size({'width':1280,'height':720})
 shot('笔记本')
 p.set_viewport_size({'width':1440,'height':940})
 click('share')
 shot('扫码')
 p.keyboard.press('Escape')
 if 'quick' not in sys.argv:
  click('guide')
  click('tryDemo')
  ready(20)
  print(p.inner_text('#tour'),flush=True)
  assert p.inner_text('#tour').count('20/20')==2
  shot('02-标识核验')
  p.click('[data-filter=no_vis]')
  assert p.locator('.q-item').count()==10
  click('tourNext')
  assert '17_' in p.inner_text('#recName')
  shot('03-补标')
  click('btnWriteCopy')
  p.wait_for_selector('#copyResult',timeout=45000)
  shot('回读')
  click('btnReimportCopy')
  ready(21)
  assert p.evaluate('items[20].visible.found && items[20].implicit.found')
  assert p.inner_text('#tour').count('20/20')==2
  shot('04-复验')
  click('viewOriginal')
  click('viewCopy')
  click('inspectNext')
  for k in ['ckFont','ckPortrait','ckOriginal','ckArchive']:p.check('#'+k)
  shot('05-登记')
  click('finish')
  with p.expect_download() as dl:click('btnExportCsv')
  dl.value.save_as(out/'演示登记.csv')
  with (out/'演示登记.csv').open(encoding='utf-8-sig') as f: assert len(list(csv.DictReader(f)))==21
  click('btnPrintReport')
  p.pdf(path=out/'演示自查单.pdf',print_background=True,prefer_css_page_size=True)
  p.reload()
  click('history')
  assert p.locator('#logs article').count()==21
  shot('历史')
 setup(True)
 shot('手机首页')
 p.click('[data-start="1"]')
 ready(1)
 shot('手机补标')
 click('btnWriteCopy')
 p.wait_for_selector('#copyResult',timeout=45000)
 click('btnReimportCopy')
 ready(2)
 shot('手机复验')
 click('btnClear')
 with p.expect_file_chooser() as fc:click('btnUpload')
 fc.value.set_files([Path('../作品/demo/01.jpg'),Path('../作品/demo/03.png')])
 ready(2)
 p.click('[data-tab="2"]')
 p.fill('#regSource','测试登记')
 p.click('#batchBox summary')
 p.fill('#batchSource','批量测试')
 click('btnBatchApply')
 assert p.evaluate("items[0].reg.source==='测试登记' && items[1].reg.source==='批量测试'")
 p.reload()
 click('history')
 p.fill('#query','测试登记')
 assert p.locator('#logs article').count()==1
 shot('手机历史')
 print('PASS',live)
 b.close()
