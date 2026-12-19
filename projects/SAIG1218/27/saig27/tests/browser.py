from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
shots=root/'screens'
shots.mkdir(exist_ok=True)
with sync_playwright() as p,tempfile.TemporaryDirectory() as temp:
 b=p.chromium.launch()
 page=b.new_page(viewport={'width':1440,'height':1000},offline=True)
 page.set_default_timeout(3200)
 errors=[]; ext=[]
 page.on('request',lambda r: ext.append(r.url) if not r.url.startswith(('file:','blob:')) else None)
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('dialog',lambda d:d.accept())
 page.goto((root/'核价台.html').as_uri())
 def click(a):
  page.locator(f'[data-action="{a}"]').last.click()
 def switch(i):
  page.select_option('#examples',str(i))
 def fill(**fields):
  for f,v in fields.items():page.locator(f'#editor [name="{f}"]').fill(v)
 def save():
  page.locator('#editor button.primary').click()
  assert not page.locator('#modal').is_visible(),errors
 def shot(name):
  page.locator('#toast').wait_for(state='hidden',timeout=5000)
  page.mouse.move(0,0)
  page.evaluate("window.scrollTo(0,0)")
  page.screenshot(path=shots/(name+'.png'),full_page=not page.locator('dialog[open]').count())
 def codes():return page.locator('.issue').evaluate_all("els=>els.map(e=>e.dataset.code)")
 assert sorted(codes())==sorted(['price','qty','missing','words','rate','tax','total','amount','amount'])
 shot('01-五处错漏')
 click('tab-needs')
 assert '漏项' in page.locator('tbody').inner_text()
 shot('02-点位查漏')
 click('tab-prices')
 assert '广外' in page.locator('tbody').inner_text()
 click('tab-lines')
 for code in ('price','rate','missing','qty','words'):
  page.locator(f'[data-code="{code}"] [data-action^=fix]').click()
 assert codes()==[],codes()
 assert '1,803.85' in page.locator('.total').inner_text()
 shot('03-修正及大小写')
 click('undo')
 assert codes()==['words']
 print('PASS fixed five errors via UI, undo')
 switch(2)
 assert codes()==[]
 assert '18,341.60' in page.locator('.total').inner_text()
 click('detail')
 assert '3,840.00' in page.locator('#modal').inner_text() or '3840.00' in page.locator('#modal').inner_text()
 shot('04-两场公开复算')
 click('close')
 switch(3)
 assert '与核算金额一致' in page.locator('.summary').inner_text()
 assert sorted(codes())==sorted(['extra','unit','duplicate','missing','amount','amount'])
 shot('05-总价一致仍有错')
 print('PASS public amounts / offsetting errors')
 switch(1)
 assert codes()==[]
 for i,fields in [(1,{'h':'200'}),(2,{'times':'2'}),(3,{'price':'12.61'})]:
  click('edit-lines-'+str(i));fill(**fields);save()
 click('edit-lines-7');click('delete')
 click('edit-bill-0');fill(tax='112.50');save()
 for c,where in [('size','写真 KT 板'),('times','易拉宝'),('price','横幅'),('missing','PP 背胶'),('tax','112.50')]:
  assert where in page.locator(f'[data-code="{c}"]').inner_text(),(c,codes())
 print('PASS newly injected five edits, located 5/5',codes())
 before=codes()
 for extn in ['json','csv']:
  click('export')
  with page.expect_download() as ev:click(extn)
  path=Path(temp)/('out.'+extn)
  ev.value.save_as(path)
  switch(2);assert not codes()
  page.set_input_files('#file',path)
  page.wait_for_selector('.issue')
  assert codes()==before
  print('PASS download and import',extn)
 switch(4)
 click('tab-prices')
 click('new-prices');fill(item='新喷绘',unit='㎡',price='10');save()
 click('tab-needs')
 click('new-needs');fill(site='A区',item='新喷绘',w='2',h='1.25',qty='2');save()
 click('tab-lines');click('make')
 click('edit-bill-0');click('fill');save()
 assert codes()==[],codes()
 assert '53.00' in page.locator('.total').inner_text()
 print('PASS new project, 5 square metres, 6%')
 page.set_input_files('#file',{'name':'bad.csv','mimeType':'text/csv','buffer':b'bad'})
 page.wait_for_selector('dialog[open]')
 assert '导入失败' in page.locator('#modal').inner_text()
 click('close')
 assert not codes()
 switch(1)
 click('edit-lines-0');fill(price='');save()
 assert '—' in page.locator('.total .num').inner_text()
 click('undo')
 assert not codes()
 print('PASS invalid import retained project and empty price blocked sum')
 for n,expected in [('05',[]),('06',['missing','qty','size','price','words'])]:
  page.set_input_files('#file',next((root/'samples').glob(n+'-*.csv')))
  page.get_by_role('heading',name='市集 · 双入口',exact=False).wait_for()
  if expected:page.wait_for_selector('[data-code=missing]')
  assert sorted(codes())==sorted(expected),codes()
  assert '与核算金额一致' in page.locator('.summary').inner_text()
 print('PASS two entrances / 5 offsetting edits, located 5/5')
 switch(1)
 page.set_viewport_size({'width':390,'height':844})
 assert page.evaluate("document.documentElement.scrollWidth<=390")
 click('edit-lines-1');fill(qty='3');save()
 assert 'qty' in codes()
 click('undo')
 assert not codes()
 print('PASS mobile viewport edits and undo')
 assert not errors,errors
 assert not ext,ext
 print('PASS offline, no external requests, zero page errors')
 b.close()
