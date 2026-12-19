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
 p.click('[data-group=C]');p.click('#pickGroup')
 assert not posts and p.evaluate('drafts.length===8')
 p.click('#startCheck')
 wait('items.length===8 && items.every(r=>r.done) && !busy')
 print(p.inner_text('#tour'),flush=True)
 report=p.evaluate("items.map(r=>({name:r.name,error:r.err,ms:r.elapsed_ms,visible:r.visible?.found,implicit:r.implicit?.found,expect_visible:r.demoMeta.expect_visible,expect_implicit:r.demoMeta.expect_implicit,source:r.demoMeta.source}))")
 (out/'补标对照实测.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
 assert all(not r['error'] for r in report)
 p.locator('.q-item').nth(1).click()
 p.click('#metaFold summary')
 p.locator('#metaFold').scroll_into_view_if_needed()
 p.screenshot(path=out/'补标对照.png')
 b.close()
