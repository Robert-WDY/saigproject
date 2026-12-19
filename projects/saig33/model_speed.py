from playwright.sync_api import sync_playwright
from pathlib import Path
import time,sys,json,hashlib
if '--live' not in sys.argv:sys.exit('仅用虚构问答。加 --live 才会调用线上模型，可能产生费用。')
home='https://projects.wuduoyi.cn/saig33/'
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 t.on('pageerror',lambda e:print('ERROR',e,flush=True))
 t.on('response',lambda r:print(r.status,flush=True) if r.url.endswith('api/letter') else None)
 times=[]
 t.on('requestfinished',lambda r:times.append(time.monotonic()) if r.url.endswith('api/letter') else None)
 t.set_default_navigation_timeout(120000)
 t.set_default_timeout(25000)
 assert t.goto(home).body()==Path('index.html').read_bytes()
 t.screenshot(path='直接对话首页.png')
 def prompt(value):
  t.fill('#answer',value)
  start=time.monotonic()
  with t.expect_response('**/api/letter') as data:
   t.click('#continue')
   t.wait_for_selector('#question:not(.pending)')
   delay=round(time.monotonic()-start,3)
   shown=t.inner_text('#question')
  res=data.value
  assert res.status==200,res.status
  model=res.json().get('replies',[])
  for _ in range(40):
   if times and times[-1]>=start:break
   t.wait_for_timeout(10)
  assert times and times[-1]>=start
  elapsed=round(times[-1]-start,3)
  assert res.status==200 and model and t.inner_text('#question')==shown
  print('prompt',delay,elapsed,shown,model,flush=True)
  return dict(追问可见秒=delay,收到模型秒=elapsed,显示问题=shown,显示来源='模型' if shown in model else '本机')
 hobby=prompt('钓鱼')
 assert hobby['显示问题']=='十年后，你还想常常钓鱼吗？'
 t.screenshot(path='简洁追问.png')
 t.evaluate('()=>{clearChat();chat()}')
 scene=prompt('我站在社区活动的舞台上')
 earn=prompt('赚钱')
 assert '十年后' in earn['显示问题'] and '舞台' not in earn['显示问题']
 t.screenshot(path='十年追问.png')
 t.evaluate('()=>{clearChat();chat()}')
 job=prompt('最近我在考虑换工作，又怕收入变少。')
 t.screenshot(path='直接对话追问.png')
 t.fill('#answer','我希望以后能多陪妈妈。这周六打算先改改简历，和妈妈聊聊这件事。')
 start=time.monotonic();t.click('#arrange')
 t.wait_for_selector('#letter')
 instant=round(time.monotonic()-start,2)
 t.wait_for_selector('#version option[value="4"],#retryLetter:not([hidden])',state='attached')
 measure=round(time.monotonic()-start,2)
 print('preview',instant,'final',measure,'selection',t.input_value('#version'),t.inner_text('#writerNote'),flush=True)
 print(t.evaluate("versions.filter(v=>v.generated).map(v=>v.value)"),flush=True)
 t.screenshot(path='直接对话成信.png')
 assert t.input_value('#version')=='2' and t.evaluate('versions.length')==5
 if '--live' in sys.argv:
  Path('真实模型测时.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(Path('index.html').read_bytes()).hexdigest(),钓鱼=hobby,舞台=scene,赚钱=earn,换工作=job,草稿秒=instant,三封成信秒=measure,范围='三组虚构对话，Chromium 模拟手机访问线上网页，真实模型四次追问和一次写信。耗时包含浏览器操作和网络，单次测量非速度保证。'),ensure_ascii=False,indent=2),encoding='utf8')
 b.close()
