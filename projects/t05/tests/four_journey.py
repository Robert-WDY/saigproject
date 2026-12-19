"""Follow one non-default quote through all four screens, changing one physical dimension at the end."""
from pathlib import Path
import sys,zipfile,io,json,time
import pymupdf as pdf
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def run(b,base,out):
 out.mkdir(parents=True,exist_ok=True)
 p=b.new_page(viewport={'width':1440,'height':1024})
 if base.startswith('file:'):p.context.set_offline(True)
 p.set_default_timeout(9000)
 errors=[];net=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('dialog',lambda dialog:dialog.accept())
 p.goto(base+'#A/26',timeout=65000)
 p.on('request',lambda req:net.append(req.url[:80]) if req.url.startswith('http') else None)
 js=p.evaluate
 def go(n):p.locator('nav [data-step="'+str(n)+'"]').click()
 def dl(key,file):
  with p.expect_download(timeout=18000) as ev:p.locator('[data-do="'+key+'"]').first.click()
  ev.value.save_as(out/file)
 p.fill('[name=wall]','5');p.fill('[name=ceiling]','3.0');p.fill('[name=requested]','4.0')
 p.click('[data-view=plan]');assert p.input_value('[name=wall]')=='5'
 p.click('#conditions button');assert js('dims()')==[5,2.6]
 p.locator('#rates input[name=p0]').fill('80');p.select_option('select[name=tax]','3')
 assert '4,793.62' in p.locator('#previewBill').inner_text()
 p.click('#rates button')
 assert js('calc().gross')==479362
 dl('bundle','changed.zip')
 with zipfile.ZipFile(out/'changed.zip') as z:(out/'三表核查.xlsx').write_bytes(z.read('三表核查.xlsx'))
 go(27)
 p.locator('#allBooks').set_input_files(out/'三表核查.xlsx')
 p.wait_for_function('()=>Object.keys(books).length===3')
 assert js('issues()')==[],js('issues()')
 # A genuine external price list change. Old subtotals must now be warned about.
 wb=load_workbook(out/'三表核查.xlsx');ws=wb['价格表'];ws['D2']=75;wb.save(out/'调整价.xlsx')
 p.locator('#importPrice').set_input_files(out/'调整价.xlsx')
 p.wait_for_function("()=>books.price.source.includes('调整价')")
 print(js("issues().map(i=>i.label)"),flush=True)
 assert js('reconcile().t.gross')==472667
 p.locator('[data-do=toProject]').click()
 assert js('calc().gross')==472667
 p.click('[data-do=clearBooks][data-kind=all]')
 go(29)
 assert js('catalog()[0].w===5000 && catalog()[0].h===2600')
 dl('artOne','新版主背景.pdf')
 with pdf.open(out/'新版主背景.pdf') as doc:
  unit=float(doc.xref_get_key(doc[0].xref,'UserUnit')[1])
  assert abs(doc[0].trimbox.width*unit*25.4/72-5000)<.001 and abs(doc[0].trimbox.height*unit*25.4/72-2600)<.001
 go(28);p.click('[data-do=simAB]')
 p.wait_for_function('()=>progressAB().counts[0]===2')
 assert '5 × 2.6 m' in p.locator('#checkP01').inner_text()
 go(26);p.fill('[name=wall]','4.5');p.click('#conditions button')
 go(28)
 assert js("progressAB().list[0].stale") and js("progressAB().counts")==[1,3,2]
 assert not net and not errors,(net,errors)
 go(26);p.click('[data-site=B]');go(29);dl('artZip','B-三款样稿.zip')
 with zipfile.ZipFile(out/'B-三款样稿.zip') as z:assert len([f for f in z.namelist() if f.endswith('.pdf')])==3
 p.close()
 result={'adjusted_main_mm':[5000,2600],'before_yuan':'4793.62','new_unit':'75.00','after_yuan':'4726.67','stale_after_second_resize':True,'B_pdf_count':3,'requests':net}
 (out/'同一项目联动.json').write_text(json.dumps(result,ensure_ascii=False,indent=1),'utf8')
 return result
if __name__=='__main__':
 mode=sys.argv[1]
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  base='https://projects.wuduoyi.cn/t05/review/studio.html' if mode=='cloud' else (ROOT/'T05-联验增强交付/双场地离线工作台.html').as_uri()
  print(run(b,base,ROOT/'tmp/ab'/('four-'+mode)/'journey'));b.close()
