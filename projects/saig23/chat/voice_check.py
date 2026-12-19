"""Browser recognition failure must not prevent dictation when audio capture works."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess,tempfile
url='https://projects.wuduoyi.cn/jiang-an/'
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
 f=Path(tmp)/'voice.wav'
 subprocess.run(['ffmpeg','-loglevel','error','-i',str(Path(__file__).resolve().parent.parent/'audio/42-zh.mp3'),'-t','8','-ar','48000','-ac','1',str(f)],check=True)
 b=pw.chromium.launch(channel='chromium',args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+str(f)])
 p=b.new_page(viewport={'width':1200,'height':844},is_mobile=False,has_touch=False,permissions=['microphone'])
 p.add_init_script("""window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>{this.onerror({error:'network'});this.onend()},50)}abort(){}}""")
 p.on('pageerror',lambda e:print('error',e))
 p.on('response',lambda r:print('ASR HTTP',r.status) if 'transcribe' in r.url else None)
 p.goto(url)
 for i in range(2):
  p.click('#mic')
  p.wait_for_timeout(600)
  print('recognizer offline',i+1,p.inner_text('#status'),p.inner_text('#voicePanel'),flush=True)
  if '权限和网络' not in p.inner_text('#status'): break
 assert '权限和网络' not in p.inner_text('#status'),'browser recognition failed despite mic access'
 p.wait_for_timeout(4900)
 p.click('#mic')
 p.wait_for_function("document.querySelector('#q').value.length>0 || document.querySelector('#voiceActions button:not(.finish)')",timeout=25000)
 print(p.inner_text('#voicePanel'))
 print('transcript',p.input_value('#q'),flush=True)
 assert any(k in p.input_value('#q') for k in ('红砖','木门','墙','抬头'))
 b.close()
