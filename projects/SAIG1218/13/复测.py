"""Run test JS in an isolated, offline Chromium page. Requires Python playwright + Chromium."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,json,hashlib
wd=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
html=(wd/'index.html').read_bytes()
shots=wd/'截图';shots.mkdir(exist_ok=True)
results=[];issues=[]
def check(name,ok,detail=''):
 results.append(dict(项目=name,通过=bool(ok),实测=str(detail)[:450]))
with sync_playwright() as p:
 b=p.chromium.launch()
 for width in [1400,390]:
  c=b.new_context(viewport={'width':width,'height':930},service_workers='block')
  def intercept(route):
   if route.request.url=='http://localhost:7888/':route.fulfill(body=html,content_type='text/html;charset=utf-8')
   else:issues.append('非本地请求');route.abort()
  c.route('**/*',intercept)
  pg=c.new_page()
  pg.set_default_timeout(2800)
  pg.on('pageerror',lambda e:issues.append(str(e)[:250]))
  pg.on('dialog',lambda dialog:dialog.accept())
  pg.goto('http://localhost:7888/')
  seen=set()
  for i in range(1,6):
   try:
    pg.locator('[data-view="'+str(i)+'"]:visible').first.click()
    if i==1 and (wd/'演示.js').exists():pg.evaluate((wd/'演示.js').read_text('utf8'))
    pg.wait_for_timeout(300)
    s=pg.locator('body').inner_text()
    seen.add(s)
    if width==1400:
     pg.screenshot(path=str(shots/(str(i)+'.png')),animations='disabled')
    check(f'{width}px 视图{i}可用',len(s)>48 and pg.evaluate('document.documentElement.scrollWidth <= innerWidth+2'),len(s))
   except Exception as e:check(f'{width}px 视图{i}',False,str(e))
  check(f'{width}px 不同视图',len(seen)==5,len(seen))
  c.close()
 for js in sorted(wd.glob('评测*.js')):
  c=b.new_context(service_workers='block')
  c.route('**/*',intercept)
  pg=c.new_page();pg.on('pageerror',lambda e:issues.append(str(e)[:250]))
  pg.on('dialog',lambda d:d.accept())
  pg.goto('http://localhost:7888/')
  try:
   rows=pg.evaluate(js.read_text('utf8'))
   assert isinstance(rows,list) and len(rows)>=5
   for row in rows:check(row['name'],row['ok'] is True,row.get('actual'))
  except Exception as e: check(js.name,False,str(e))
  c.close()
 b.close()
check('无页面异常或未授权网络请求',not issues,issues)
r=dict(文件哈希=hashlib.sha256(html).hexdigest(),通过=sum(x['通过'] for x in results),总数=len(results),明细=results)
(wd/'实测.json').write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf8')
print(wd.name,r['通过'],r['总数'],str([x for x in results if not x['通过']])[:520])

