from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,subprocess,os,sys
os.chdir(Path(__file__).parent)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'voice.wav'
 subprocess.run(['ffmpeg','-loglevel','error','-i','../audio/42-zh.mp3','-t','8','-ar','48000','-ac','1',str(f)],check=True)
 b=pw.chromium.launch(channel='chromium',args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+str(f)])
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,permissions=['microphone'])
 if 'local' in sys.argv:
  for name in ['chat.js','chat.css','index.html']:
   p.route('**/'+(name+'*' if name!='index.html' else 'jiang-an/'),lambda r,request,n=name:r.fulfill(path=n))
 p.on('pageerror',lambda e:print('error',e))
 posts=[]
 p.on('request',lambda r:posts.append(r.url) if r.method=='POST' else None)
 p.goto('https://projects.wuduoyi.cn/jiang-an/')
 c=p.context.new_cdp_session(p)
 def touch(t,y):
  c.send('Input.dispatchTouchEvent',{'type':'touch'+t,'touchPoints':[] if t=='End' else [{'x':120,'y':y}]})
 y=int(p.locator('#hold').bounding_box()['y'])+22
 touch('Start',y);p.wait_for_timeout(800);touch('Move',y-115);p.wait_for_timeout(150);touch('End',y)
 p.wait_for_timeout(300);print(p.inner_text('#status'),posts)
 assert not posts and '取消' in p.inner_text('#status')
 touch('Start',y);p.wait_for_timeout(4900);print(p.inner_text('#voicePanel'));touch('End',y)
 p.wait_for_timeout(3200);print(posts,p.inner_text('#status'),p.inner_text('#voicePanel'))
 p.wait_for_selector('.reply',timeout=50000)
 print(p.inner_text('#messages'),posts)
 assert len(posts)==2 and '红砖' in p.inner_text('.bubble')
 p.tap('#keyboard');p.fill('#q','继续讲');p.tap('#mic');assert p.is_visible('#hold')
 b.close()

