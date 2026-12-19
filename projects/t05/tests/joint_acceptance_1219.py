from pathlib import Path
import sys,zipfile,csv,io,re,json
source=Path('../deploy/public-projects/t05/verify.py').resolve()
exec(source.read_text('utf8').split('checks=[]')[0].replace('__file__','str(source)'))
out=Path('tmp/joint');out.mkdir(exist_ok=True)
pw=sync_playwright().start()
b=pw.chromium.launch()
p=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
p.on("pageerror",lambda e:print("PAGE_ERR",str(e)[:150],flush=True))
p.on('console',lambda msg: print('ERR',msg.text[:110],flush=True) if msg.type=='error' else None)
p.on('dialog',lambda d:d.accept())
p.set_default_timeout(7500 if local else 22000)
def click(k):p.locator('[data-action="'+k+'"]:visible').first.click()
def snap(k):p.screenshot(path=out/(k+'.png'),full_page=True)
def counts():return p.locator('.jSummary b').all_inner_texts()
try:
 p.goto(base,wait_until="domcontentloaded",timeout=50000);p.wait_for_selector('.jointSteps');snap('home')
 print('home',p.url,p.locator('.jointSteps').inner_text()[:100],flush=True)
 p.locator('.jointSteps [data-page=check]').click();p.wait_for_selector('#jCase');snap('check')
 print('correct',counts(),p.locator('#jResult').inner_text()[:100],flush=True)
 with p.expect_download() as pack:click('jPack')
 pack.value.save_as(out/'验收输入.zip')
 print('zip',len(zipfile.ZipFile(out/'验收输入.zip').namelist()),flush=True)
 assert counts()[-2:]==['0 处','0 处']
 opts=p.locator('#jCase option').all_inner_texts()
 for i,t in enumerate(opts):
  p.locator('#jCase').select_option(str(i))
  print(t,counts()[-2:],flush=True)
  if i:assert counts()[-2:]!=['0 处','0 处']
  if '混合 A' in t:
   snap('mixed')
   assert counts()[-2:]==['4 处','1 处']
   click('jRestore');click('jRecalc');assert counts()[-2:]==['0 处','0 处']
 click('jReset')
 p.locator('#joint_1_measure').fill('13.52')
 p.locator('#joint_0_vat').fill('20')
 p.locator('#joint_2_gross').fill('15')
 p.locator('#joint_-1_upper').fill('壹仟元整')
 p.locator('[data-action=jRemove][data-i="55"]').click()
 print("edited",counts(),flush=True)
 assert counts()[-2:]==['4 处','1 处']
 click('jRestore');click('jRecalc');assert counts()[-2:]==['0 处','0 处']
 p.locator('#joint_1_price').fill('70')
 click('jRecalc')
 assert counts()[-2:]==['0 处','1 处']
 click('jRestore');click('jRecalc')
 assert counts()[-2:]==['0 处','0 处']
 p.locator('.jMargin summary').click();p.locator('#jCost').fill('7000');p.locator('#jFloor').fill('20');assert '低于' in p.locator('#jMargin').inner_text()
 with zipfile.ZipFile(out/'验收输入.zip') as z:
  paths=sorted([n for n in z.namelist() if n.startswith('报价输入/')])
  for i,f in enumerate(paths):
   p.locator('#jImport').set_input_files({'name':f.split('/')[-1],'mimeType':'text/csv','buffer':z.read(f)})
   expect(p.locator('#jSource')).to_contain_text(f.split('/')[-1],timeout=4500)
   if '混合 A' in f:assert counts()[-2:]==['4 处','1 处']
   if not i:print('base read',counts(),p.locator('#jResult').inner_text()[:250],flush=True)
   if not i:assert counts()[-2:]==['0 处','0 处']
   elif i:assert counts()[-2:]!=['0 处','0 处']
 print("reimport all OK",flush=True)
 p.locator('.jModes [data-page=scan]').click()
 frame=p.frame_locator('.jointScan')
 frame.locator('#useProject').wait_for();frame.locator('#useProject').click()
 assert '主视觉画面' in frame.locator('#refs').input_value()
 snap('scan')
 for k in ['layout','print','field','check']:
  if k=='check':p.locator('nav [data-page=cost]').click();p.locator('.jModes [data-page=check]').click()
  else:p.locator('nav [data-page='+k+']').click()
  print(k,p.url,p.locator('h1').first.inner_text(),flush=True)
 assert counts()[-2:]!=['0 处','0 处']
 p.set_viewport_size({'width':390,'height':850})
 snap('mobile');print('width',p.evaluate('()=>[innerWidth,document.documentElement.scrollWidth]'))
 p.goto(base+'#forum/check/mix-a',wait_until='domcontentloaded')
 expect(p.locator('#jCase')).to_have_value('16')
 assert counts()[-2:]==['4 处','1 处']
 print('direct OK',flush=True)
 p.set_viewport_size({'width':1440,'height':960})
 p.locator('nav [data-page=layout]').click()
 expect(p.locator('#pointForm [name=w]')).to_have_value('4800')
 p.locator('#pointForm [name=w]').fill('4500');click('savePoint')
 p.wait_for_function('()=>S.job.points[0].w===4500 && S.rev>1')
 p.locator('nav [data-page=cost]').click()
 p.locator('.jModes [data-page=check]').click()
 print('layout edit',counts(),p.locator('#joint_1_measure').input_value(),flush=True)
 assert p.locator('#joint_1_measure').input_value()=='10.8' and counts()[-2:]==['0 处','0 处']
 p.locator('.jointSteps [data-page=print]').click()
 print(p.locator('[data-action=artEdit][data-code=A01]').first.inner_text()[:135],flush=True)
 assert p.evaluate("()=>S.job.points[0].art.w===4500")
 p.locator('nav [data-page=field]').click()
 print('field',p.url,p.evaluate("()=>[S.job.points[0].id,S.job.points[0].w,S.version]"),flush=True)
 assert p.evaluate('()=>S.job.points[0].w===4500')
 assert p.evaluate('()=>S.demo && S.id==="forum" && !S.warnings.length')
 p.locator('nav [data-page=home]').click()
 click('publish')
 p.locator('#releaseForm [name=who]').fill('整单联调')
 p.locator('#releaseForm [name=note]').fill('仅限示例项目回归检查，无客户或真实施工。')
 p.locator('#releaseForm [name=confirm]').check()
 click('publishNow')
 p.wait_for_function('()=>S.version===1 && !S.pending && page==="field"')
 print('V1',p.evaluate("()=>[S.execution.points[0].w,S.execution.points.length,Object.keys(S.tasks).length]"),flush=True)
 assert p.evaluate("()=>S.execution.points[0].w===4500 && S.execution.points.length===52")
 p.screenshot(path=out/'field.png')
 print("pass",flush=True)
finally:
 b.close();pw.stop()
