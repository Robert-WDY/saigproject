"""Room calibration, keepout checks, marked rendering and shared price recomputation."""
from pathlib import Path
import time,zipfile,json,threading,http.server,sys
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def raw_plan(context,path):
 p=context.new_page()
 p.set_viewport_size({'width':800,'height':1160})
 p.set_content("""<!doctype html><meta charset=utf-8><style>body{margin:0}svg{font-family:'Microsoft YaHei',sans-serif}</style>
 <svg width="800" height="1160" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fffdf9"/>
 <defs><pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse" x="100" y="100"><path d="M0 60V0H60" stroke="#a9c5ca" stroke-width="1" fill="none"/></pattern></defs>
 <text x="100" y="46" font-size="23" fill="#284c62">A 厅　原始测量底图　/　联验输入</text>
 <g fill="#375462" font-size="14"><text x="100" y="74">西北内角 (0, 0)</text><text x="343" y="74">北墙可用 8 m</text><text x="636" y="74">北 ↑</text></g>
 <rect x="100" y="100" width="600" height="840" fill="url(#grid)" stroke="#25323b" stroke-width="8"/>
 <path d="M220 940V1120H580V940" stroke="#6f787e" fill="none" stroke-width="5"/>
 <path d="M340 940H460" stroke="#fffdf9" stroke-width="10"/>
 <path d="M340 880V940A60 60 0 0 0 400 880M460 880V940A60 60 0 0 1 400 880" fill="none" stroke="#7993a4" stroke-width="2"/>
 <path d="M100 100 h60 M700 940 h-60" stroke="#028278" stroke-width="8"/>
 <g fill="#455560" font-size="17"><text x="25" y="514">14 m</text><text x="270" y="1147">外走廊 6 m × 3 m　　南门 2 m</text><text x="685" y="968">东南内角</text><text x="107" y="965">宽 10 m</text></g>
 <text x="727" y="180" transform="rotate(90 727 180)" fill="#337d76" font-size="16">原图编号 HB-A-001　　1 格为 1 米　　模拟场地，施工须复尺</text></svg>""")
 p.screenshot(path=path);p.close()
def run(b,base,d):
 d.mkdir(exist_ok=True,parents=True)
 p=b.new_page(viewport={'width':1510,'height':1120})
 raw_plan(b,d/'A-未标点原图.png')
 errs=[];net=[]
 p.on('dialog',lambda dialog:dialog.accept())
 p.on('pageerror',lambda e:errs.append(str(e)))
 p.set_default_timeout(7000)
 p.goto(base+'#A/26',timeout=80000)
 p.on('request',lambda r:net.append(r.url[:90]) if r.url.startswith('http') else None)
 js=p.evaluate
 def snap(name,y=0):
  p.evaluate("x=>scrollTo(0,x)",y);p.wait_for_timeout(250);p.screenshot(path=d/(name+'.png'))
 def download(name,btn='bundle'):
  with p.expect_download(timeout=15000) as ev:p.locator('[data-do="'+btn+'"]').first.click()
  ev.value.save_as(d/(name+'.zip'))
  with zipfile.ZipFile(d/(name+'.zip')) as z:
   z.extractall(d/name)
   data=z.read('AI效果示意.jpg')
   assert 'AI 生成效果示意 · 非实景照片'.encode() in data and '本图为 AI 生成效果示意，非实景照片'.encode() in data
   assert all(f in z.namelist() for f in ('点位平面图.svg','点位清单.csv','基准报价.csv','布置提案.html','三表核查.xlsx'))
   return z.read('点位平面图.svg').decode()
 def select(points):
  p.wait_for_selector('#pickCanvas svg')
  for x,y in points:
   client=p.locator('#pickCanvas svg').evaluate('(svg,v)=>{const p=new DOMPoint(...v).matrixTransform(svg.getScreenCTM());return [p.x,p.y]}',[x,y])
   p.mouse.click(*client)
  p.click('#applyPick')
  p.wait_for_selector('dialog[open]',state='hidden')
 start=time.monotonic()
 download('A')
 info=dict(A_seconds=round(time.monotonic()-start,2))
 snap('1-科技厅')
 start=time.monotonic()
 p.click('[data-site=B]');download('B')
 info.update(B_seconds=round(time.monotonic()-start,2))
 assert js('dims()')==[3.4,2.4]
 assert js('calc().gross')==178122
 p.locator('[data-view=plan]').click();snap('2-低层高与柱位',210)
 p.fill('[name=wall]','3');p.click('#conditions button')
 assert js('dims()')==[3,2.4] and js('catalog()[0].w')==3000
 p.fill('[name=col00]','2.5');p.click('#conditions button')
 assert js('layoutAB().blocked').__len__()>0
 p.click('[data-do=reset]')
 p.click('[data-site=A]')
 start=time.monotonic()
 p.locator('[data-file="base"]').first.set_input_files(d/'A-未标点原图.png')
 select([(100,100),(700,940)])
 assert js('files.cal.length')==4
 p.locator('[data-file=photo]').first.set_input_files(ROOT/'demo/seating.jpg')
 select([(345,188),(615,186),(615,341),(345,343)])
 assert js('!!sceneCurrent()')
 p.locator('textarea[name=theme]').fill('120 人科技沙龙，入口保留签到，屏幕展示蓝白主视觉。侧墙设备区留空。')
 p.click('#conditions button')
 p.click('[data-do=drawZone]')
 coords=js('(()=>{const f=mapFrame();return [[f.ox+.03*f.sx,f.oy+1*f.sy],[f.ox+1*f.sx,f.oy+2*f.sy]]})()')
 select(coords)
 moved=js('layoutAB().changes')
 assert moved and 'P04' in moved[0],moved
 assert js('layoutAB().slots.every(r=>layoutAB().free.every(z=>!overlapAB(z,r)))')
 p.locator('#rates input[name=p0]').fill('80')
 assert '5,414.48' in p.locator('#previewBill').inner_text()
 p.click('#rates button');assert js('calc().gross')==541448
 annotated=download('原图联动')
 info.update(input_seconds=round(time.monotonic()-start,2),changes=moved,price=js('calc()'))
 assert 'data:image/png;base64' in annotated and all(f'data-point="P0{i}"' in annotated for i in range(1,7))
 snap('3-原图标点与避让',260)
 p.click('[data-view=scene]');snap('4-现场透视合成',245)
 p.click('[data-view=plan]')
 for name,value in zip(['z0','z1','z2','z3'],['0','0','10','.3']):p.fill('[name='+name+']',value)
 p.click('#zoneForm button')
 assert js('layoutAB().blocked').__len__()>0
 p.click('[data-do=bundle]')
 assert '停止导出' in p.locator('#msg').inner_text()
 snap('5-禁放冲突',158)
 p.locator('[data-do=dropZone]').last.click()
 p.locator('nav [data-step="27"]').click()
 assert js('calc().gross')==541448 and js('issues().length')==0
 assert not errs and not net,(errs,net)
 info['requests']=net
 for name in ['A','B','原图联动']:
  p.goto((d/name/'布置提案.html').as_uri(),timeout=35000)
  p.pdf(path=d/(name+'-提案.pdf'),prefer_css_page_size=True,print_background=True)
 p.close()
 return info
if __name__=='__main__':
 class H(http.server.SimpleHTTPRequestHandler):
  def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT/'web'),**kw)
  def log_message(self,*a):pass
 s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H)
 threading.Thread(target=s.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  print(run(b,f'http://127.0.0.1:{s.server_port}/review/studio.html',ROOT/'tmp/ab/plan-test'));b.close()
