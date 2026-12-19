"""Decode a rendered QR, submit images and import through the UI. No QR, secret or photo payload is logged."""
import sys,json,io,base64
from pathlib import Path
from PIL import Image
import zxingcpp
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def run(b,base,d):
 desk=b.new_page(viewport={'width':1450,'height':1020})
 phone=b.new_page(viewport={'width':390,'height':860},is_mobile=True,has_touch=True)
 errors=[];traffic=[]
 for p in [phone,desk]:
  p.set_default_timeout(8000)
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('dialog',lambda dialog:dialog.accept())
  if base.startswith('file:'):p.context.set_offline(True)
 desk.goto(base+'#A/26',timeout=90000)
 desk.fill('[name=wall]','5');desk.fill('[name=ceiling]','3');desk.click('#conditions button')
 desk.click('[data-step="28"]');desk.click('[data-do=createTask]')
 desk.wait_for_selector('#assignmentQR')
 def decode(data):
  decoded=zxingcpp.read_barcode(Image.open(io.BytesIO(data)))
  assert decoded
  return decoded.text
 url=decode(desk.locator('#assignmentQR').screenshot())
 assert url==desk.locator('#openCrewTask').get_attribute('href')
 assert url.startswith('https://projects.wuduoyi.cn/t05/review/studio.html#A/28/phone~')
 raw=url.split('~')[1];payload=json.loads(base64.urlsafe_b64decode(raw+'='*(-len(raw)%4)))
 assert len(payload)==7 and all(type(i) is int for row in payload[1:] for i in row)
 assert payload[1][:3]==[5000,2600,1] and all(len(s)==9 for s in payload[1:])
 desk.click('[data-do=close]')
 phone.goto(base+'#'+url.split('#')[1],timeout=90000)
 for p in [phone,desk]:p.on('request',lambda r:traffic.append(r.url[:65]) if r.url.startswith("http") else None)
 page=phone.locator('body').inner_text()
 assert '5 × 2.6 m' in page and '报价' not in page and '江岸科技沙龙' not in page
 assert phone.locator('input[capture=environment]').count()==6
 for k in ['P02','P03']:
  with phone.expect_file_chooser() as ev:phone.locator('label:has([data-pid='+k+'])').tap()
  ev.value.set_files({'name':'untitled.jpg','mimeType':'image/jpeg','buffer':(d/'28/现场/模拟'/(k+'.jpg')).read_bytes()})
  phone.locator('[data-do=qrSubmit]').tap()
  phone.wait_for_selector('dialog[open]',state='hidden')
 page=phone.locator('body').inner_text()
 assert '红金' in page and '2/4' in page,page
 with phone.expect_download() as ev:phone.locator('[data-do=qrDeliver]').tap()
 path=ev.value.path()
 desk.locator('#mergeField').set_input_files(path)
 desk.wait_for_function('()=>progressAB().counts[1]===2')
 assert '2/4' in desk.locator('#checkP03').inner_text() and '红金' in desk.locator('#checkP02').inner_text()
 desk.click('[data-step="26"]');desk.fill('[name=wall]','4.8');desk.click('#conditions button')
 desk.click('[data-step="28"]');desk.locator('#mergeField').set_input_files(path)
 desk.wait_for_function("()=>document.querySelector('#msg').textContent.includes('任务码不匹配')")
 desk.click('[data-do=createTask]');desk.click('[data-do=qrStop]')
 assert desk.evaluate('activeTask()') is None
 phone.locator('[data-do=qrClear]').tap()
 assert not phone.evaluate('Object.keys(crewData())')
 assert not errors and not traffic,(errors,traffic)
 phone.close();desk.close()
 log={'scanned_pixels':True,'wall_mm':[5000,2600],'roles':2,'detections':['红金','2/4'],'old_code_rejected':True,'revoked_locally':True,'upload_requests':traffic}
 (d/'二维码隔离复测.json').write_text(json.dumps(log,ensure_ascii=False,indent=1),'utf8')
 return log
if __name__=='__main__':
 mode=sys.argv[1]
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  base='https://projects.wuduoyi.cn/t05/review/studio.html' if mode=='cloud' else (ROOT/'T05-联验增强交付/双场地离线工作台.html').as_uri()
  print(run(b,base,ROOT/'tmp/ab'/('four-'+mode)));b.close()
