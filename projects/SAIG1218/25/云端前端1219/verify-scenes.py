from pathlib import Path
from playwright.sync_api import sync_playwright
import time,hashlib,json,zipfile,csv,io
out=Path('样图库验收')
out.mkdir(exist_ok=True)
def wait(expr,t=240):
 start=time.time()
 while not p.evaluate(expr):
  if time.time()-start>t:raise ValueError(expr,p.inner_text('body')[:350])
  p.wait_for_timeout(150)
url='https://projects.wuduoyi.cn/saig25/'
posts=[]
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1366,'height':860})
 p.on('pageerror',lambda e:print('error',str(e),flush=True))
 p.on('request',lambda r:posts.append(r.url) if r.method=='POST' else None)
 p.goto(url,wait_until='domcontentloaded')
 wait('restored')
 p.click('#pickGroup');assert not posts
 p.click('#startCheck')
 wait('busy && items[0].done && items[1].active')
 p.reload(wait_until='domcontentloaded')
 wait('restored')
 n=len(posts)
 p.wait_for_timeout(800)
 assert n==len(posts) and p.is_visible('#continueCheck')
 assert p.evaluate('items.length===20 && items[0].done && !busy')
 print('paused and restored',n,flush=True)
 p.screenshot(path=out/'中断恢复.png')
 p.click('#continueCheck')
 wait('items.length===20 && items.every(r=>r.done) && !busy')
 print(p.inner_text('#tour'),flush=True)
 report=p.evaluate("items.map(r=>({name:r.name,error:r.err,ms:r.elapsed_ms,visible:r.visible?.found,implicit:r.implicit?.found,expect_visible:r.demoMeta.expect_visible,expect_implicit:r.demoMeta.expect_implicit,source:r.demoMeta.source}))")
 (out/'复杂场景实测.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
 p.screenshot(path=out/'复杂场景.png')
 assert all(not r['error'] for r in report)
 p.click('#home')
 with p.expect_download(timeout=90000) as dl:
  p.click('a[href="scenes.zip"]')
 path=dl.value.path()
 assert path.read_bytes()==Path('web/scenes.zip').read_bytes()
 with zipfile.ZipFile(path) as z:
  assert z.testzip() is None
  rows=list(csv.DictReader(io.StringIO(z.read('来源与预期结果.csv').decode('utf-8-sig'))))
  assert len(rows)==32
  for row in rows:
   assert hashlib.sha256(z.read(row['分组']+'/'+row['文件名'])).hexdigest()==row['SHA-256']
 print('zip verified',flush=True)
 p.click('[data-group=C]')
 with p.expect_download() as dl:p.locator('#cards a').nth(1).click()
 assert dl.value.suggested_filename.startswith('C02-AI生成') and dl.value.path().read_bytes()==Path('web/sceneC02.jpg').read_bytes()
 print('C02 named download verified',flush=True)
 b.close()
