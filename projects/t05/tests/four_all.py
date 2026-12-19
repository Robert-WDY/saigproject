"""Regression runner for the studio on disk, against release package, or over HTTPS. No customer uploads."""
from pathlib import Path
import sys,zipfile,subprocess,time,json,csv,os,hashlib,io,shutil
import pymupdf as pdf
from playwright.sync_api import sync_playwright
import four_field,four_plan,four_quote
ROOT=Path(__file__).resolve().parents[1]
mode=next((q for q in ['cloud','offline','stage'] if q in sys.argv),'stage')
root=ROOT/'tmp/ab'/('four-'+mode)
root.mkdir(exist_ok=True,parents=True)
if mode=='cloud':
 base="https://projects.wuduoyi.cn/t05/review/studio.html"
elif mode=='offline':
 base=(ROOT/'T05-联验增强交付/双场地离线工作台.html').as_uri()
else:
 # Same routes and Content-Security-Policy as the cloud site.
 check=ROOT.parent/'deploy/public-projects/t05/verify.py'
 env={'__file__':str(check)}
 saved=sys.argv[:];sys.argv+=[ '--next','--local' ]
 exec(compile(check.read_text('utf8').split('checks=[]')[0],str(check),'exec'),env)
 sys.argv=saved
 base=env['base']+'review/studio.html'
def download(p,key,dest):
 with p.expect_download(timeout=19500) as ev:p.locator('[data-do="'+key+'"]').first.click()
 ev.value.save_as(dest)
 if dest.suffix=='.zip':
  with zipfile.ZipFile(dest) as z:z.extractall(dest.parent/dest.stem)
def snap(p,file,y=0,h=1100,w=1530):
 p.set_viewport_size({'width':w,'height':h});p.evaluate('v=>scrollTo(0,v)',y);p.wait_for_timeout(290)
 p.screenshot(path=file)
def first(b,k):
 p=b.new_page(viewport={'width':1520,'height':1110})
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:print('console',m.text[:120],flush=True) if m.type=='error' else None)
 p.on('dialog',lambda dialog:dialog.accept())
 p.set_default_timeout(8500)
 p.goto(base+'#A/'+str(k),timeout=85000)
 p.wait_for_selector('nav [data-step="'+str(k)+'"]')
 requests=[]
 p.on('request',lambda r:requests.append(r.url[:120]) if r.url.startswith("http") else None)
 return p,requests
def check_quote(b):
 d=root/'27';d.mkdir(exist_ok=True)
 p,net=first(b,27);js=p.evaluate
 download(p,'trapsZip',d/'三表验收.zip')
 download(p,'newBook',d/'三表模板.xlsx')
 download(p,'baseCsv',d/'基准单.csv')
 assert js('issues().length')==0
 snap(p,d/'1-报价与项目单价.png',270,1340)
 prices={}
 for rate,k in zip([0,3,13,6],[469400,483482,530422,497564]):
  p.locator('select[name=tax]').select_option(str(rate));p.locator('#rates button').click()
  prices[rate]=js('calc()')
  assert prices[rate]['gross']==k
 p.fill('[name=p0]','80')
 assert '5,414.48' in p.locator('#previewBill').inner_text()
 snap(p,d/'2-即时改价和税额.png',206,1010)
 p.fill('[name=p0]','65')
 p.click('#rates button')
 counts=[]
 for l in ['Excel','CSV']:
  cur=[]
  for i in range(10):
   folder=d/'三表验收'
   if l=='Excel':files=[next((folder/'Excel').glob(str(i)+'-*.xlsx'))]
   else:files=[folder/('追加点位.csv' if i in (6,8) else '原点位.csv'),next(folder.glob(str(i)+'-*.csv')),folder/'价格表.csv']
   p.locator('#allBooks').set_input_files(files)
   p.wait_for_function("n=>books.quote?.source.startsWith(n+'-')",arg=i)
   cur.append(js('issues().length'))
   if i==8 and l=='Excel':
    assert js('!books.quote.legacyExtra&&draft.lines.length===7&&books.point.items.length===8')
    p.click('[data-do=runCheck]');snap(p,d/'3-六处定位.png',760,1440)
    p.click('[data-do=fixAll]');assert js("issues().map(x=>x.id)")==['P04','P07']
    snap(p,d/'4-保留两处人工判断.png',670,1310)
    p.locator('[data-do=fix]').first.click();p.locator('[data-do=fix]').first.click()
    assert not js('issues()') and 'P07' in p.locator('#pending').inner_text()
    download(p,'traceCsv',d/'六处修复记录.csv')
    download(p,'revisedBook',d/'内部待询价.xlsx')
  assert cur==[0,1,1,1,1,1,1,5,6,1],cur
  counts.append(cur)
 p.locator('[data-do=clearBooks][data-kind=all]').click()
 p.locator('[data-do=moneyTest][data-n="10050.80"]').click()
 assert '壹万零伍拾元捌角整' in p.locator('#sumOut').inner_text()
 snap(p,d/'5-大写边界.png',910,1090)
 four_quote.samples()
 trace=four_quote.run(p,d)
 assert not net,net
 p.close()
 return {'excel':counts[0],'csv':counts[1],'tax':prices,'crosscheck':trace,'requests':net}
