"""User-agent simulation only. Real webview permissions require a phone."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
url='https://projects.wuduoyi.cn/jiang-an/'
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chromium',args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.52')
 errors=[];requests=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:requests.append(r.url) if r.method=='POST' else None)
 p.goto(url)
 p.evaluate("""()=>{window.realCapture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}}""")
 p.dispatch_event('#hold','click');p.wait_for_selector('#voiceActions button')
 print('permission denied',p.inner_text('#voicePanel'))
 assert '微信' in p.inner_text('#voicePanel') and p.locator('#voiceActions button').count()==3
 p.screenshot(path='微信权限提示.png')
 p.set_input_files('#voiceFile','../audio/42-zh.mp3')
 p.wait_for_function("document.querySelector('#q').value.length>0",timeout=30000)
 print('file upload',p.input_value('#q'));assert '红砖' in p.input_value('#q')
 assert len(requests)==1 and requests[0].endswith('/api/transcribe')
 p.fill('#q','')
 p.evaluate("()=>{navigator.mediaDevices.getUserMedia=window.realCapture}")
 p.context.grant_permissions(['microphone'])
 p.dispatch_event('#hold','click');p.wait_for_selector('#mic.live');p.wait_for_timeout(900)
 p.screenshot(path='手机录音中.png')
 p.tap('#cancelVoice')
 assert p.locator('#voicePanel').is_hidden() and len(requests)==1
 p.evaluate("Object.defineProperty(navigator, 'mediaDevices',{value:undefined,configurable:true})")
 p.dispatch_event('#hold','click')
 assert '当前环境' in p.inner_text('#voicePanel')
 p.route('**/api/transcribe',lambda route:route.abort())
 p.set_input_files('#voiceFile','../audio/42-zh.mp3')
 p.wait_for_selector('#voiceActions .finish')
 print('network failed',p.inner_text('#voicePanel'))
 assert '重新转写' in p.inner_text('#voicePanel')
 p.unroute('**/api/transcribe')
 p.tap('#voiceActions .finish');p.wait_for_function("document.querySelector('#q').value.length>0",timeout=30000)
 assert '红砖' in p.input_value('#q')
 p.fill('#q','')
 import io,wave
 data=io.BytesIO()
 with wave.open(data,'wb') as f:
  f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000);f.writeframes(bytes(64000))
 before=len(requests)
 p.set_input_files('#voiceFile',{'name':'silence.wav','mimeType':'audio/wav','buffer':data.getvalue()})
 p.wait_for_function("document.querySelector('#voiceTitle').textContent.includes('没有录到声音')")
 assert len(requests)==before
 print('silence and cancel ok, no auto chat',errors)
 assert not errors
 b.close()
