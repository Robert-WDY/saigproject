from playwright.sync_api import sync_playwright
from pathlib import Path
import json,csv,time
folder=Path('墨检-场景手测')
out=folder/'参考记录'
out.mkdir(exist_ok=True)
data=json.loads((folder/'来源与答案.json').read_text('utf8'))
def wait(expr,t=250):
 start=time.monotonic()
 while not p.evaluate(expr):
  if time.monotonic()-start>t:raise TimeoutError(expr)
  p.wait_for_timeout(150)
def click(s):p.click('#'+s)
def save(name):
 click('exportOpen')
 with p.expect_download() as dl:click('btnExportCsv')
 dl.value.save_as(out/(name+'-网页导出.csv'))
 p.keyboard.press('Escape')
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1400,'height':940})
 p.on('dialog',lambda d:d.accept())
 p.goto('https://projects.wuduoyi.cn/saig25/')
 for key in 'ADCB':
  cases=[x for x in data if x['group'].startswith(key)]
  if key!='A':
   click('btnClear')
  with p.expect_file_chooser() as fc:click('btnUpload')
  start=time.monotonic()
  fc.value.set_files([folder/x['group']/x['name'] for x in cases])
  wait('items.length===%d&&!busy'%len(cases))
  rows=p.evaluate("items.map(x=>[x.name,x.hash,x.visible?.found,x.implicit?.found,x.err])")
  print(key,len(rows),round(time.monotonic()-start,1),flush=True)
  for row,x in zip(rows,cases):
   if x['vis']==None:assert row[4]
   else:assert row[:2]==[x['name'],x['sha']],row
   if row[2:4]!=[x['vis'],x['imp']]:print('DIFF',row,flush=True)
  save(key)
  if key=='A':
   p.locator('.q-item').nth(3).click()
   p.click('[data-tab="1"]')
   p.fill('#markActor','墨检演示工作室')
   p.check('#chkAddVisible')
   click('btnWriteCopy')
   p.wait_for_selector('#copyResult',timeout=45000)
   click('btnReimportCopy')
   wait('items.length===5&&!busy')
   assert p.evaluate("items[4].visible.found && items[4].implicit.aigc.ContentProducer==='墨检演示工作室'")
   p.click('[data-tab="2"]')
   p.fill('#regSource','Rapidata · Seedream 3.0 · 5517')
   p.fill('#regAuthor','Seedream 3.0')
   p.fill('#regProof',cases[3]['link'])
   save('A04补标后')
   print('recheck pass',flush=True)
 b.close()