def check_art(b):
 d=root/'29';d.mkdir(exist_ok=True)
 p,net=first(b,29);js=p.evaluate
 snap(p,d/'1-十款工艺.png',240,1190,1580)
 start=time.monotonic()
 download(p,'artZip',d/'印刷.zip')
 sec=round(time.monotonic()-start,3)
 press=d/'印刷/本机Python'
 def select(i):p.locator('[data-do=chooseArt][data-i="'+str(i)+'"]').click()
 select(4);snap(p,d/'2-安全区域.png',370,1080,1580)
 select(9)
 download(p,'downloadTrap',d/'M10_lowres_trap.png')
 for i,valid in [('lowres_trap',False),('highres',True)]:
  f=d/'印刷/低清与高清'/('M10_'+i+'.png')
  p.locator('#artPick').set_input_files(f)
  p.wait_for_function('v=>artFiles.M10?.width===v',arg=2400 if valid else 400)
  assert js('checkArt(catalog()[9]).ok')==valid
  assert ('152.4' if valid else '25.4') in p.locator('#artVerdict').inner_text()
  if not valid:
   assert p.locator('#artVerdict').evaluate("e=>getComputedStyle(e).color")=='rgb(160, 28, 20)'
   p.click('[data-do=artZip]')
   assert '停止整批导出' in p.locator('#msg').inner_text()
   snap(p,d/'3-低清红字拦截.png',480,1170,1550)
  else:
   download(p,'artOne',d/'M10-高清换稿.pdf')
   snap(p,d/'4-高清复检.png',460,1130,1550)
 select(6)
 p.locator('#artPick').set_input_files(d/'印刷/低清与高清/M10_highres.png')
 p.wait_for_function('()=>!!artFiles.M07')
 assert '比例不符' in js('checkArt(catalog()[6]).status')
 p.click('[data-do=clearArt]')
 assert not net,net
 p.close()
 cli=sys.executable
 def command(*args,status=0):
  res=subprocess.run([cli,'print_local.py',*args],cwd=press,capture_output=True,encoding='utf8',env={**os.environ,'PYTHONIOENCODING':'utf-8'})
  assert res.returncode==status,(args,res.stdout[:400],res.stderr[:400])
  return res.stdout+res.stderr
 cp=root/'desktop-pdf';blocked=root/'blocked'
 output=command('--out',str(cp))
 low=command('--out',str(blocked),'--only','M10','--replace','M10','../低清与高清/M10_lowres_trap.png',status=2)
 assert '25.40 DPI' in low and not blocked.exists()
 high=command('--out',str(root/'desktop-high'),'--only','M10','--replace','M10','../低清与高清/M10_highres.png')
 assert '152.4 DPI' in high
 (d/'Python验证日志.txt').write_text(output+low+high,'utf-8-sig')
 for path in [[],[str(cp)]]:
  subprocess.run([cli,str(ROOT/'tests/four_boxes.py'),str(root),*path],check=True)
 ras=[]
 for f in sorted((d/'印刷/成品PDF').glob('*.pdf')):
  with pdf.open(f) as doc,pdf.open(cp/f.name) as other:
   assert doc.metadata['producer']=='T05 Python Press'
   for page,page2 in zip(doc,other):
    m=pdf.Matrix(450/page.rect.width,450/page.rect.width)
    a=page.get_pixmap(matrix=m);v=page2.get_pixmap(matrix=m)
    assert a.width==v.width and a.height==v.height
    err=sum(abs(i-j) for i,j in zip(a.samples,v.samples))/len(a.samples)
    assert err<.4,(f,err)
    ras.append(round(err,4))
 for f in [d/'M10-高清换稿.pdf',*list((root/'desktop-high').glob('*.pdf'))]:
  with pdf.open(f) as doc:
   im=doc[0].get_image_info()[0];dpi=im['width']*72/(im['bbox'][2]-im['bbox'][0])
   assert dpi>=150,dpi
 return {'seconds':sec,'pages':len(ras),'max_render_error_255':max(ras),'dpi':[25.4,152.4],'requests':net}
def appcheck(b):
 if mode=='offline':return
 p=b.new_page();p.goto(base.split('review/')[0]+'#forum/home',timeout=85000)
 p.wait_for_selector('a[href*="studio.html#A/27"]',timeout=20000)
 assert p.locator('a[href*="studio.html"]').count()>=5
 p.locator('a[href*="studio.html#A/27"]').first.click(timeout=35000)
 p.wait_for_selector('label:has(#allBooks)',timeout=15000)
 p.close()
if __name__=='__main__':
 if not any(n in sys.argv for n in ['26','27','28','29']):order=['27','29','28','26']
 else:order=[n for n in sys.argv if n in ('26','27','28','29')]
 errors=[]
 report={'mode':mode,'base':base if mode=='cloud' else mode}
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  if mode=='offline':
   spawn=b.new_page
   def offline_page(*args,**kw):
    p=spawn(*args,**kw);p.context.set_offline(True);return p
   b.new_page=offline_page
  appcheck(b)
  for n in order:
   print('TEST',mode,n,flush=True)
   report[n]={'27':lambda:check_quote(b),'29':lambda:check_art(b),'26':lambda:four_plan.run(b,base,root/'26'),'28':lambda:four_field.run(b,base,root/'28')}[n]()
   assert not errors,errors
   (root/'result.json').write_text(json.dumps(report,indent=1,ensure_ascii=False),'utf8')
   print('OK',n,flush=True)
  b.close()
