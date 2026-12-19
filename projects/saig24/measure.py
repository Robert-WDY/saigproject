"""Create one private test session via the public API and measure actual generation."""
from pathlib import Path
import time,os,secrets,json,sys,datetime
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
base='https://projects.wuduoyi.cn/saig24/'
tmp=Path(os.environ["TEMP"])/'saig24-749653-trace.json'
stats=root/'生成测速.json'
action=sys.argv[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
 p=b.new_page()
 p.goto(base,timeout=45000)
 def api(op,d):
    r=p.evaluate("""async ([op,d])=>{const res=await fetch('api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});return res.json()}""",[op,d])
    if r.get('error'):raise ValueError(r['error'])
    return r
 if action=='new':
    assert not tmp.exists()
    info=dict(name="江岸窗花剪纸课（演示）",place="江岸街区活动室（示例）",limit=12,
     time=int((datetime.datetime.now()+datetime.timedelta(days=1)).replace(hour=15,minute=0,second=0,microsecond=0).timestamp())*1000,
     duration=60,budget=180,resources="有 12 把圆头剪刀和 3 张大桌，另有 2 名志愿者。",requirements="每桌 4 人，不使用扩音器，最后展示每组的作品。",
     audience="亲子家庭",organizer="街角手作社（演示）",bring="请自带一个装作品的文件夹。",reference="演示用场地确认单第 2 条，非真实场地授权。",secret=secrets.token_hex(32))
    start=time.monotonic()
    key=api("create",info)
    key['secret']=info.pop('secret')
    tmp.write_text(json.dumps(key))
    data=api('read',key)
    print(data['plan'])
    report={'sample':info['name'],'createAndReadSeconds':round(time.monotonic()-start,2),'planSeconds':round((data['plan']['trace']['generated']-data['plan']['trace']['requested'])/1000,2)}
    stats.write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
 else:
    key=json.loads(tmp.read_text())
    report=json.loads(stats.read_text('utf8'))
    if action=='redraw':api('redraw',key)
    elif action!='poll':raise ValueError(action)
 for i in range(115):
    data=api('read',key)
    if data['art'] not in ['pending','refreshing']:break
    time.sleep(2)
 assert data['art']=='ready',data['art']
 tag='redraw' if action=='redraw' else 'illustration'
 report[tag+'Seconds']=round((data['artEnded']-data['artStarted'])/1000,2)
 report[tag+'Version']=data['artVersion']
 if action=='new':report['totalUntilReadySeconds']=round(time.monotonic()-start,2)
 stats.write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
 print(report)
 b.close()
