from pathlib import Path
import zipfile,hashlib,json
from playwright.sync_api import sync_playwright
base=Path('墨检-手动测试')
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page()
 p.set_default_timeout(5000)
 p.on('pageerror',lambda e:print(e))
 p.goto((base/'00-从这里开始.html').resolve().as_uri())
 for i,key in enumerate('ABCD'):
  p.locator('nav button').nth(i).click()
  p.check('#show')
  p.set_input_files('#input',base/'参考记录'/(key+'-网页导出.csv'))
  p.wait_for_function("document.querySelector('#info').textContent.includes('原图匹配')")
  print(p.inner_text('#info'))
  assert p.locator('article.wrong').count()==0
  p.wait_for_function("Array.from(document.images).every(im=>im.naturalWidth>0)")
  for width in [390,1280]:
   p.set_viewport_size({'width':width,'height':844})
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.locator('nav button').first.click()
 p.set_input_files('#input',base/'参考记录/A04补标后-网页导出.csv')
 p.wait_for_function("document.querySelector('#info').textContent.includes('未计入 1 行')")
 p.set_input_files('#input',base/'参考记录/C-网页导出.csv')
 p.wait_for_function("document.querySelectorAll('article.wrong').length===4")
 b.close()
for x in json.loads((base/'来源与答案.json').read_text('utf8')):
 assert hashlib.sha256((base/x['group']/x['name']).read_bytes()).hexdigest()==x['sha']
for name,sub in [('墨检-手动测试.zip',base),('墨检-快速上手4张.zip',base/'A-快速上手4张')]:
 with zipfile.ZipFile(name,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(sub.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(sub))
 with zipfile.ZipFile(name) as z:assert not z.testzip();print(name,len(z.namelist()),Path(name).stat().st_size)

