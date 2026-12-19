"""Three-step camera chooser simulation and file-based handover between isolated devices."""
import time,zipfile,io
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,threading,http.server,sys
ROOT=Path(__file__).resolve().parents[1]
def run(browser,base,d):
 d.mkdir(exist_ok=True,parents=True)
 phone=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 manager=browser.new_page(viewport={'width':1550,'height':1120})
 failures=[];req=[]
 for p,suffix in [(phone,'/phone'),(manager,'')]:
  p.on("pageerror",lambda e:failures.append(str(e)))
  p.on('dialog',lambda dialog:dialog.accept())
  p.set_default_timeout(7500)
  p.goto(base+'#A/28'+suffix,timeout=90000)
  p.on('request',lambda r:req.append((r.method,r.url)) if r.url.startswith('http') else None)
  assert '仅限项目内部验收使用' in p.locator('body').inner_text()
 assert phone.locator('input[capture="environment"]').count()==6
 with manager.expect_download() as ev:manager.click('[data-do=fieldZip]')
 ev.value.save_as(d/'现场.zip')
 with zipfile.ZipFile(d/'现场.zip') as z:z.extractall(d/'现场')
 phone.screenshot(path=d/'1-点位直达.png')
 times={}
 def check(k,path):
  # Neutral name and camera-like blobs. Only the pixels should influence the four judgments.
  with phone.expect_file_chooser() as chooser:phone.locator('.shoot:has([data-pid="'+k+'"])').tap()
  chooser.value.set_files({'name':'IMG_9421.jpg','mimeType':'image/jpeg','buffer':path.read_bytes()})
  phone.wait_for_selector('dialog[open] [data-do=submitAB]')
  if k=='P01' and k not in times:phone.screenshot(path=d/'2-拍摄后提交.png')
  start=time.monotonic()
  phone.locator('[data-do=submitAB]').tap()
  phone.wait_for_selector('dialog[open]',state='hidden')
  times[k]=round(time.monotonic()-start,3)
  return phone.evaluate("id=>recordMap()[id]",k)
 results={}
 for k in ['P01','P02','P03','P04']:
  r=check(k,d/'现场/模拟'/(k+'.jpg'))
  assert len(r['parts'])==4
  results[k]={'reason':r['reason'],'parts':r['parts'],'ok':r['ok']}
  print(k,r['reason'],flush=True)
 assert '红金' in results['P02']['reason'] and '2/4' in results['P03']['reason']
 assert phone.evaluate('progressAB().counts')==[2,2,2]
 assert manager.evaluate('progressAB().counts')==[0,0,6]
 with phone.expect_download() as ev:phone.locator('[data-do=handOver]').tap()
 file=ev.value
 manager.locator('#mergeField').set_input_files(file.path())
 manager.wait_for_function('()=>progressAB().counts[0]===2')
 assert not req,req
 manager.reload(timeout=75000)
 assert all(method=='GET' and u.startswith(base.split('review/studio.html')[0]) and u.endswith(('.html','.js','.css')) and '?' not in u for method,u in req),req
 req.clear()
 assert manager.evaluate('progressAB().counts')==[2,2,2]
 manager.locator('#checkP01').scroll_into_view_if_needed()
 manager.evaluate("document.querySelector('#checkP01').scrollIntoView({block:'start'})")
 manager.wait_for_timeout(180)
 manager.screenshot(path=d/'3-四项结构化比对.png')
 miss=check('P04',d/'现场/补测/易拉宝少一个底托.jpg')
 assert not miss['ok'] and '3/4' in miss['parts'][3]['text'],miss['parts']
 blank=check('P01',d/'现场/补测/空墙.jpg')
 assert '未见预期主体' in blank['reason']
 swap=check('P03',d/'现场/参考/P03-主题展板.jpg')
 assert swap['ok']
 assert phone.evaluate('progressAB().counts')==[1,3,2]
 assert manager.evaluate('progressAB().counts')==[2,2,2]
 manager.locator('[data-do=clearField]').click()
 manager.locator('[data-do=simAB]').click()
 manager.wait_for_function('()=>progressAB().counts[0]===2')
 manager.evaluate('scrollTo(0,0)');manager.wait_for_timeout(260)
 manager.screenshot(path=d/'4-六点进度.png',full_page=True)
 with manager.expect_download() as ev:manager.click('[data-do=reportAB]')
 ev.value.save_as(d/'内部模拟进度.html')
 assert not req and not failures,(req,failures)
 manager.goto((d/'内部模拟进度.html').as_uri())
 assert manager.locator('.verdict>div').count()==16
 manager.screenshot(path=d/'5-内部验收页.png',full_page=True)
 manager.pdf(path=d/'内部模拟进度.pdf',prefer_css_page_size=True,print_background=True)
 phone.close();manager.close()
 return dict(devices=2,counts=[2,2,2],seconds=times,checks=results,missing_base=miss['parts'][3],blank=blank['reason'],requests=req)
if __name__=='__main__':
 class H(http.server.SimpleHTTPRequestHandler):
  def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT/'web'),**kw)
  def log_message(self,*a):pass
 s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H)
 threading.Thread(target=s.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  r=run(b,f'http://127.0.0.1:{s.server_port}/review/studio.html',ROOT/'tmp/ab/field-test');print(r['seconds']);b.close()
